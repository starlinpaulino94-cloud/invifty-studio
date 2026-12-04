"use server";

import { revalidatePath } from "next/cache";
import { crearClienteServidor } from "./supabase/servidor";
import { exigirPermiso, registrarAccion } from "./auditoria";
import { registrarError } from "./registro";
import { PAQUETE_MINIMO_SUGERIDO } from "@/config/mayorista";
import {
  validarPaquete, validarAbono, validarAjuste, validarPrecioVenta, puedeAnularPaquete, saldosPorPlan, esPlan, numero, type Movimiento,
} from "./cupos";

/**
 * CUPOS Y CUENTA DE LA AGENCIA: paquetes, abonos, ajustes, crédito y precio de venta
 * ====================================================================================
 * Permisos: registrar un paquete o un abono pide «registrar_pagos»; anular uno,
 * o hacer un ajuste/cortesía manual, pide «anular_pagos»; la configuración de la
 * agencia y el precio de venta, «editar_fichas». Nada se borra: se anula con
 * motivo y firma, o se corrige con un movimiento contrario. Todo queda en
 * auditoría. Nunca lanza hacia la pantalla: devuelve { ok, error }.
 */

type Resultado = { ok: boolean; error?: string; aviso?: string };

const SIN_MIGRAR = "No se pudo guardar. ¿Corriste la migración de cupos (20261212090000)?";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const motivoTexto = (v: unknown): string => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 300) : "");

async function saldoDelPlan(supabase: Awaited<ReturnType<typeof crearClienteServidor>>, agenciaId: string, plan: string): Promise<number> {
  const { data } = await supabase.from("agencia_movimientos").select("plan, delta").eq("agencia_id", agenciaId).eq("plan", plan).limit(20000);
  const movs = ((data as { plan: string; delta: number }[] | null) ?? []).filter((m) => esPlan(m.plan)) as Movimiento[];
  return esPlan(plan) ? saldosPorPlan(movs)[plan] : 0;
}

function claveDe(formData: FormData, prefijo: string): string {
  const c = String(formData.get("clave_idempotencia") ?? "").trim().slice(0, 64);
  return c ? `${prefijo}:${c}` : "";
}

/** Registra un paquete comprado: crea el paquete y SUMA sus cupos al libro. */
export async function registrarPaquete(agenciaId: string, formData: FormData): Promise<Resultado> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "registrar_pagos");
    if (!UUID.test(agenciaId)) return { ok: false, error: "Agencia no válida." };
    const { data: agencia } = await supabase.from("agencias").select("id, modelo").eq("id", agenciaId).maybeSingle();
    if (!agencia) return { ok: false, error: "Esa agencia no existe." };
    if (agencia.modelo === "comision") return { ok: false, error: "Esta agencia trabaja por comisión: no usa paquetes de cupos. Cambia su modelo primero." };

    const v = validarPaquete(
      { plan: formData.get("plan"), cantidad: formData.get("cantidad"), precioUnitario: formData.get("precio_unitario"), nota: formData.get("nota") },
      { minimoSugerido: PAQUETE_MINIMO_SUGERIDO }
    );
    if (!v.ok) return { ok: false, error: v.error };
    const p = v.paquete;

    const clave = claveDe(formData, "paquete") || null;
    const { data, error } = await supabase
      .from("agencia_paquetes")
      .insert({ agencia_id: agenciaId, plan: p.plan, cantidad: p.cantidad, precio_unitario: p.precioUnitario, nota: p.nota, clave_idempotencia: clave, creado_por: quien.id })
      .select("id")
      .single();
    if (error?.code === "23505") return { ok: true }; // doble clic: ya está guardado
    if (error || !data) {
      registrarError("cupos", error ?? new Error("sin respuesta"), { paso: "paquete" });
      return { ok: false, error: SIN_MIGRAR };
    }
    const paqueteId = data.id as string;
    const { error: errMov } = await supabase.from("agencia_movimientos").insert({
      agencia_id: agenciaId, plan: p.plan, delta: p.cantidad, motivo: "compra", paquete_id: paqueteId,
      nota: p.nota, clave_idempotencia: `compra:${paqueteId}`, creado_por: quien.id,
    });
    if (errMov) {
      // Sin cupos en el libro el paquete no sirve: se retira para no dejar una compra fantasma.
      await supabase.from("agencia_paquetes").delete().eq("id", paqueteId);
      registrarError("cupos", errMov, { paso: "paquete-libro" });
      return { ok: false, error: SIN_MIGRAR };
    }
    await registrarAccion(supabase, quien, "cupo:paquete", "agencia", agenciaId, {
      paquete: paqueteId, plan: p.plan, cantidad: p.cantidad, precio_unitario: p.precioUnitario, total: p.total,
    });
    revalidatePath(`/panel/agencias/${agenciaId}`);
    return { ok: true, aviso: p.aviso ?? undefined };
  } catch (err) {
    registrarError("cupos", err, { paso: "registrar-paquete" });
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo registrar el paquete." };
  }
}

