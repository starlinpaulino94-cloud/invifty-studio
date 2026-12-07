import { PLANES_CUPO, desglosePorPlan, esPlan, redondear, type DesglosePlan } from "./cupos";
import { economiaDeAgencia } from "./ganancias";
import { UMBRAL_CUPOS_BAJOS } from "./alertas";
import { PLANES } from "./planes";
import type { PreferenciasAvisos } from "./venta-agencia";
import type { Plan } from "./tipos";

/**
 * EL PORTAL DE LA AGENCIA — lógica pura
 * ======================================
 * Todo lo que el portal muestra se calcula aquí, con funciones puras sobre
 * las filas que entregan las VISTAS acotadas (supabase/migrations/
 * 20261213090000_portal-agencia.sql). El portal y la vista de soporte «entrar
 * como la agencia» usan EXACTAMENTE estas funciones: no hay dos cálculos que
 * puedan discrepar, y las cifras coinciden con la ficha del equipo
 * (economiaDeAgencia, desglosePorPlan).
 */

/* ---------- Las filas de las vistas ---------- */

export interface FilaPedidoAgencia {
  id: string;
  cliente_nombre: string;
  tipo_evento: string;
  fecha_evento: string | null;
  plan: string;
  estado: string;
  creado_en: string;
  precio_venta_agencia: number | null;
  costo_cupo: number | null;
  cupo_plan: string | null;
  invitacion_slug: string | null;
  invitacion_estado: string | null;
  publicada_en: string | null;
}
export interface FilaMovimientoAgencia {
  id: string;
  plan: string;
  delta: number;
  motivo: string;
  pedido_id: string | null;
  cliente_nombre: string | null;
  creado_en: string;
}
export interface FilaPaqueteAgencia {
  id: string; plan: string; cantidad: number; precio_unitario: number; total: number; estado: string; creado_en: string;
}
export interface FilaAbonoAgencia {
  id: string; monto: number; metodo: string | null; referencia: string | null; fecha_efectiva: string | null; creado_en: string; anulado: boolean;
}
export interface FilaHistorialAgencia { pedido_id: string; estado_nuevo: string; creado_en: string }
export interface FilaMiAgencia {
  id: string; nombre: string; codigo: string; modelo: string; comision_pct: number | null; credito_permitido: boolean; limite_credito: number;
}

export interface FilaSolicitudAgencia {
  id: string; plan: string; cantidad: number; estado: string; motivo_rechazo: string | null; creado_en: string; resuelta_en: string | null;
}

export interface DatosPortal {
  agencia: FilaMiAgencia;
  pedidos: FilaPedidoAgencia[];
  movimientos: FilaMovimientoAgencia[];
  paquetes: FilaPaqueteAgencia[];
  abonos: FilaAbonoAgencia[];
  historial: FilaHistorialAgencia[];
  solicitudes: FilaSolicitudAgencia[];
  /** Qué correos quiere recibir (todos encendidos salvo que los apague). */
  avisos: PreferenciasAvisos;
}

/** Las columnas EXACTAS que se piden a cada vista (y que el modo soporte imita desde las tablas). */
export const COLUMNAS = {
  pedidos: "id, cliente_nombre, tipo_evento, fecha_evento, plan, estado, creado_en, precio_venta_agencia, costo_cupo, cupo_plan, invitacion_slug, invitacion_estado, publicada_en",
  movimientos: "id, plan, delta, motivo, pedido_id, cliente_nombre, creado_en",
  paquetes: "id, plan, cantidad, precio_unitario, total, estado, creado_en",
  abonos: "id, monto, metodo, referencia, fecha_efectiva, creado_en, anulado",
  historial: "pedido_id, estado_nuevo, creado_en",
  agencia: "id, nombre, codigo, modelo, comision_pct, credito_permitido, limite_credito",
  solicitudes: "id, plan, cantidad, estado, motivo_rechazo, creado_en, resuelta_en",
} as const;

/* ---------- El estado, en palabras de agencia ---------- */

export type TonoEstado = "espera" | "trabajo" | "revision" | "listo" | "cerrado";

