import type { SupabaseClient } from "@supabase/supabase-js";
import { registrarAccion, type Firmante } from "./auditoria";
import { registrarError } from "./registro";
import { todasLasFilas } from "./paginar";
import { PRECIO_MAYORISTA_SUGERIDO } from "@/config/mayorista";
import type { Plan } from "./tipos";
import {
  esPlan, saldosPorPlan, netoDePedido, decidirConsumo, decidirDevolucion, decidirCambioDePlan, usaCupos, costoDeCupo,
  claveConsumo, claveDevolucion, claveCambioPlan, costoConRegalos, regalosSinGastar, type Movimiento, type MotivoMovimiento,
} from "./cupos";

/**
 * CUPOS: las operaciones sobre el libro que hace el servidor
 * ===========================================================
 * Aquí se junta lo que la parte pura (lib/cupos.ts) decide con lo que la base
 * guarda. NO es un archivo «use server» (no se llama desde el navegador): lo
 * usan las acciones del panel — enviar formulario, cambiar estado, cambiar de
 * plan — para que todas apliquen la MISMA regla.
 *
 * Todo es idempotente: cada movimiento lleva una clave que identifica el hecho
 * (consumo:<pedido>:<n>); repetirlo no gasta dos veces. Y la base vuelve a
 * comprobar saldo y «un cupo por pedido» (trigger), así que una carrera entre
 * dos personas del equipo no puede gastar el mismo último cupo.
 */

type Quien = Firmante;

interface FilaLibro {
  plan: string;
  delta: number;
  motivo: string;
  pedido_id: string | null;
}

const aMovimientos = (filas: FilaLibro[]): Movimiento[] =>
  filas
    .filter((f) => esPlan(f.plan))
    .map((f) => ({ plan: f.plan as Plan, delta: f.delta, motivo: f.motivo as MotivoMovimiento, pedidoId: f.pedido_id }));

async function leerLibro(supabase: SupabaseClient, agenciaId: string): Promise<FilaLibro[]> {
  // Una SUMA no puede leerse recortada: se pide el libro completo, de mil en mil.
  const { data } = await todasLasFilas<FilaLibro>(() =>
    supabase.from("agencia_movimientos").select("plan, delta, motivo, pedido_id").eq("agencia_id", agenciaId).order("creado_en").order("id")
  );
  return data;
}

export type ResultadoCupo =
  | { ok: true; consumido: boolean; autorizado?: boolean }
  | { ok: false; error: string; pendiente: boolean };

/**
 * Lo que cuesta el cupo que se gasta AHORA. Los regalos de Invifty (cortesías) se gastan PRIMERO y
 * salen en 0: regalos pendientes = lo regalado de ese plan − los pedidos que ya gastaron uno gratis
 * (cupo_plan = plan y costo_cupo = 0; si el pedido se cancela y el cupo vuelve, deja de contar solo).
 * Una carrera entre dos ventas simultáneas puede dar «gratis» a las dos con un solo regalo pendiente:
 * solo afecta la etiqueta de costo, no el saldo, que la base protege.
 */
async function costoActual(supabase: SupabaseClient, agenciaId: string, plan: Plan): Promise<number> {
  const { data: regalos } = await supabase
    .from("agencia_movimientos").select("delta").eq("agencia_id", agenciaId).eq("plan", plan).eq("motivo", "cortesia");
  const regaladas = ((regalos as { delta: number }[] | null) ?? []).reduce((s, r) => s + (r.delta > 0 ? r.delta : 0), 0);
  let pendientes = 0;
  if (regaladas > 0) {
    const { count } = await supabase
      .from("pedidos").select("id", { count: "exact", head: true })
      .eq("agencia_id", agenciaId).eq("cupo_plan", plan).eq("costo_cupo", 0);
    pendientes = regalosSinGastar(regaladas, count ?? 0);
  }
  return costoConRegalos(pendientes, await costoNormalActual(supabase, agenciaId, plan));
}

