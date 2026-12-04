"use server";

import { crearClienteServidor } from "./supabase/servidor";
import { crearClienteAdmin } from "./supabase/admin";
import { registrarAccion, registrarCambioEstado, type Firmante } from "./auditoria";
import { registrarError } from "./registro";
import { limitarCompartido } from "./limite";
import { todasLasFilas } from "./paginar";
import { encolarAvisoEquipo } from "./avisos";
import { asegurarCupo } from "./cupos-servidor";
import { avisarAgencia } from "./avisos-agencia-servidor";
import { registrarCambioPrecioVenta } from "./precio-venta-servidor";
import { snapshotDeContrato } from "./capacidades";
import { decidirConsumo, esPlan, saldosPorPlan, type Movimiento } from "./cupos";
import {
  claveDeVenta, sanearPreferencias, TIPOS_AVISO_AGENCIA, validarNuevaVenta, validarPrecioDeVentaAgencia, validarSolicitudCupos,
} from "./venta-agencia";
import { PLANTILLAS } from "@/config/plantillas";
import { tipoDePlantillaElegida } from "./agencias";
import { PLANES, TIPOS_EVENTO } from "./planes";
import { urlBase } from "./url";
import { debeAceptarAcuerdo, MENSAJE_ACUERDO_PENDIENTE, CONFIG_ACUERDO } from "./acuerdo-agencia";
import { VERSION_ACUERDO } from "@/config/acuerdo-agencias";
import type { Plan } from "./tipos";

/**
 * LAS ACCIONES DE LA AGENCIA EN SU PORTAL (Fase 7)
 * =================================================
 * La agencia NUNCA escribe en la base directamente (no tiene ninguna política de
 * escritura). Cada acción: (1) comprueba quién es con `mi_agencia_id()` usando SU
 * sesión; (2) valida con funciones puras (lib/venta-agencia.ts); (3) escribe con la
 * clave del servidor, solo sobre lo que es de SU agencia. Un pedido, un precio o
 * una cuenta de otra agencia es «no encontrado», no «no permitido»: no se confirma
 * ni que existe.
 *
 * Nunca lanza hacia la pantalla: devuelve { ok, error }.
 */

const FRENO = { max: 40, ventanaS: 10 * 60 };
const SIN_SESION = "Tu sesión no es de una agencia activa. Vuelve a entrar.";
const SIN_MIGRAR = "No se pudo guardar. ¿Corriste la migración de ventas del portal (20261214090000)?";

type Sesion = { ok: true; agenciaId: string; actor: Firmante } | { ok: false; error: string };

async function agenciaDeSesion(opciones: { sinAcuerdo?: boolean } = {}): Promise<Sesion> {
  const supabase = await crearClienteServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: SIN_SESION };
  const { data: id } = await supabase.rpc("mi_agencia_id");
  if (!id || typeof id !== "string") return { ok: false, error: SIN_SESION };
  // Mientras el acuerdo sea obligatorio y no lo haya aceptado, ninguna acción funciona (no solo se esconde la pantalla).
  if (!opciones.sinAcuerdo) {
    const { data: cuenta } = await supabase.from("cuentas_agencia").select("acuerdo_version").maybeSingle();
    if (debeAceptarAcuerdo(cuenta as { acuerdo_version: string | null } | null)) return { ok: false, error: MENSAJE_ACUERDO_PENDIENTE };
  }
  // La agencia no es del equipo: firma con su propio usuario, sin ningún permiso del panel.
  const actor: Firmante = { id: user.id, email: user.email ?? null, rol: "lectura" };
  return { ok: true, agenciaId: id, actor };
}

/* ====================== 7.1 NUEVA VENTA ====================== */

