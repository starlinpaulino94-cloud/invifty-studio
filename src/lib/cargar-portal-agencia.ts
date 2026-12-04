import type { SupabaseClient } from "@supabase/supabase-js";
import { sanearPreferencias } from "./venta-agencia";
import { COLUMNAS, type DatosPortal, type FilaHistorialAgencia, type FilaSolicitudAgencia, type FilaMiAgencia, type FilaMovimientoAgencia, type FilaPedidoAgencia } from "./portal-agencia";

/**
 * DE DÓNDE SALEN LOS DATOS DEL PORTAL
 * ====================================
 * Dos caminos que entregan LA MISMA forma (`DatosPortal`):
 *
 *  1. cargarDesdeVistas — la agencia, con SU sesión. Lee solo las vistas
 *     acotadas: aunque esta función pidiera una columna de más, la base no la
 *     tiene en ninguna vista que ella pueda leer.
 *  2. cargarComoEquipo — «entrar como la agencia» (soporte): el equipo, con su
 *     sesión, arma lo MISMO desde las tablas, pidiendo solo las columnas que las
 *     vistas exponen. Así lo que ve soporte es exactamente lo que ve la agencia.
 *
 * Si falta la migración (las vistas no existen) devuelve null.
 */

const LIMITE = 20000;

export async function cargarDesdeVistas(supabase: SupabaseClient): Promise<DatosPortal | null> {
  const [a, p, m, k, b, h, sl, cu] = await Promise.all([
    supabase.from("v_mi_agencia").select(COLUMNAS.agencia).maybeSingle(),
    supabase.from("v_pedidos_agencia").select(COLUMNAS.pedidos).order("creado_en", { ascending: false }).limit(LIMITE),
    supabase.from("v_cupos_agencia").select(COLUMNAS.movimientos).order("creado_en", { ascending: false }).limit(LIMITE),
    supabase.from("v_paquetes_agencia").select(COLUMNAS.paquetes).order("creado_en", { ascending: false }).limit(1000),
    supabase.from("v_abonos_agencia").select(COLUMNAS.abonos).order("creado_en", { ascending: false }).limit(1000),
    supabase.from("v_historial_agencia").select(COLUMNAS.historial).order("creado_en", { ascending: true }).limit(LIMITE),
    supabase.from("v_solicitudes_agencia").select(COLUMNAS.solicitudes).order("creado_en", { ascending: false }).limit(100),
    // Sus preferencias de avisos: la política «agencia ve su cuenta» le deja leer SU fila.
    supabase.from("cuentas_agencia").select("avisos").maybeSingle(),
  ]);
  if (a.error || !a.data) return null;
  return {
    agencia: a.data as unknown as FilaMiAgencia,
    pedidos: (p.data ?? []) as unknown as FilaPedidoAgencia[],
    movimientos: (m.data ?? []) as unknown as FilaMovimientoAgencia[],
    paquetes: (k.data ?? []) as unknown as DatosPortal["paquetes"],
    abonos: (b.data ?? []) as unknown as DatosPortal["abonos"],
    historial: (h.data ?? []) as unknown as FilaHistorialAgencia[],
    solicitudes: (sl.data ?? []) as unknown as FilaSolicitudAgencia[],
    avisos: sanearPreferencias((cu.data as { avisos?: unknown } | null)?.avisos),
  };
}