async function costoNormalActual(supabase: SupabaseClient, agenciaId: string, plan: Plan): Promise<number> {
  const { data } = await supabase
    .from("agencia_paquetes")
    .select("plan, precio_unitario, estado, creado_en")
    .eq("agencia_id", agenciaId)
    .eq("plan", plan);
  return costoDeCupo(
    ((data as { plan: string; precio_unitario: number; estado: string; creado_en: string }[] | null) ?? []).map((p) => ({
      plan: p.plan, precioUnitario: Number(p.precio_unitario), estado: p.estado, creadoEn: p.creado_en,
    })),
    plan,
    PRECIO_MAYORISTA_SUGERIDO[plan]
  );
}

/**
 * Antes de tocar nada: ¿el pedido puede gastar (o ya gastó) su cupo en `plan`?
 * No escribe. Sirve para frenar un cambio de plan o un envío ANTES de hacerlo.
 */
export async function revisarCupo(
  supabase: SupabaseClient,
  pedidoId: string,
  plan: Plan,
  autorizacion: string | null,
  opciones: { paraCambioDePlan?: boolean } = {}
): Promise<ResultadoCupo> {
  const { data: pedido } = await supabase.from("pedidos").select("agencia_id, cupo_plan").eq("id", pedidoId).single();
  const agenciaId = (pedido?.agencia_id as string | null) ?? null;
  if (!agenciaId) return { ok: true, consumido: false };
  const { data: agencia } = await supabase
    .from("agencias").select("modelo, credito_permitido, limite_credito").eq("id", agenciaId).single();
  const libro = await leerLibro(supabase, agenciaId);
  if (!usaCupos(agencia?.modelo as string | undefined, libro.length)) return { ok: true, consumido: false };
  const movs = aMovimientos(libro);
  const neto = netoDePedido(movs, pedidoId);
  // Cambio de plan: solo importa si el pedido ya gastó un cupo y el plan realmente cambia.
  if (opciones.paraCambioDePlan && (neto > -1 || pedido?.cupo_plan === plan)) return { ok: true, consumido: false };
  const d = decidirConsumo({
    plan,
    saldo: saldosPorPlan(movs)[plan],
    credito: { permitido: !!agencia?.credito_permitido, limite: Number(agencia?.limite_credito ?? 0) },
    netoPedido: opciones.paraCambioDePlan ? 0 : neto,
    autorizacion,
  });
  if (d.accion === "pendiente_aprobacion") return { ok: false, error: d.error, pendiente: true };
  return { ok: true, consumido: d.accion === "ya_consumido", autorizado: d.accion === "consumir" ? d.autorizado : undefined };
}

/**
 * Gasta el cupo de un pedido de agencia (si le toca). Idempotente: si ya lo
 * gastó, no hace nada. Si no hay cupo: { ok:false, pendiente:true } y el pedido
 * queda pendiente de aprobación del equipo (que puede autorizarlo con motivo).
 */