/** Anula un paquete: quita sus cupos del libro (solo si no se han gastado) y deja el motivo. */
export async function anularPaquete(paqueteId: string, motivo: string): Promise<Resultado> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "anular_pagos");
    const m = motivoTexto(motivo);
    if (m.length < 5) return { ok: false, error: "Escribe el motivo de la anulación (mínimo 5 letras)." };
    if (!UUID.test(paqueteId)) return { ok: false, error: "Paquete no válido." };
    const { data: paquete } = await supabase
      .from("agencia_paquetes").select("id, agencia_id, plan, cantidad, estado").eq("id", paqueteId).maybeSingle();
    if (!paquete) return { ok: false, error: "Ese paquete no existe." };
    if (paquete.estado === "anulado") return { ok: true };

    const regla = puedeAnularPaquete({ cantidad: Number(paquete.cantidad), saldoDelPlan: await saldoDelPlan(supabase, paquete.agencia_id as string, paquete.plan as string) });
    if (!regla.ok) return { ok: false, error: regla.error };

    const { error } = await supabase.from("agencia_movimientos").insert({
      agencia_id: paquete.agencia_id, plan: paquete.plan, delta: -Number(paquete.cantidad), motivo: "anulacion_paquete",
      paquete_id: paqueteId, nota: m, clave_idempotencia: `anulacion:${paqueteId}`, creado_por: quien.id,
    });
    if (error && error.code !== "23505") {
      registrarError("cupos", error, { paso: "anular-paquete" });
      return { ok: false, error: error.code === "P0001" ? "Los cupos de este paquete ya se gastaron: no se puede anular." : SIN_MIGRAR };
    }
    await supabase.from("agencia_paquetes")
      .update({ estado: "anulado", anulado_en: new Date().toISOString(), anulado_por: quien.id, motivo_anulacion: m })
      .eq("id", paqueteId);
    await registrarAccion(supabase, quien, "cupo:anular_paquete", "agencia", paquete.agencia_id as string, { paquete: paqueteId, cantidad: paquete.cantidad, motivo: m });
    revalidatePath(`/panel/agencias/${paquete.agencia_id}`);
    return { ok: true };
  } catch (err) {
    registrarError("cupos", err, { paso: "anular-paquete" });
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo anular el paquete." };
  }
}