export interface EstadoAgencia {
  texto: string;
  /** Qué significa y qué puede hacer la agencia. */
  explicacion: string;
  tono: TonoEstado;
}

/**
 * La agencia no ve los estados internos del equipo («formulario_completado»,
 * «revision_cliente»…): ve palabras que entiende y qué significan.
 */
export function estadoParaAgencia(estado: string, invitacionEstado: string | null): EstadoAgencia {
  switch (estado) {
    case "nuevo":
      return { texto: "Esperando el pago", explicacion: "Tu cliente eligió su plantilla. Cuando confirmemos el pago le enviamos el formulario.", tono: "espera" };
    case "formulario_enviado":
      return { texto: "Esperando el formulario", explicacion: "Ya le enviamos el formulario a tu cliente. Si tarda en llenarlo, recuérdaselo.", tono: "espera" };
    case "formulario_completado":
      return { texto: "En cola de diseño", explicacion: "Tu cliente ya llenó el formulario. Pronto empezamos a diseñar.", tono: "trabajo" };
    case "en_diseno":
      return { texto: "En diseño", explicacion: "Estamos diseñando la invitación.", tono: "trabajo" };
    case "revision_cliente":
      return { texto: "En revisión del cliente", explicacion: "Tu cliente está revisando la invitación y puede pedir cambios.", tono: "revision" };
    case "entregada":
    case "activa":
      return invitacionEstado === "publicada"
        ? { texto: "Publicada", explicacion: "La invitación está en línea. Ya puedes ver su enlace.", tono: "listo" }
        : { texto: "Lista para publicar", explicacion: "La invitación está terminada y la estamos publicando.", tono: "listo" };
    case "vencida":
      return { texto: "Vencida", explicacion: "La invitación llegó al final de su vigencia y ya no está en línea.", tono: "cerrado" };
    case "cancelado":
      return { texto: "Cancelada", explicacion: "El pedido se canceló.", tono: "cerrado" };
    default:
      return { texto: "En proceso", explicacion: "Estamos trabajando en este pedido.", tono: "trabajo" };
  }
}

/** Estados «en el aire»: la agencia puede necesitar hacer algo. */
export const ESTADOS_ESPERANDO_CLIENTE = ["nuevo", "formulario_enviado"] as const;

/* ---------- Meses y plata ---------- */

/** «2026-12» (en UTC, como todos los reportes del sistema). */
export const mesDe = (iso: string): string => iso.slice(0, 7);

export function nombreDeMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  if (!a || !m) return mes;
  return new Date(Date.UTC(a, m - 1, 1)).toLocaleDateString("es-DO", { month: "long", year: "numeric", timeZone: "UTC" });
}

/**
 * ¿Cuándo se «vendió» una invitación? Cuando gastó su cupo (la primera vez que
 * el libro le descontó uno); si no hay ese dato, cuando se creó el pedido.
 */
export function fechaDeVenta(
  pedido: Pick<FilaPedidoAgencia, "id" | "creado_en">,
  movimientos: Pick<FilaMovimientoAgencia, "pedido_id" | "delta" | "creado_en">[]
): string {
  let primera: string | null = null;
  for (const m of movimientos) {
    if (m.pedido_id === pedido.id && m.delta < 0 && (primera === null || m.creado_en < primera)) primera = m.creado_en;
  }
  return primera ?? pedido.creado_en;
}

export interface VentaAgencia {
  pedidoId: string;
  cliente: string;
  plan: Plan;
  fecha: string;
  mes: string;
  /** Lo que ELLA declaró cobrar; null = no lo ha anotado. */
  precioVenta: number | null;
  costoCupo: number;
  /** precioVenta − costoCupo; null si no hay precio de venta. Una pérdida sale negativa, tal cual. */
  ganancia: number | null;
}

