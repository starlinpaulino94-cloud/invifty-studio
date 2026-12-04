import { todasLasFilas } from "./paginar";
import type { SupabaseClient } from "@supabase/supabase-js";
import { esCanal } from "./canales";
import type { GastoConCampana, LeadParaReporte, PedidoConUtm } from "./reporte-canales";
import type { PagoParaGanancia } from "./ganancias";
import { normalizarFila, type FilaEmbudo } from "./embudo";

/**
 * LA LECTURA DE LOS REPORTES DE CANALES
 * ======================================
 * Un solo sitio que lee pedidos, pagos, gastos y leads para TODAS las pantallas
 * de reportes, y los entrega ya en la forma que piden las funciones puras.
 * Así ninguna pantalla hace consultas sueltas y todas ven los mismos datos.
 *
 * Acotado a las 5.000 filas más recientes (igual que /panel/metricas): años de
 * negocio para un estudio. Si algún día se queda corto, el paso honesto es
 * calcular en SQL, no subir el tope.
 *
 * Cada lectura falla SOLA: sin la migración de canal o la de gastos, la
 * pantalla lo dice en vez de caerse.
 */

const TOPE = 5000;

export interface PedidoDeReporte extends PedidoConUtm {
  agenciaId: string | null;
  plan: string | null;
  tipoEvento: string | null;
  plantillaElegida: string | null;
  origen: string | null;
  precio: number;
  canalCorregido: boolean;
}

export interface DatosDeReporte {
  pedidos: PedidoDeReporte[];
  pagos: PagoParaGanancia[];
  gastos: GastoConCampana[];
  leads: LeadParaReporte[];
  /** Falta la migración de canal de origen (las filas no traen `canal`). */
  sinMigracionCanal: boolean;
  /** Falta la migración de gastos (no es grave: el costo queda en cero). */
  sinMigracionGastos: boolean;
}

type FilaPedido = {
  id: string; cliente_id: string; canal?: string | null; agencia_id?: string | null; estado: string; plan: string | null;
  tipo_evento: string | null; plantilla_elegida?: string | null; origen?: string | null; precio: number | null;
  utm?: Record<string, string> | null; creado_en: string; primer_contacto_en?: string | null; canal_corregido_en?: string | null;
};

export async function cargarDatosDeReporte(supabase: SupabaseClient): Promise<DatosDeReporte> {
  // De mil en mil: Supabase recorta en silencio a su «Max rows» (1000 por defecto) aunque se pida más,
  // y un reporte de dinero con las filas recortadas da números equivocados que parecen correctos.
  const [pedidosR, pagosR, gastosR, leadsR] = await Promise.all([
    todasLasFilas<Record<string, unknown>>(() =>
      supabase
        .from("pedidos")
        .select("id, cliente_id, canal, agencia_id, estado, plan, tipo_evento, plantilla_elegida, origen, precio, utm, creado_en, primer_contacto_en, canal_corregido_en")
        .order("creado_en", { ascending: false }).order("id"), TOPE),
    todasLasFilas<Record<string, unknown>>(() => supabase.from("pagos").select("pedido_id, monto, tipo, anulado_en, fecha").order("fecha", { ascending: false }).order("id"), TOPE),
    todasLasFilas<Record<string, unknown>>(() => supabase.from("gastos_canal").select("canal, campana, desde, hasta, monto_dop, anulado_en").order("desde", { ascending: false }).order("id"), TOPE),
    todasLasFilas<Record<string, unknown>>(() => supabase.from("leads").select("fuente, estado, creado_en").order("creado_en", { ascending: false }).order("id"), TOPE),
  ]);

  const filas = (pedidosR.error ? [] : pedidosR.data) as unknown as FilaPedido[];
  return {
    sinMigracionCanal: !!pedidosR.error,
    sinMigracionGastos: !!gastosR.error,
    pedidos: filas.map((p) => ({
      id: p.id,
      clienteId: p.cliente_id,
      canal: esCanal(p.canal) ? p.canal : null,
      agenciaId: p.agencia_id ?? null,
      estado: p.estado,
      plan: p.plan,
      tipoEvento: p.tipo_evento,
      plantillaElegida: p.plantilla_elegida ?? null,
      origen: p.origen ?? null,
      precio: Number(p.precio) || 0,
      utm: p.utm ?? null,
      creadoEn: p.creado_en,
      primerContactoEn: p.primer_contacto_en ?? null,
      canalCorregido: !!p.canal_corregido_en,
    })),
    pagos: ((pagosR.data ?? []) as { pedido_id: string; monto: number; tipo: "pago" | "reembolso" | "ajuste"; anulado_en: string | null; fecha: string }[]).map((p) => ({
      pedidoId: p.pedido_id, monto: Number(p.monto), tipo: p.tipo, anuladoEn: p.anulado_en, fecha: p.fecha,
    })),
    gastos: ((gastosR.error ? [] : gastosR.data ?? []) as { canal: string; campana: string | null; desde: string; hasta: string; monto_dop: number; anulado_en: string | null }[]).map((g) => ({
      canal: g.canal, campana: g.campana, desde: g.desde, hasta: g.hasta, montoDop: Number(g.monto_dop), anulado: !!g.anulado_en,
    })),
    leads: ((leadsR.error ? [] : leadsR.data ?? []) as { fuente: string; estado: string; creado_en: string }[]).map((l) => ({
      fuente: l.fuente, estado: l.estado, creadoEn: l.creado_en,
    })),
  };
}

/** El embudo de un periodo (función SQL). Vacío si la migración de visitas aún no corrió. */
export async function cargarEmbudo(supabase: SupabaseClient, desde: Date, hasta: Date): Promise<FilaEmbudo[]> {
  const { data, error } = await supabase.rpc("embudo_canales", { p_desde: desde.toISOString(), p_hasta: hasta.toISOString() });
  if (error) return [];
  return ((data ?? []) as unknown[]).map(normalizarFila);
}
