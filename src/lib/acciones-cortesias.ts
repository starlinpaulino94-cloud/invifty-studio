"use server";

import { revalidatePath } from "next/cache";
import { crearClienteServidor } from "./supabase/servidor";
import { exigirPermiso, registrarAccion } from "./auditoria";
import { registrarError } from "./registro";
import { cargarContratoDePedido } from "./contrato-pedido";
import {
  conSeccion, origenDeSeccion, sanearCortesias, seccionActiva, seccionPorId,
} from "./secciones";
import { bloquesNuevosPorCortesia } from "./cortesias-formulario";
import type { Cortesia, DatosInvitacion, TipoEvento } from "./tipos";

/**
 * CORTESÍAS — secciones que el plan no incluye y se habilitan aparte
 * ===================================================================
 * Regaladas por Invifty o cobradas por separado. NO cambian el plan ni el
 * contrato congelado: quedan en una lista aparte (`pedidos.cortesias`), con
 * quién las dio y cuándo, y la sección se enciende en la invitación al
 * momento.
 *
 * Es una decisión comercial, no de diseño: lo comprueba el servidor con el
 * permiso de editar fichas (no basta con que el botón esté escondido).
 *
 * Cobrada: el monto se SUMA al precio del pedido, para que el saldo por
 * cobrar sea el verdadero. Quitar una cortesía cobrada NO resta nada solo:
 * devolver dinero es una decisión que se toma a mano en la ficha.
 */

export type ResultadoCortesia =
  | {
      ok: true;
      cortesias: Cortesia[];
      precio: number;
      invitacionActualizada: boolean;
      /** El cliente ya había completado su formulario y se reabrió para lo nuevo. */
      formularioReabierto?: boolean;
      aviso?: string;
    }
  | { ok: false; error: string };

const MAXIMO_MONTO = 10_000_000;

function mensajeDeError(e: unknown): string {
  const texto = e instanceof Error ? e.message : String(e ?? "");
  if (/cortesias/.test(texto) && /(column|schema|does not exist|could not find)/i.test(texto)) {
    return "Las cortesías todavía no están instaladas: falta correr la migración 20261203090000_tipos-evento-y-cortesias.sql en Supabase (SQL Editor).";
  }
  return texto.slice(0, 300) || "Error desconocido.";
}

export async function otorgarCortesia(
  pedidoId: string,
  seccionId: string,
  origen: "regalo" | "cobrada",
  monto: number | null,
  nota: string
): Promise<ResultadoCortesia> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "editar_fichas");

    const seccion = seccionPorId(String(seccionId));
    if (!seccion || seccion.control.tipo === "fija") return { ok: false, error: "Esa sección no se puede habilitar." };
    if (origen !== "regalo" && origen !== "cobrada") return { ok: false, error: "Indica si es un regalo o se cobra." };

    let montoLimpio: number | null = null;
    if (origen === "cobrada") {
      montoLimpio = Math.round(Number(monto) * 100) / 100;
      if (!Number.isFinite(montoLimpio) || montoLimpio <= 0 || montoLimpio > MAXIMO_MONTO) {
        return { ok: false, error: "Escribe el monto que se cobra (mayor que cero)." };
      }
    }

    const cargado = await cargarContratoDePedido(supabase, pedidoId);
    if (!cargado) return { ok: false, error: "Pedido no encontrado." };
    const origenActual = origenDeSeccion(cargado.contrato, seccion, cargado.cortesias);
    if (origenActual === "plan") return { ok: false, error: `«${seccion.nombre}» ya está incluida en el plan de este pedido.` };
    if (origenActual === "cortesia") return { ok: false, error: `«${seccion.nombre}» ya está habilitada como cortesía.` };

    const { data: pedido } = await supabase.from("pedidos").select("precio, tipo_evento").eq("id", pedidoId).single();
    if (!pedido) return { ok: false, error: "Pedido no encontrado." };

    const nueva: Cortesia = {
      seccion: seccion.id,
      origen,
      monto: montoLimpio,
      nota: String(nota ?? "").trim().slice(0, 200),
      por: quien.email,
      en: new Date().toISOString(),
    };
    const cortesias = [...cargado.cortesias, nueva];
    const precio = Number(pedido.precio) + (montoLimpio ?? 0);

    // El precio se compara con el que se leyó: si alguien lo cambió mientras
    // tanto, no se pisa en silencio.
    const { data: filas, error } = await supabase
      .from("pedidos")
      .update({ cortesias, precio })
      .eq("id", pedidoId)
      .eq("precio", pedido.precio)
      .select("id");
    if (error) return { ok: false, error: mensajeDeError(error.message) };
    if (!filas?.length) return { ok: false, error: "El pedido cambió mientras tanto. Recarga la página y vuelve a intentarlo." };

    // La sección se enciende en la invitación al momento (si ya existe y el
    // cliente no la tiene aprobada y bloqueada).
    let invitacionActualizada = false;
    let aviso: string | undefined;
    const { data: invitacion } = await supabase
      .from("invitaciones")
      .select("id, datos, bloqueada_en")
      .eq("pedido_id", pedidoId)
      .maybeSingle();
    if (invitacion) {
      if (invitacion.bloqueada_en) {
        aviso = "La invitación está aprobada y bloqueada: la sección se encenderá al desbloquearla.";
      } else {
        const datos = conSeccion(invitacion.datos as DatosInvitacion, seccion, true);
        const { error: errorInv } = await supabase.from("invitaciones").update({ datos }).eq("id", invitacion.id);
        if (errorInv) aviso = "La cortesía quedó registrada, pero no se pudo encender la sección: enciéndela en el editor.";
        else invitacionActualizada = true;
      }
    }

    // Si el cliente ya completó su formulario y la sección trae preguntas, se
    // reabre: el mismo enlace le pide solo lo nuevo. Si no se pudiera reabrir,
    // la cortesía igual queda y se avisa para pedírselo a mano.
    let formularioReabierto = false;
    const { data: formulario } = await supabase
      .from("formularios")
      .select("id, estado, fecha_completado")
      .eq("pedido_id", pedidoId)
      .order("creado_en", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (formulario?.estado === "completado") {
      const nuevos = bloquesNuevosPorCortesia(
        pedido.tipo_evento as TipoEvento,
        { contrato: cargado.contrato, cortesias, extras: [] },
        formulario.fecha_completado
      );
      if (nuevos.length) {
        const { error: errorForm } = await supabase
          .from("formularios")
          .update({ estado: "en_progreso" })
          .eq("id", formulario.id);
        if (errorForm) {
          aviso = [aviso, "El cliente ya había completado su formulario y no se pudo reabrir: pídele a mano los datos de la sección nueva."]
            .filter(Boolean).join(" ");
        } else {
          formularioReabierto = true;
        }
      }
    }

    await registrarAccion(supabase, quien, "cortesia:otorgar", "pedido", pedidoId, {
      seccion: seccion.id, origen, monto: montoLimpio, precio_nuevo: precio, formulario_reabierto: formularioReabierto,
    });
    revalidatePath(`/panel/pedidos/${pedidoId}`);
    return { ok: true, cortesias, precio, invitacionActualizada, formularioReabierto, aviso };
  } catch (e) {
    registrarError("cortesias", e, { pedido: pedidoId });
    return { ok: false, error: mensajeDeError(e) };
  }
}