export async function nuevaVentaAgencia(formData: FormData): Promise<{
  ok: boolean; error?: string; enlace?: string; pedidoId?: string; aviso?: string; repetido?: boolean;
}> {
  try {
    const sesion = await agenciaDeSesion();
    if (!sesion.ok) return { ok: false, error: sesion.error };
    const { agenciaId, actor } = sesion;
    const admin = crearClienteAdmin();

    const freno = await limitarCompartido(admin, `venta-agencia:${agenciaId}`, FRENO);
    if (!freno.ok) return { ok: false, error: "Demasiados intentos seguidos. Espera un momento." };

    const v = validarNuevaVenta({
      nombre: formData.get("nombre"), telefono: formData.get("telefono"), tipoEvento: formData.get("tipo_evento"),
      plan: formData.get("plan"), plantilla: formData.get("plantilla"), fechaEvento: formData.get("fecha_evento"),
      precioVenta: formData.get("precio_venta"), clave: formData.get("clave"),
    });
    if (!v.ok) return { ok: false, error: v.error };
    const venta = v.venta;
    const clave = claveDeVenta(agenciaId, venta.clave);

    // Doble clic o reintento: el pedido ya existe, se devuelve el mismo enlace y nada se duplica.
    const { data: previo } = await admin.from("pedidos").select("id, formularios(token)").eq("clave_eleccion", clave).maybeSingle();
    if (previo) {
      const token = (previo.formularios as { token: string }[] | null)?.[0]?.token;
      return { ok: true, pedidoId: previo.id as string, enlace: token ? `${urlBase()}/f/${token}` : undefined, repetido: true };
    }

    // La agencia y su cupo. Sin cupo del plan elegido NO se puede enviar (a menos que trabaje por comisión).
    const { data: agencia } = await admin.from("agencias").select("nombre, modelo, credito_permitido, limite_credito, activa").eq("id", agenciaId).maybeSingle();
    if (!agencia || agencia.activa !== true) return { ok: false, error: SIN_SESION };
    if (agencia.modelo !== "comision") {
      const { data: libro } = await todasLasFilas<{ plan: string; delta: number }>(() =>
        admin.from("agencia_movimientos").select("plan, delta").eq("agencia_id", agenciaId).order("creado_en").order("id")
      );
      const movs = libro.filter((m) => esPlan(m.plan)) as Movimiento[];
      const d = decidirConsumo({
        plan: venta.plan, saldo: saldosPorPlan(movs)[venta.plan],
        credito: { permitido: agencia.credito_permitido === true, limite: Number(agencia.limite_credito ?? 0) },
        netoPedido: 0, autorizacion: null,
      });
      // Sin un solo movimiento en el libro no hay con qué contar (ver usaCupos): el crédito no abre ventas
      // que luego no gastarían cupo ni quedarían como deuda.
      if (libro.length === 0 || d.accion !== "consumir") {
        return { ok: false, error: `No tienes cupos del plan ${PLANES[venta.plan].nombre}. Solicita más cupos y, cuando el equipo los apruebe, registra la venta.` };
      }
    }

    // La plantilla (opcional): una de las del catálogo, o una HTML que el equipo aprobó para el público.
    let nombrePlantilla: string | null = null;
    if (venta.plantilla) {
      if (tipoDePlantillaElegida(venta.plantilla) === "sistema") {
        nombrePlantilla = PLANTILLAS.find((p) => p.id === venta.plantilla)?.nombre ?? null;
      } else {
        const { data: html } = await admin.from("plantillas_html").select("nombre, demo_publica").eq("id", venta.plantilla).maybeSingle();
        nombrePlantilla = html && html.demo_publica === true ? (html.nombre as string) : null;
      }
      if (!nombrePlantilla) return { ok: false, error: "Esa plantilla ya no está disponible. Elige otra." };
    }

    // El cliente: un WhatsApp = una persona. Si el número ya es de otra persona de Invifty, NO se
    // reutiliza ni se revela de quién es (la agencia vería un nombre que ella no escribió).
    let clienteId: string;
    let clienteNuevo = false;
    const { data: existente } = await admin.from("clientes").select("id").eq("telefono", venta.telefono).maybeSingle();
    if (existente) {
      const { count } = await admin.from("pedidos").select("id", { count: "exact", head: true }).eq("cliente_id", existente.id as string).eq("agencia_id", agenciaId);
      if (!count) return { ok: false, error: "Ese WhatsApp ya está registrado en Invifty. Escríbenos y lo asociamos a tu agencia." };
      clienteId = existente.id as string;
    } else {
      const { data: nuevo, error } = await admin
        .from("clientes").insert({ nombre: venta.nombre, telefono: venta.telefono, como_nos_conocio: `Agencia: ${agencia.nombre}` }).select("id").single();
      if (error || !nuevo) throw new Error(`cliente: ${error?.message ?? "sin respuesta"}`);
      clienteId = nuevo.id as string;
      clienteNuevo = true;
    }

    const deshacer = async (pedidoId?: string) => {
      if (pedidoId) await admin.from("pedidos").delete().eq("id", pedidoId);
      if (clienteNuevo) await admin.from("clientes").delete().eq("id", clienteId);
    };

    const ahora = new Date().toISOString();
    const base = {
      cliente_id: clienteId, tipo_evento: venta.tipoEvento, plan: venta.plan, extras: [], fecha_evento: venta.fechaEvento,
      precio: 0, precio_venta_agencia: venta.precioVenta,
      notas: `Venta registrada por la agencia ${agencia.nombre} desde su portal${nombrePlantilla ? ` · Plantilla: ${nombrePlantilla}` : ""}.`,
      estado: "nuevo", origen: "portal_agencia", agencia_id: agenciaId, plantilla_elegida: venta.plantilla,
      clave_eleccion: clave, capacidades_contratadas: snapshotDeContrato(venta.plan as Plan, new Date()),
      canal: "agencia", canal_detalle: agencia.nombre as string, utm: {}, primer_contacto_en: ahora,
    };
    const { data: pedido, error: errorPedido } = await admin.from("pedidos").insert(base).select("id").single();
    if (errorPedido || !pedido) {
      if (errorPedido?.code === "23505") {
        // Dos pestañas a la vez: la otra ya lo creó.
        const { data: otro } = await admin.from("pedidos").select("id, formularios(token)").eq("clave_eleccion", clave).maybeSingle();
        const token = (otro?.formularios as { token: string }[] | null)?.[0]?.token;
        if (otro) return { ok: true, pedidoId: otro.id as string, enlace: token ? `${urlBase()}/f/${token}` : undefined, repetido: true };
      }
      await deshacer();
      registrarError("venta-agencia", errorPedido ?? new Error("sin respuesta"), { paso: "pedido" });
      return { ok: false, error: SIN_MIGRAR };
    }
    const pedidoId = pedido.id as string;

    // El formulario, y DESPUÉS el cupo: si el cupo falla, todo se deshace y la agencia no queda cobrada sin pedido.
    const token = crypto.randomUUID().replace(/-/g, "");
    const { error: errorForm } = await admin.from("formularios").insert({ pedido_id: pedidoId, token });
    if (errorForm) {
      await deshacer(pedidoId);
      registrarError("venta-agencia", errorForm, { paso: "formulario" });
      return { ok: false, error: "No se pudo crear el formulario. Inténtalo de nuevo." };
    }
    const cupo = await asegurarCupo(admin, actor, pedidoId);
    if (!cupo.ok) {
      await deshacer(pedidoId);
      return { ok: false, error: cupo.pendiente ? `No tienes cupos del plan ${PLANES[venta.plan].nombre}. Solicita más cupos.` : cupo.error };
    }

    await admin.from("pedidos").update({ estado: "formulario_enviado" }).eq("id", pedidoId);
    await registrarCambioEstado(admin, actor, "pedido", pedidoId, "nuevo", "formulario_enviado", "venta registrada desde el portal de la agencia");
    if (venta.precioVenta !== null) {
      await registrarCambioPrecioVenta(admin, { pedidoId, agenciaId, anterior: null, nuevo: venta.precioVenta, origen: "agencia", usuarioId: actor.id, usuarioEmail: actor.email });
    }
    await registrarAccion(admin, actor, "pedido:venta_portal", "pedido", pedidoId, {
      agencia: agenciaId, plan: venta.plan, tipo_evento: venta.tipoEvento, precio_venta: venta.precioVenta,
    });
    // El equipo se entera al instante (campana del panel y, si está activo, correo).
    await encolarAvisoEquipo(
      admin, "venta_portal_agencia",
      { nombre: venta.nombre, detalle: [agencia.nombre as string, TIPOS_EVENTO[venta.tipoEvento], `Plan ${PLANES[venta.plan].nombre}`].join(" · "), rutaPanel: `/panel/pedidos/${pedidoId}`, urlBase: urlBase() },
      { tipo: "pedido", id: pedidoId }
    );
    return { ok: true, pedidoId, enlace: `${urlBase()}/f/${token}`, aviso: venta.aviso ?? undefined };
  } catch (err) {
    registrarError("venta-agencia", err, { paso: "nueva-venta" });
    return { ok: false, error: "No se pudo registrar la venta. Inténtalo de nuevo." };
  }
}