export async function cargarComoEquipo(supabase: SupabaseClient, agenciaId: string): Promise<DatosPortal | null> {
  const { data: agencia } = await supabase.from("agencias").select(COLUMNAS.agencia).eq("id", agenciaId).maybeSingle();
  if (!agencia) return null;

  const { data: pedidosBase } = await supabase
    .from("pedidos")
    .select("id, tipo_evento, fecha_evento, plan, estado, creado_en, precio_venta_agencia, costo_cupo, cupo_plan, clientes(nombre), invitaciones(slug, estado, publicada_en, creado_en)")
    .eq("agencia_id", agenciaId)
    .order("creado_en", { ascending: false })
    .limit(LIMITE);

  type Base = {
    id: string; tipo_evento: string; fecha_evento: string | null; plan: string; estado: string; creado_en: string;
    precio_venta_agencia: number | null; costo_cupo: number | null; cupo_plan: string | null;
    clientes: { nombre: string } | { nombre: string }[] | null;
    invitaciones: { slug: string; estado: string; publicada_en: string | null; creado_en: string }[] | null;
  };
  const pedidosFilas = (pedidosBase ?? []) as unknown as Base[];
  const nombreDe = new Map<string, string>();
  const pedidos: FilaPedidoAgencia[] = pedidosFilas.map((p) => {
    const cli = Array.isArray(p.clientes) ? p.clientes[0] : p.clientes;
    nombreDe.set(p.id, cli?.nombre ?? "—");
    // La invitación más reciente, igual que la vista.
    const inv = [...(p.invitaciones ?? [])].sort((x, y) => (x.creado_en < y.creado_en ? 1 : -1))[0];
    return {
      id: p.id, cliente_nombre: cli?.nombre ?? "—", tipo_evento: p.tipo_evento, fecha_evento: p.fecha_evento, plan: p.plan, estado: p.estado,
      creado_en: p.creado_en, precio_venta_agencia: p.precio_venta_agencia, costo_cupo: p.costo_cupo, cupo_plan: p.cupo_plan,
      invitacion_slug: inv?.slug ?? null, invitacion_estado: inv?.estado ?? null, publicada_en: inv?.publicada_en ?? null,
    };
  });

  const [m, k, b, h, sl, cu] = await Promise.all([
    supabase.from("agencia_movimientos").select("id, plan, delta, motivo, pedido_id, creado_en").eq("agencia_id", agenciaId).order("creado_en", { ascending: false }).limit(LIMITE),
    supabase.from("agencia_paquetes").select(COLUMNAS.paquetes).eq("agencia_id", agenciaId).order("creado_en", { ascending: false }).limit(1000),
    supabase.from("agencia_pagos").select("id, monto, metodo, referencia, fecha_efectiva, creado_en, anulado_en").eq("agencia_id", agenciaId).order("creado_en", { ascending: false }).limit(1000),
    pedidos.length
      ? supabase.from("historial_estados").select("entidad_id, estado_nuevo, creado_en").eq("entidad", "pedido").in("entidad_id", pedidos.map((p) => p.id).slice(0, 1000)).order("creado_en", { ascending: true }).limit(LIMITE)
      : Promise.resolve({ data: [] as { entidad_id: string; estado_nuevo: string; creado_en: string }[] }),
    supabase.from("solicitudes_cupos").select(COLUMNAS.solicitudes).eq("agencia_id", agenciaId).order("creado_en", { ascending: false }).limit(100),
    supabase.from("cuentas_agencia").select("avisos").eq("agencia_id", agenciaId).maybeSingle(),
  ]);

  return {
    agencia: agencia as unknown as FilaMiAgencia,
    pedidos,
    movimientos: ((m.data ?? []) as { id: string; plan: string; delta: number; motivo: string; pedido_id: string | null; creado_en: string }[]).map((x) => ({
      ...x, cliente_nombre: x.pedido_id ? nombreDe.get(x.pedido_id) ?? null : null,
    })),
    paquetes: (k.data ?? []) as unknown as DatosPortal["paquetes"],
    abonos: ((b.data ?? []) as { id: string; monto: number; metodo: string | null; referencia: string | null; fecha_efectiva: string | null; creado_en: string; anulado_en: string | null }[]).map(
      ({ anulado_en, ...resto }) => ({ ...resto, anulado: anulado_en !== null })
    ),
    historial: ((h.data ?? []) as { entidad_id: string; estado_nuevo: string; creado_en: string }[]).map((x) => ({
      pedido_id: x.entidad_id, estado_nuevo: x.estado_nuevo, creado_en: x.creado_en,
    })),
    solicitudes: (sl.data ?? []) as unknown as FilaSolicitudAgencia[],
    avisos: sanearPreferencias((cu.data as { avisos?: unknown } | null)?.avisos),
  };
}