/** Registra un abono de la agencia (dinero que entra por sus paquetes). */
export async function registrarAbono(agenciaId: string, formData: FormData): Promise<Resultado> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "registrar_pagos");
    if (!UUID.test(agenciaId)) return { ok: false, error: "Agencia no válida." };
    const { data: agencia } = await supabase.from("agencias").select("id").eq("id", agenciaId).maybeSingle();
    if (!agencia) return { ok: false, error: "Esa agencia no existe." };

    const v = validarAbono(
      { monto: formData.get("monto"), metodo: formData.get("metodo"), referencia: formData.get("referencia"), fechaEfectiva: formData.get("fecha_efectiva"), nota: formData.get("nota") },
      new Date().toISOString().slice(0, 10)
    );
    if (!v.ok) return { ok: false, error: v.error };
    const a = v.abono;
    const { data, error } = await supabase
      .from("agencia_pagos")
      .insert({
        agencia_id: agenciaId, monto: a.monto, metodo: a.metodo, referencia: a.referencia, fecha_efectiva: a.fechaEfectiva,
        nota: a.nota, clave_idempotencia: claveDe(formData, "abono") || null, creado_por: quien.id,
      })
      .select("id")
      .single();
    if (error?.code === "23505") return { ok: true };
    if (error || !data) {
      registrarError("cupos", error ?? new Error("sin respuesta"), { paso: "abono" });
      return { ok: false, error: SIN_MIGRAR };
    }
    await registrarAccion(supabase, quien, "cupo:abono", "agencia", agenciaId, { abono: data.id, monto: a.monto, metodo: a.metodo });
    revalidatePath(`/panel/agencias/${agenciaId}`);
    return { ok: true };
  } catch (err) {
    registrarError("cupos", err, { paso: "registrar-abono" });
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo registrar el abono." };
  }
}

/** Anula un abono (con motivo): deja de contar en el estado de cuenta, pero queda a la vista. */
export async function anularAbono(abonoId: string, motivo: string): Promise<Resultado> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "anular_pagos");
    const m = motivoTexto(motivo);
    if (m.length < 5) return { ok: false, error: "Escribe el motivo de la anulación (mínimo 5 letras)." };
    if (!UUID.test(abonoId)) return { ok: false, error: "Abono no válido." };
    const { data: abono } = await supabase.from("agencia_pagos").select("id, agencia_id, monto, anulado_en").eq("id", abonoId).maybeSingle();
    if (!abono) return { ok: false, error: "Ese abono no existe." };
    if (abono.anulado_en) return { ok: true };
    const { error } = await supabase.from("agencia_pagos")
      .update({ anulado_en: new Date().toISOString(), anulado_por: quien.id, motivo_anulacion: m })
      .eq("id", abonoId);
    if (error) {
      registrarError("cupos", error, { paso: "anular-abono" });
      return { ok: false, error: SIN_MIGRAR };
    }
    await registrarAccion(supabase, quien, "cupo:anular_abono", "agencia", abono.agencia_id as string, { abono: abonoId, monto: abono.monto, motivo: m });
    revalidatePath(`/panel/agencias/${abono.agencia_id}`);
    return { ok: true };
  } catch (err) {
    registrarError("cupos", err, { paso: "anular-abono" });
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo anular el abono." };
  }
}

/** Ajuste manual o cortesía de cupos, siempre con motivo (queda en el libro). */
export async function ajustarCupos(agenciaId: string, formData: FormData): Promise<Resultado> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "anular_pagos");
    if (!UUID.test(agenciaId)) return { ok: false, error: "Agencia no válida." };
    const v = validarAjuste({ plan: formData.get("plan"), delta: formData.get("delta"), tipo: formData.get("tipo"), nota: formData.get("nota") });
    if (!v.ok) return { ok: false, error: v.error };
    const clave = claveDe(formData, "ajuste") || `ajuste:${crypto.randomUUID()}`;
    const { error } = await supabase.from("agencia_movimientos").insert({
      agencia_id: agenciaId, plan: v.plan, delta: v.delta, motivo: v.motivo, nota: v.nota, clave_idempotencia: clave, creado_por: quien.id,
    });
    if (error?.code === "23505") return { ok: true };
    if (error) {
      registrarError("cupos", error, { paso: "ajuste" });
      return { ok: false, error: error.code === "P0001" ? "Ese ajuste dejaría el saldo en negativo." : SIN_MIGRAR };
    }
    await registrarAccion(supabase, quien, `cupo:${v.motivo}`, "agencia", agenciaId, { plan: v.plan, delta: v.delta, motivo: v.nota });
    revalidatePath(`/panel/agencias/${agenciaId}`);
    return { ok: true };
  } catch (err) {
    registrarError("cupos", err, { paso: "ajustar" });
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo hacer el ajuste." };
  }
}