/* ====================== 7.2 EDITAR EL PRECIO DE VENTA ====================== */

export async function editarPrecioVentaAgencia(pedidoId: string, valor: string): Promise<{
  ok: boolean; error?: string; precio?: number; ganancia?: number | null; aviso?: string;
}> {
  try {
    const sesion = await agenciaDeSesion();
    if (!sesion.ok) return { ok: false, error: sesion.error };
    const { agenciaId, actor } = sesion;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pedidoId)) return { ok: false, error: "Invitación no encontrada." };
    const admin = crearClienteAdmin();
    const freno = await limitarCompartido(admin, `precio-agencia:${agenciaId}`, FRENO);
    if (!freno.ok) return { ok: false, error: "Demasiados cambios seguidos. Espera un momento." };

    // Solo pedidos de SU agencia: de otra agencia, igual que si no existiera.
    const { data: p } = await admin.from("pedidos").select("id, plan, estado, agencia_id, costo_cupo, cupo_plan, precio_venta_agencia").eq("id", pedidoId).eq("agencia_id", agenciaId).maybeSingle();
    if (!p) return { ok: false, error: "Invitación no encontrada." };
    if (p.estado === "cancelado") return { ok: false, error: "Esta invitación está cancelada: ya no se puede cambiar su precio." };

    const costo = p.costo_cupo == null ? null : Number(p.costo_cupo);
    const r = validarPrecioDeVentaAgencia(valor, p.plan as string, costo);
    if (!r.ok) return { ok: false, error: r.error };
    const anterior = p.precio_venta_agencia == null ? null : Number(p.precio_venta_agencia);
    if (anterior === r.precio) return { ok: true, precio: r.precio, ganancia: costo == null ? null : r.precio - costo };

    const { error } = await admin.from("pedidos").update({ precio_venta_agencia: r.precio }).eq("id", pedidoId).eq("agencia_id", agenciaId);
    if (error) {
      registrarError("venta-agencia", error, { paso: "precio" });
      return { ok: false, error: SIN_MIGRAR };
    }
    await registrarCambioPrecioVenta(admin, { pedidoId, agenciaId, anterior, nuevo: r.precio, origen: "agencia", usuarioId: actor.id, usuarioEmail: actor.email });
    await registrarAccion(admin, actor, "pedido:precio_venta_agencia", "pedido", pedidoId, { precio: r.precio, anterior, origen: "agencia" });
    return { ok: true, precio: r.precio, ganancia: costo == null ? null : Math.round((r.precio - costo) * 100) / 100, aviso: r.aviso ?? undefined };
  } catch (err) {
    registrarError("venta-agencia", err, { paso: "editar-precio" });
    return { ok: false, error: "No se pudo guardar el precio. Inténtalo de nuevo." };
  }
}