/**
 * Quita el registro de una cortesía. Solo si la sección ya está APAGADA en la
 * invitación guardada: quitarla estando encendida dejaría un invitado con una
 * sección que nadie autorizó (o se la quitaría al cliente sin avisar). Primero
 * se apaga y se guarda; después se quita.
 */
export async function quitarCortesia(pedidoId: string, seccionId: string): Promise<ResultadoCortesia> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "editar_fichas");

    const seccion = seccionPorId(String(seccionId));
    if (!seccion) return { ok: false, error: "Sección no válida." };

    const cargado = await cargarContratoDePedido(supabase, pedidoId);
    if (!cargado) return { ok: false, error: "Pedido no encontrado." };
    const existente = cargado.cortesias.find((c) => c.seccion === seccion.id);
    if (!existente) return { ok: false, error: "Esa sección no es una cortesía de este pedido." };

    const { data: invitacion } = await supabase
      .from("invitaciones")
      .select("datos")
      .eq("pedido_id", pedidoId)
      .maybeSingle();
    if (invitacion && seccionActiva(invitacion.datos as DatosInvitacion, seccion)) {
      return {
        ok: false,
        error: `«${seccion.nombre}» sigue encendida en la invitación. Apágala en el editor, guarda, y entonces quita la cortesía.`,
      };
    }

    const cortesias = sanearCortesias(cargado.cortesias.filter((c) => c.seccion !== seccion.id));
    const { error } = await supabase.from("pedidos").update({ cortesias }).eq("id", pedidoId);
    if (error) return { ok: false, error: mensajeDeError(error.message) };

    const { data: pedido } = await supabase.from("pedidos").select("precio").eq("id", pedidoId).single();
    await registrarAccion(supabase, quien, "cortesia:quitar", "pedido", pedidoId, {
      seccion: seccion.id, origen: existente.origen, monto: existente.monto,
    });
    revalidatePath(`/panel/pedidos/${pedidoId}`);
    return {
      ok: true,
      cortesias,
      precio: Number(pedido?.precio ?? 0),
      invitacionActualizada: false,
      aviso:
        existente.origen === "cobrada"
          ? `Esta sección se había cobrado (RD$ ${existente.monto}). El precio del pedido no se modificó: si corresponde devolverlo, ajústalo en la ficha.`
          : undefined,
    };
  } catch (e) {
    registrarError("cortesias", e, { pedido: pedidoId });
    return { ok: false, error: mensajeDeError(e) };
  }
}