/** Las invitaciones que ya gastaron cupo = las que cuentan como vendidas. */
export function ventasDeAgencia(datos: Pick<DatosPortal, "pedidos" | "movimientos">): VentaAgencia[] {
  return datos.pedidos
    .filter((p) => esPlan(p.cupo_plan))
    .map((p) => {
      const fecha = fechaDeVenta(p, datos.movimientos);
      const costo = Number(p.costo_cupo ?? 0);
      const precio = p.precio_venta_agencia === null || p.precio_venta_agencia === undefined ? null : Number(p.precio_venta_agencia);
      return {
        pedidoId: p.id, cliente: p.cliente_nombre, plan: p.cupo_plan as Plan, fecha, mes: mesDe(fecha),
        precioVenta: precio, costoCupo: costo, ganancia: precio === null ? null : redondear(precio - costo),
      };
    })
    .sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
}

export interface FilaGananciaAgencia {
  clave: string;
  invitaciones: number;
  /** Cuántas tienen precio de venta anotado: solo ellas cuentan en ventas y ganancia. */
  conPrecio: number;
  vendido: number;
  costo: number;
  ganancia: number;
}

function agrupar(ventas: VentaAgencia[], claveDe: (v: VentaAgencia) => string): FilaGananciaAgencia[] {
  const m = new Map<string, FilaGananciaAgencia>();
  for (const v of ventas) {
    const k = claveDe(v);
    const f = m.get(k) ?? { clave: k, invitaciones: 0, conPrecio: 0, vendido: 0, costo: 0, ganancia: 0 };
    f.invitaciones++;
    if (v.precioVenta !== null) {
      f.conPrecio++;
      f.vendido = redondear(f.vendido + v.precioVenta);
      f.costo = redondear(f.costo + v.costoCupo);
      f.ganancia = redondear(f.ganancia + (v.precioVenta - v.costoCupo));
    }
    m.set(k, f);
  }
  return [...m.values()];
}

/** Ganancia por mes, el más reciente primero. */
export const gananciaPorMes = (ventas: VentaAgencia[]): FilaGananciaAgencia[] =>
  agrupar(ventas, (v) => v.mes).sort((a, b) => (a.clave < b.clave ? 1 : -1));

/** Ganancia por plan, en el orden de los planes. */
export const gananciaPorPlan = (ventas: VentaAgencia[]): FilaGananciaAgencia[] =>
  agrupar(ventas, (v) => v.plan).sort((a, b) => PLANES_CUPO.indexOf(a.clave as Plan) - PLANES_CUPO.indexOf(b.clave as Plan));

export function totalGanancia(filas: FilaGananciaAgencia[]): FilaGananciaAgencia {
  return filas.reduce(
    (t, f) => ({
      clave: "total", invitaciones: t.invitaciones + f.invitaciones, conPrecio: t.conPrecio + f.conPrecio,
      vendido: redondear(t.vendido + f.vendido), costo: redondear(t.costo + f.costo), ganancia: redondear(t.ganancia + f.ganancia),
    }),
    { clave: "total", invitaciones: 0, conPrecio: 0, vendido: 0, costo: 0, ganancia: 0 }
  );
}

/* ---------- Cupos ---------- */

export interface CuposDelPortal {
  planes: (DesglosePlan & { bajo: boolean; sinCupos: boolean })[];
  /** Planes en los que ya recibió algo alguna vez (los demás no se anuncian como «bajos»). */
  total: number;
}

export function cuposDelPortal(movimientos: Pick<FilaMovimientoAgencia, "plan" | "delta" | "pedido_id">[]): CuposDelPortal {
  const desglose = desglosePorPlan(
    movimientos.filter((m) => esPlan(m.plan)).map((m) => ({ plan: m.plan as Plan, delta: m.delta, pedidoId: m.pedido_id }))
  );
  return {
    planes: desglose.map((d) => ({
      ...d,
      bajo: d.recibidos > 0 && d.disponibles <= UMBRAL_CUPOS_BAJOS,
      sinCupos: d.recibidos > 0 && d.disponibles <= 0,
    })),
    total: desglose.reduce((s, d) => s + d.disponibles, 0),
  };
}