/* ====================== 7.4 SOLICITAR CUPOS ====================== */

export async function solicitarCupos(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  try {
    const sesion = await agenciaDeSesion();
    if (!sesion.ok) return { ok: false, error: sesion.error };
    const { agenciaId, actor } = sesion;
    const v = validarSolicitudCupos({ plan: formData.get("plan"), cantidad: formData.get("cantidad"), nota: formData.get("nota") });
    if (!v.ok) return { ok: false, error: v.error };
    const s = v.solicitud;

    const admin = crearClienteAdmin();
    const { data: fila, error } = await admin
      .from("solicitudes_cupos").insert({ agencia_id: agenciaId, plan: s.plan, cantidad: s.cantidad, nota: s.nota, creado_por: actor.id }).select("id").single();
    if (error) {
      // El índice único: ya hay una solicitud pendiente de este plan.
      if (error.code === "23505") return { ok: false, error: `Ya tienes una solicitud de cupos del plan ${PLANES[s.plan].nombre} en revisión. El equipo te responde pronto.` };
      registrarError("venta-agencia", error, { paso: "solicitar-cupos" });
      return { ok: false, error: SIN_MIGRAR };
    }
    await registrarAccion(admin, actor, "cupo:solicitar", "agencia", agenciaId, { solicitud: fila.id as string, plan: s.plan, cantidad: s.cantidad });
    await avisarAgencia(admin, "agencia_pide_cupos", agenciaId, `${s.cantidad} cupos del plan ${PLANES[s.plan].nombre}${s.nota ? ` — «${s.nota}»` : ""}`);
    return { ok: true };
  } catch (err) {
    registrarError("venta-agencia", err, { paso: "solicitar-cupos" });
    return { ok: false, error: "No se pudo enviar la solicitud. Escríbenos por WhatsApp." };
  }
}