export async function asegurarCupo(
  supabase: SupabaseClient,
  quien: Quien,
  pedidoId: string,
  opciones: { autorizacion?: string | null } = {}
): Promise<ResultadoCupo> {
  try {
    const { data: pedido } = await supabase.from("pedidos").select("id, plan, agencia_id").eq("id", pedidoId).single();
    if (!pedido) return { ok: false, error: "Pedido no encontrado.", pendiente: false };
    const agenciaId = (pedido.agencia_id as string | null) ?? null;
    if (!agenciaId) return { ok: true, consumido: false };
    const plan = pedido.plan as string;
    if (!esPlan(plan)) return { ok: true, consumido: false };

    const { data: agencia } = await supabase
      .from("agencias").select("modelo, credito_permitido, limite_credito").eq("id", agenciaId).single();
    const libro = await leerLibro(supabase, agenciaId);
    if (!usaCupos(agencia?.modelo as string | undefined, libro.length)) return { ok: true, consumido: false };

    const movs = aMovimientos(libro);
    const d = decidirConsumo({
      plan,
      saldo: saldosPorPlan(movs)[plan],
      credito: { permitido: !!agencia?.credito_permitido, limite: Number(agencia?.limite_credito ?? 0) },
      netoPedido: netoDePedido(movs, pedidoId),
      autorizacion: opciones.autorizacion ?? null,
    });
    if (d.accion === "ya_consumido") return { ok: true, consumido: false };
    if (d.accion === "pendiente_aprobacion") return { ok: false, error: d.error, pendiente: true };

    const previos = libro.filter((f) => f.pedido_id === pedidoId && f.motivo === "consumo").length;
    const costo = await costoActual(supabase, agenciaId, plan);
    const { error } = await supabase.from("agencia_movimientos").insert({
      agencia_id: agenciaId, plan, delta: -1, motivo: "consumo", pedido_id: pedidoId,
      autorizado: d.autorizado,
      nota: d.autorizado ? (opciones.autorizacion ?? "").slice(0, 300) : null,
      clave_idempotencia: claveConsumo(pedidoId, previos + 1),
      creado_por: quien.id,
    });
    if (error) {
      // Doble clic / dos personas a la vez: ese consumo ya está en el libro.
      if (error.code === "23505") return { ok: true, consumido: false };
      // La base rechazó por saldo o por «un cupo por pedido»: la regla de la base manda.
      if (error.code === "P0001") {
        return { ok: false, pendiente: true, error: `No hay cupos del plan ${plan} para este pedido: queda pendiente de aprobación.` };
      }
      registrarError("cupos", error, { paso: "consumir", pedido: pedidoId });
      return { ok: false, pendiente: false, error: "No se pudo gastar el cupo. ¿Corriste la migración de cupos (20261212090000)?" };
    }
    const { error: errPedido } = await supabase.from("pedidos").update({ costo_cupo: costo, cupo_plan: plan }).eq("id", pedidoId);
    if (errPedido) registrarError("cupos", errPedido, { paso: "marcar-pedido", pedido: pedidoId });

    await registrarAccion(supabase, quien, "cupo:consumir", "pedido", pedidoId, {
      agencia: agenciaId, plan, costo, autorizado: d.autorizado, motivo: d.autorizado ? opciones.autorizacion ?? null : null,
    });
    return { ok: true, consumido: true, autorizado: d.autorizado };
  } catch (err) {
    registrarError("cupos", err, { paso: "asegurar", pedido: pedidoId });
    return { ok: false, pendiente: false, error: "No se pudo comprobar el cupo de la agencia." };
  }
}

/**
 * Devuelve el cupo si el pedido se cancela ANTES de empezar el diseño. Después
 * del diseño no se devuelve, y eso también queda anotado en la auditoría.
 */