/** Cómo se llama cada movimiento del libro para la agencia. */
/** «1 cupo» / «3 cupos». */
export const cuposTexto = (n: number): string => `${n} ${Math.abs(n) === 1 ? "cupo" : "cupos"}`;
/** «1 usado de 15» / «3 usados de 15». */
export const usadosDeTexto = (usados: number, recibidos: number): string => `${usados} ${usados === 1 ? "usado" : "usados"} de ${recibidos}`;

/** Lo que Invifty le ha regalado a la agencia, por plan y en total (solo cortesías que suman). */
export function regalosDeLaAgencia(movs: Pick<FilaMovimientoAgencia, "plan" | "delta" | "motivo">[]): { total: number; porPlan: { plan: string; cantidad: number }[] } {
  const por = new Map<string, number>();
  for (const m of movs) if (m.motivo === "cortesia" && m.delta > 0) por.set(m.plan, (por.get(m.plan) ?? 0) + m.delta);
  const porPlan = [...por.entries()].map(([plan, cantidad]) => ({ plan, cantidad }));
  return { total: porPlan.reduce((s, f) => s + f.cantidad, 0), porPlan };
}

export function rotuloMovimiento(motivo: string, delta: number): string {
  switch (motivo) {
    case "compra": return "Compra de paquete";
    case "consumo": return "Invitación vendida";
    case "devolucion": return "Cupo devuelto (pedido cancelado)";
    case "cambio_plan": return delta > 0 ? "Cambio de plan: sale el cupo anterior" : "Cambio de plan: entra el cupo nuevo";
    case "cortesia": return "🎁 Regalo de Invifty";
    case "ajuste": return "Ajuste de Invifty";
    case "anulacion_paquete": return "Paquete anulado";
    default: return motivo;
  }
}

/* ---------- Estado de cuenta ---------- */

export function cuentaDeAgencia(datos: Pick<DatosPortal, "paquetes" | "abonos" | "pedidos">) {
  const economia = economiaDeAgencia({
    paquetes: datos.paquetes.filter((p) => p.estado === "activo").map((p) => ({ cantidad: Number(p.cantidad), precioUnitario: Number(p.precio_unitario) })),
    consumos: datos.pedidos.filter((p) => esPlan(p.cupo_plan)).map((p) => ({
      costoCupo: Number(p.costo_cupo ?? 0), precioVenta: p.precio_venta_agencia === null ? null : Number(p.precio_venta_agencia),
    })),
  });
  const abonado = redondear(datos.abonos.filter((a) => !a.anulado).reduce((s, a) => s + Number(a.monto), 0));
  const porPagar = redondear(economia.facturado - abonado);
  return { economia, comprado: economia.facturado, abonado, porPagar, saldoAFavor: porPagar < 0 ? -porPagar : 0 };
}

/* ---------- Resumen y atención ---------- */

export interface Atencion {
  clave: string;
  texto: string;
  /** A qué sección lleva. */
  ruta: "invitaciones" | "cupos";
  nivel: "aviso" | "info";
}

const DIA_MS = 86_400_000;
export const DIAS_FORMULARIO_SIN_LLENAR = 3;

/** «Lo que requiere tu atención»: lo accionable, sin ruido. */
export function atencionDeAgencia(datos: Pick<DatosPortal, "pedidos" | "movimientos">, ahoraMs: number): Atencion[] {
  const out: Atencion[] = [];
  const cupos = cuposDelPortal(datos.movimientos);
  for (const p of cupos.planes) {
    if (p.sinCupos) out.push({ clave: `sin:${p.plan}`, texto: `Te quedaste sin cupos del plan ${PLANES[p.plan as Plan]?.nombre ?? p.plan}: tus pedidos nuevos de ese plan quedarán esperando aprobación.`, ruta: "cupos", nivel: "aviso" });
    else if (p.bajo) out.push({ clave: `bajo:${p.plan}`, texto: `Te quedan ${cuposTexto(p.disponibles)} del plan ${PLANES[p.plan as Plan]?.nombre ?? p.plan}. Pide más antes de quedarte sin ellos.`, ruta: "cupos", nivel: "aviso" });
  }
  const lentos = datos.pedidos.filter((p) => p.estado === "formulario_enviado" && ahoraMs - Date.parse(p.creado_en) > DIAS_FORMULARIO_SIN_LLENAR * DIA_MS);
  if (lentos.length > 0) {
    out.push({
      clave: "formularios", ruta: "invitaciones", nivel: "aviso",
      texto: `${lentos.length} cliente${lentos.length === 1 ? "" : "s"} no ha${lentos.length === 1 ? "" : "n"} llenado el formulario en más de ${DIAS_FORMULARIO_SIN_LLENAR} días. Un recordatorio tuyo ayuda.`,
    });
  }
  const enRevision = datos.pedidos.filter((p) => p.estado === "revision_cliente").length;
  if (enRevision > 0) {
    out.push({ clave: "revision", ruta: "invitaciones", nivel: "info", texto: `${enRevision} invitación${enRevision === 1 ? " está" : "es están"} en revisión de tu cliente.` });
  }
  return out;
}