/** Modelo comercial de la agencia y su crédito (cuántos cupos puede deber). */
export async function guardarModeloDeAgencia(agenciaId: string, formData: FormData): Promise<Resultado> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "editar_fichas");
    if (!UUID.test(agenciaId)) return { ok: false, error: "Agencia no válida." };
    const modelo = String(formData.get("modelo") ?? "");
    if (!["cupos", "comision", "mixto"].includes(modelo)) return { ok: false, error: "Elige el modelo de la agencia." };
    const comisionTxt = String(formData.get("comision_pct") ?? "").trim();
    const comision = comisionTxt === "" ? null : numero(comisionTxt);
    if (comisionTxt !== "" && (comision === null || comision < 0 || comision > 100)) return { ok: false, error: "La comisión debe estar entre 0 y 100." };
    if (modelo !== "cupos" && comision === null) return { ok: false, error: "Escribe el porcentaje de comisión para este modelo." };
    const credito = formData.get("credito_permitido") === "on";
    const limite = numero(String(formData.get("limite_credito") ?? "0")) ?? 0;
    if (!Number.isInteger(limite) || limite < 0 || limite > 10000) return { ok: false, error: "El límite de crédito debe ser un entero entre 0 y 10000." };

    const { error } = await supabase
      .from("agencias")
      .update({ modelo, comision_pct: modelo === "cupos" ? null : comision, credito_permitido: credito, limite_credito: credito ? limite : 0 })
      .eq("id", agenciaId);
    if (error) {
      registrarError("cupos", error, { paso: "modelo" });
      return { ok: false, error: SIN_MIGRAR };
    }
    await registrarAccion(supabase, quien, "agencia:modelo", "agencia", agenciaId, { modelo, comision_pct: comision, credito, limite });
    revalidatePath(`/panel/agencias/${agenciaId}`);
    return { ok: true };
  } catch (err) {
    registrarError("cupos", err, { paso: "modelo" });
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo guardar." };
  }
}

/** A cuánto vendió la agencia esa invitación (lo declara ella; no cambia lo que Invifty cobra). */
export async function guardarPrecioDeVentaAgencia(pedidoId: string, valor: string): Promise<Resultado> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "editar_fichas");
    if (!UUID.test(pedidoId)) return { ok: false, error: "Pedido no válido." };
    const v = validarPrecioVenta(valor);
    if (!v.ok) return { ok: false, error: v.error };
    const { data: pedido } = await supabase.from("pedidos").select("id, agencia_id").eq("id", pedidoId).maybeSingle();
    if (!pedido) return { ok: false, error: "Pedido no encontrado." };
    if (!pedido.agencia_id) return { ok: false, error: "Este pedido no es de una agencia." };
    const { error } = await supabase.from("pedidos").update({ precio_venta_agencia: v.precio }).eq("id", pedidoId);
    if (error) {
      registrarError("cupos", error, { paso: "precio-venta" });
      return { ok: false, error: SIN_MIGRAR };
    }
    await registrarAccion(supabase, quien, "pedido:precio_venta_agencia", "pedido", pedidoId, { precio: v.precio });
    revalidatePath(`/panel/pedidos/${pedidoId}`);
    revalidatePath(`/panel/agencias/${pedido.agencia_id}`);
    return { ok: true };
  } catch (err) {
    registrarError("cupos", err, { paso: "precio-venta" });
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo guardar." };
  }
}