export async function devolverCupoSiCorresponde(
  supabase: SupabaseClient,
  quien: Quien,
  pedidoId: string,
  estadoAnterior: string,
  estadoNuevo: string
): Promise<{ devuelto: boolean }> {
  try {
    const { data: pedido } = await supabase.from("pedidos").select("agencia_id, cupo_plan").eq("id", pedidoId).single();
    const agenciaId = (pedido?.agencia_id as string | null) ?? null;
    if (!agenciaId) return { devuelto: false };
    const { data: filas } = await supabase
      .from("agencia_movimientos").select("plan, delta, motivo, pedido_id").eq("pedido_id", pedidoId);
    const libro = (filas as FilaLibro[] | null) ?? [];
    const neto = libro.reduce((s, f) => s + f.delta, 0);
    const d = decidirDevolucion({ estadoAnterior, estadoNuevo, netoPedido: neto });
    if (!d.devolver) {
      if (estadoNuevo === "cancelado" && neto <= -1) {
        await registrarAccion(supabase, quien, "cupo:no_devuelto", "pedido", pedidoId, { agencia: agenciaId, razon: d.razon, estado_anterior: estadoAnterior });
      }
      return { devuelto: false };
    }
    // Se devuelve al plan del que salió el cupo (el congelado en el pedido), no al plan de hoy.
    const ultimoConsumo = [...libro].reverse().find((f) => f.delta < 0)?.plan;
    const candidato = esPlan(pedido?.cupo_plan) ? (pedido?.cupo_plan as string) : ultimoConsumo;
    if (!candidato || !esPlan(candidato)) return { devuelto: false };
    const planConsumido: Plan = candidato;
    const previas = libro.filter((f) => f.motivo === "devolucion").length;
    const { error } = await supabase.from("agencia_movimientos").insert({
      agencia_id: agenciaId, plan: planConsumido, delta: 1, motivo: "devolucion", pedido_id: pedidoId,
      nota: "Pedido cancelado antes del diseño", clave_idempotencia: claveDevolucion(pedidoId, previas + 1), creado_por: quien.id,
    });
    if (error) {
      if (error.code === "23505") return { devuelto: false };
      registrarError("cupos", error, { paso: "devolver", pedido: pedidoId });
      return { devuelto: false };
    }
    await supabase.from("pedidos").update({ costo_cupo: null, cupo_plan: null }).eq("id", pedidoId);
    await registrarAccion(supabase, quien, "cupo:devolver", "pedido", pedidoId, { agencia: agenciaId, plan: planConsumido });
    return { devuelto: true };
  } catch (err) {
    registrarError("cupos", err, { paso: "devolver", pedido: pedidoId });
    return { devuelto: false };
  }
}

/**
 * El pedido ya gastó un cupo y cambia de plan: se devuelve el del plan anterior
 * y se gasta uno del nuevo. Llámalo DESPUÉS de revisarCupo (que frena el cambio
 * si no hay cupo del plan nuevo).
 */
export async function moverCupoPorCambioDePlan(
  supabase: SupabaseClient,
  quien: Quien,
  pedidoId: string,
  planNuevo: Plan,
  autorizacion: string | null
): Promise<{ movido: boolean; error?: string }> {
  try {
    const { data: pedido } = await supabase.from("pedidos").select("agencia_id, cupo_plan").eq("id", pedidoId).single();
    const agenciaId = (pedido?.agencia_id as string | null) ?? null;
    if (!agenciaId) return { movido: false };
    const { data: filas } = await supabase
      .from("agencia_movimientos").select("plan, delta, motivo, pedido_id").eq("pedido_id", pedidoId);
    const libro = (filas as FilaLibro[] | null) ?? [];
    const neto = libro.reduce((s, f) => s + f.delta, 0);
    const cupoPlan = esPlan(pedido?.cupo_plan) ? (pedido?.cupo_plan as Plan) : null;
    const d = decidirCambioDePlan({ cupoPlan, planNuevo, netoPedido: neto });
    if (d.accion === "nada") return { movido: false };

    const previos = libro.filter((f) => f.motivo === "cambio_plan").length / 2;
    const n = Math.floor(previos) + 1;
    const entrada = await supabase.from("agencia_movimientos").insert({
      agencia_id: agenciaId, plan: d.devolverPlan, delta: 1, motivo: "cambio_plan", pedido_id: pedidoId,
      nota: `Cambio de plan: sale ${d.devolverPlan}`, clave_idempotencia: claveCambioPlan(pedidoId, n, "sale"), creado_por: quien.id,
    });
    if (entrada.error) {
      if (entrada.error.code === "23505") return { movido: false };
      registrarError("cupos", entrada.error, { paso: "cambio-plan-sale", pedido: pedidoId });
      return { movido: false, error: "No se pudo mover el cupo al cambiar de plan." };
    }
    const autorizado = !!autorizacion && autorizacion.trim().length >= 5;
    const consumo = await supabase.from("agencia_movimientos").insert({
      agencia_id: agenciaId, plan: d.consumirPlan, delta: -1, motivo: "cambio_plan", pedido_id: pedidoId, autorizado,
      nota: `Cambio de plan: entra ${d.consumirPlan}`, clave_idempotencia: claveCambioPlan(pedidoId, n, "entra"), creado_por: quien.id,
    });
    if (consumo.error) {
      // Compensación: se vuelve a gastar el cupo del plan de origen para no dejar el pedido sin cupo.
      await supabase.from("agencia_movimientos").insert({
        agencia_id: agenciaId, plan: d.devolverPlan, delta: -1, motivo: "ajuste", pedido_id: pedidoId, autorizado: true,
        nota: "Se deshizo el cambio de plan: no había cupo del plan nuevo", clave_idempotencia: `${claveCambioPlan(pedidoId, n, "entra")}:deshacer`, creado_por: quien.id,
      });
      registrarError("cupos", consumo.error, { paso: "cambio-plan-entra", pedido: pedidoId });
      return { movido: false, error: `No hay cupos del plan ${d.consumirPlan}: el cupo quedó en ${d.devolverPlan}.` };
    }
    const costo = await costoActual(supabase, agenciaId, d.consumirPlan);
    await supabase.from("pedidos").update({ costo_cupo: costo, cupo_plan: d.consumirPlan }).eq("id", pedidoId);
    await registrarAccion(supabase, quien, "cupo:cambio_plan", "pedido", pedidoId, {
      agencia: agenciaId, de: d.devolverPlan, a: d.consumirPlan, costo, autorizado,
    });
    return { movido: true };
  } catch (err) {
    registrarError("cupos", err, { paso: "cambio-plan", pedido: pedidoId });
    return { movido: false, error: "No se pudo mover el cupo al cambiar de plan." };
  }
}