export interface ResumenPortal {
  cupos: CuposDelPortal;
  vendidasEsteMes: number;
  gananciaEsteMes: number;
  /** Vendidas del mes que no tienen precio de venta anotado (para avisarlo). */
  sinPrecioEsteMes: number;
  enCurso: number;
  publicadas: number;
  atencion: Atencion[];
}

export function resumenDelPortal(datos: DatosPortal, ahoraMs: number): ResumenPortal {
  const mes = new Date(ahoraMs).toISOString().slice(0, 7);
  const ventas = ventasDeAgencia(datos).filter((v) => v.mes === mes);
  const fila = totalGanancia(agrupar(ventas, () => mes));
  return {
    cupos: cuposDelPortal(datos.movimientos),
    vendidasEsteMes: ventas.length,
    gananciaEsteMes: fila.ganancia,
    sinPrecioEsteMes: ventas.filter((v) => v.precioVenta === null).length,
    enCurso: datos.pedidos.filter((p) => !["entregada", "activa", "vencida", "cancelado"].includes(p.estado)).length,
    publicadas: datos.pedidos.filter((p) => p.invitacion_estado === "publicada" && p.estado !== "vencida").length,
    atencion: atencionDeAgencia(datos, ahoraMs),
  };
}

/* ---------- Filtros de «Mis invitaciones» ---------- */

export interface FiltroInvitaciones {
  q?: string;
  estado?: string;   // tono: espera|trabajo|revision|listo|cerrado
  plan?: string;
  evento?: string;
}

const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function filtrarInvitaciones(pedidos: FilaPedidoAgencia[], f: FiltroInvitaciones): FilaPedidoAgencia[] {
  const q = f.q ? sinTildes(f.q.trim()) : "";
  return pedidos.filter((p) => {
    if (q && !sinTildes(p.cliente_nombre).includes(q)) return false;
    if (f.estado && estadoParaAgencia(p.estado, p.invitacion_estado).tono !== f.estado) return false;
    if (f.plan && p.plan !== f.plan) return false;
    if (f.evento && p.tipo_evento !== f.evento) return false;
    return true;
  });
}

/* ---------- CSV (Excel en español) ---------- */

const celda = (v: string | number | null): string => {
  let t = v === null ? "" : String(v);
  // Una hoja de cálculo ejecuta lo que empieza por = + - @: se neutraliza.
  if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
  return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

/** Con BOM y «;» como separador para que Excel en español lo abra bien (tarjeta 6.7). */
export function csvDeGanancias(ventas: VentaAgencia[], nombrePlan: (p: Plan) => string): string {
  const filas = [
    ["Fecha", "Cliente", "Plan", "Precio de venta (RD$)", "Costo del cupo (RD$)", "Ganancia (RD$)"],
    ...ventas.map((v) => [
      v.fecha.slice(0, 10), v.cliente, nombrePlan(v.plan),
      v.precioVenta === null ? "" : v.precioVenta, v.costoCupo, v.ganancia === null ? "" : v.ganancia,
    ]),
  ];
  return "﻿" + filas.map((f) => f.map((c) => celda(c as string | number | null)).join(";")).join("\r\n") + "\r\n";
}