/* ====================== 7.3 AVISOS POR CORREO ====================== */

export async function guardarAvisosAgencia(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  try {
    const sesion = await agenciaDeSesion();
    if (!sesion.ok) return { ok: false, error: sesion.error };
    const { agenciaId, actor } = sesion;
    const prefs = sanearPreferencias(Object.fromEntries(TIPOS_AVISO_AGENCIA.map(({ id }) => [id, formData.get(id) === "on"])));
    const admin = crearClienteAdmin();
    const { error } = await admin.from("cuentas_agencia").update({ avisos: prefs }).eq("agencia_id", agenciaId);
    if (error) {
      registrarError("venta-agencia", error, { paso: "avisos" });
      return { ok: false, error: SIN_MIGRAR };
    }
    await registrarAccion(admin, actor, "agencia_cuenta:avisos", "agencia", agenciaId, { ...prefs });
    return { ok: true };
  } catch (err) {
    registrarError("venta-agencia", err, { paso: "guardar-avisos" });
    return { ok: false, error: "No se pudo guardar. Inténtalo de nuevo." };
  }
}

/* ====================== 8.3 ACEPTAR EL ACUERDO DE USO ====================== */

/** La agencia acepta la versión VIGENTE del acuerdo. Queda guardado qué versión, cuándo y quién. */
export async function aceptarAcuerdoAgencia(): Promise<{ ok: boolean; error?: string }> {
  try {
    const sesion = await agenciaDeSesion({ sinAcuerdo: true });
    if (!sesion.ok) return { ok: false, error: sesion.error };
    const { agenciaId, actor } = sesion;
    const admin = crearClienteAdmin();
    const { error } = await admin
      .from("cuentas_agencia")
      .update({ acuerdo_version: CONFIG_ACUERDO.version, acuerdo_aceptado_en: new Date().toISOString(), acuerdo_aceptado_por: actor.id })
      .eq("agencia_id", agenciaId);
    if (error) {
      registrarError("venta-agencia", error, { paso: "acuerdo" });
      return { ok: false, error: "No se pudo guardar. ¿Corriste la migración del acuerdo (20261215090000)?" };
    }
    await registrarAccion(admin, actor, "agencia_cuenta:acuerdo", "agencia", agenciaId, { version: VERSION_ACUERDO });
    return { ok: true };
  } catch (err) {
    registrarError("venta-agencia", err, { paso: "aceptar-acuerdo" });
    return { ok: false, error: "No se pudo guardar. Inténtalo de nuevo." };
  }
}
