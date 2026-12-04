import type { SupabaseClient } from "@supabase/supabase-js";
import { sanearPreferencias } from "./venta-agencia";
import { enTrozos, todasLasFilas } from "./paginar";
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
  // Los saldos y las ganancias son SUMAS: las listas se leen completas, de mil en mil (lib/paginar.ts).
  const [a, p, m, k, b, h, sl, cu] = await Promise.all([
    supabase.from("v_mi_agencia").select(COLUMNAS.agencia).maybeSingle(),
    todasLasFilas<FilaPedidoAgencia>(() => supabase.from("v_pedidos_agencia").select(COLUMNAS.pedidos).order("creado_en", { ascending: false }).order("id"), LIMITE),
    todasLasFilas<FilaMovimientoAgencia>(() => supabase.from("v_cupos_agencia").select(COLUMNAS.movimientos).order("creado_en", { ascending: false }).order("id"), LIMITE),
    todasLasFilas<DatosPortal["paquetes"][number]>(() => supabase.from("v_paquetes_agencia").select(COLUMNAS.paquetes).order("creado_en", { ascending: false }).order("id"), 5000),
    todasLasFilas<DatosPortal["abonos"][number]>(() => supabase.from("v_abonos_agencia").select(COLUMNAS.abonos).order("creado_en", { ascending: false }).order("id"), 5000),
    todasLasFilas<FilaHistorialAgencia>(() => supabase.from("v_historial_agencia").select(COLUMNAS.historial).order("creado_en", { ascending: true }).order("pedido_id").order("estado_nuevo"), LIMITE),
    supabase.from("v_solicitudes_agencia").select(COLUMNAS.solicitudes).order("creado_en", { ascending: false }).limit(100),
    // Sus preferencias de avisos: la política «agencia ve su cuenta» le deja leer SU fila.
    supabase.from("cuentas_agencia").select("avisos").maybeSingle(),
  ]);
  if (a.error || !a.data) return null;
  return {
    agencia: a.data as unknown as FilaMiAgencia,
    pedidos: p.data,
    movimientos: m.data,
    paquetes: k.data,
    abonos: b.data,
    historial: h.data,
    solicitudes: (sl.data ?? []) as unknown as FilaSolicitudAgencia[],
    avisos: sanearPreferencias((cu.data as { avisos?: unknown } | null)?.avisos),
  };
}

export async function cargarComoEquipo(supabase: SupabaseClient, agenciaId: string): Promise<DatosPortal | null> {
  const { data: agencia } = await supabase.from("agencias").select(COLUMNAS.agencia).eq("id", agenciaId).maybeSingle();
  if (!agencia) return null;

  type Base = {
    id: string; tipo_evento: string; fecha_evento: string | null; plan: string; estado: string; creado_en: string;
    precio_venta_agencia: number | null; costo_cupo: number | null; cupo_plan: string | null;
    clientes: { nombre: string } | { nombre: string }[] | null;
    invitaciones: { slug: string; estado: string; publicada_en: string | null; creado_en: string }[] | null;
  };
  const { data: pedidosFilas } = await todasLasFilas<Base>(
    () => supabase
      .from("pedidos")
      .select("id, tipo_evento, fecha_evento, plan, estado, creado_en, precio_venta_agencia, costo_cupo, cupo_plan, clientes(nombre), invitaciones(slug, estado, publicada_en, creado_en)")
      .eq("agencia_id", agenciaId).order("creado_en", { ascending: false }).order("id"),
    LIMITE
  );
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

  const [m, k, b, hist, sl, cu] = await Promise.all([
    todasLasFilas<{ id: string; plan: string; delta: number; motivo: string; pedido_id: string | null; creado_en: string }>(
      () => supabase.from("agencia_movimientos").select("id, plan, delta, motivo, pedido_id, creado_en").eq("agencia_id", agenciaId).order("creado_en", { ascending: false }).order("id"), LIMITE
    ),
    todasLasFilas<DatosPortal["paquetes"][number]>(() => supabase.from("agencia_paquetes").select(COLUMNAS.paquetes).eq("agencia_id", agenciaId).order("creado_en", { ascending: false }).order("id"), 5000),
    todasLasFilas<{ id: string; monto: number; metodo: string | null; referencia: string | null; fecha_efectiva: string | null; creado_en: string; anulado_en: string | null }>(
      () => supabase.from("agencia_pagos").select("id, monto, metodo, referencia, fecha_efectiva, creado_en, anulado_en").eq("agencia_id", agenciaId).order("creado_en", { ascending: false }).order("id"), 5000
    ),
    // El historial de estados de sus pedidos: de a 50 ids (una lista larga en la dirección de la petición falla).
    enTrozos<{ entidad_id: string; estado_nuevo: string; creado_en: string }>(pedidos.map((p) => p.id), async (trozo) =>
      ((await supabase.from("historial_estados").select("entidad_id, estado_nuevo, creado_en").eq("entidad", "pedido").in("entidad_id", trozo).order("creado_en", { ascending: true }).limit(1000)).data ?? []) as { entidad_id: string; estado_nuevo: string; creado_en: string }[], 50
    ),
    supabase.from("solicitudes_cupos").select(COLUMNAS.solicitudes).eq("agencia_id", agenciaId).order("creado_en", { ascending: false }).limit(100),
    supabase.from("cuentas_agencia").select("avisos").eq("agencia_id", agenciaId).maybeSingle(),
  ]);

  return {
    agencia: agencia as unknown as FilaMiAgencia,
    pedidos,
    movimientos: m.data.map(({ id, ...x }) => ({ id, ...x, cliente_nombre: x.pedido_id ? nombreDe.get(x.pedido_id) ?? null : null })),
    paquetes: k.data,
    abonos: b.data.map(({ anulado_en, ...resto }) => ({ ...resto, anulado: anulado_en !== null })),
    historial: hist.map((x) => ({ pedido_id: x.entidad_id, estado_nuevo: x.estado_nuevo, creado_en: x.creado_en })).sort((a, z) => (a.creado_en < z.creado_en ? -1 : 1)),
    solicitudes: (sl.data ?? []) as unknown as FilaSolicitudAgencia[],
    avisos: sanearPreferencias((cu.data as { avisos?: unknown } | null)?.avisos),
  };
}