/**
 * Crea un paquete y SUMA sus cupos al libro (el núcleo que comparten «Registrar un
 * paquete» y «Aprobar una solicitud de cupos»). Si el libro rechaza el movimiento,
 * el paquete se retira para no dejar una compra fantasma.
 */
export async function crearPaqueteConCupos(
  supabase: SupabaseClient,
  quien: Quien,
  agenciaId: string,
  p: { plan: Plan; cantidad: number; precioUnitario: number; total: number; nota: string | null },
  clave: string | null
): Promise<{ ok: true; paqueteId: string; repetido?: boolean } | { ok: false; error: string }> {
  const { data, error } = await supabase
    .from("agencia_paquetes")
    .insert({ agencia_id: agenciaId, plan: p.plan, cantidad: p.cantidad, precio_unitario: p.precioUnitario, nota: p.nota, clave_idempotencia: clave, creado_por: quien.id })
    .select("id")
    .single();
  if (error?.code === "23505") return { ok: true, paqueteId: "", repetido: true };
  if (error || !data) {
    registrarError("cupos", error ?? new Error("sin respuesta"), { paso: "paquete" });
    return { ok: false, error: "No se pudo guardar. ¿Corriste la migración de cupos (20261212090000)?" };
  }
  const paqueteId = data.id as string;
  const { error: errMov } = await supabase.from("agencia_movimientos").insert({
    agencia_id: agenciaId, plan: p.plan, delta: p.cantidad, motivo: "compra", paquete_id: paqueteId,
    nota: p.nota, clave_idempotencia: `compra:${paqueteId}`, creado_por: quien.id,
  });
  if (errMov) {
    await supabase.from("agencia_paquetes").delete().eq("id", paqueteId);
    registrarError("cupos", errMov, { paso: "paquete-libro" });
    return { ok: false, error: "No se pudo guardar. ¿Corriste la migración de cupos (20261212090000)?" };
  }
  await registrarAccion(supabase, quien, "cupo:paquete", "agencia", agenciaId, {
    paquete: paqueteId, plan: p.plan, cantidad: p.cantidad, precio_unitario: p.precioUnitario, total: p.total,
  });
  return { ok: true, paqueteId };
}
