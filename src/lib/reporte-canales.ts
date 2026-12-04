import { slugDeCampana, NOMBRE_CANAL, type Canal } from "./canales";
import { gananciasPorCanal, type FilaGanancia, type GastoParaGanancia, type PagoParaGanancia, type PedidoParaGanancia } from "./ganancias";
import { gastoEnPeriodo, redondear } from "./gastos";
import { ETAPAS, type Etapa, type FilaEmbudo } from "./embudo";
import { pagoActivo } from "./pagos";

/**
 * FUNCIONES DE LOS REPORTES DE CANALES
 * =====================================
 * Todo lo que las pantallas de reportes calculan, en funciones puras con
 * pruebas: ninguna pantalla hace cuentas sueltas ni consultas con lógica
 * propia (tarjeta 4.1). Las pantallas solo leen, llaman a estas y dibujan.
 */

/* ---------- tendencia mensual ---------- */

export interface PuntoDeTendencia {
  mes: string; // AAAA-MM
  ingreso: number;
  costo: number;
  ganancia: number;
}

/** Los últimos `meses` meses (el actual incluido) de un canal, del más viejo al más nuevo. */
export function tendenciaMensual(
  entrada: { pedidos: PedidoParaGanancia[]; pagos: PagoParaGanancia[]; gastos: GastoParaGanancia[] },
  canal: Canal,
  ahoraMs: number,
  meses = 12
): PuntoDeTendencia[] {
  const ahora = new Date(ahoraMs);
  const puntos: PuntoDeTendencia[] = [];
  for (let i = meses - 1; i >= 0; i--) {
    const desde = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth() - i, 1));
    const hasta = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth() - i + 1, 1));
    const f = gananciasPorCanal({ ...entrada, desde, hasta }).filas.find((x) => x.canal === canal)!;
    puntos.push({ mes: desde.toISOString().slice(0, 7), ingreso: f.ingreso, costo: f.costo, ganancia: f.ganancia });
  }
  return puntos;
}

/* ---------- campañas de anuncios ---------- */

export interface PedidoConUtm extends PedidoParaGanancia {
  utm: Record<string, string> | null;
  estado: string;
}

export interface GastoConCampana extends GastoParaGanancia {
  campana: string | null;
}

export interface FilaCampana {
  campana: string;
  gasto: number;
  pedidos: number;
  pagados: number;
  ingreso: number;
  cac: number | null;
  roas: number | null;
}

/**
 * Una fila por campaña: lo gastado en el periodo contra los pedidos que
 * llegaron con esa campaña (creados en el periodo) y lo cobrado de ellos.
 * Campaña = el `utm_campaign` del pedido, escrito igual que en el gasto.
 */
export function porCampana(entrada: {
  pedidos: PedidoConUtm[];
  pagos: PagoParaGanancia[];
  gastos: GastoConCampana[];
  desde: Date;
  hasta: Date;
}): FilaCampana[] {
  const filas = new Map<string, FilaCampana>();
  const fila = (c: string): FilaCampana => {
    let f = filas.get(c);
    if (!f) { f = { campana: c, gasto: 0, pedidos: 0, pagados: 0, ingreso: 0, cac: null, roas: null }; filas.set(c, f); }
    return f;
  };

  for (const g of entrada.gastos) {
    if (g.anulado || g.canal !== "anuncio") continue;
    const c = slugDeCampana(g.campana ?? "") || "(sin campaña)";
    const f = fila(c);
    f.gasto = redondear(f.gasto + gastoEnPeriodo(g, entrada));
  }

  const campanaDe = new Map<string, string>();
  for (const p of entrada.pedidos) {
    if (p.canal !== "anuncio") continue;
    const c = slugDeCampana(p.utm?.campaign ?? "") || "(sin campaña)";
    campanaDe.set(p.id, c);
    const t = new Date(p.creadoEn).getTime();
    if (t >= entrada.desde.getTime() && t < entrada.hasta.getTime()) fila(c).pedidos++;
  }

  const netoPorPedido = new Map<string, number>();
  for (const pg of entrada.pagos) {
    if (!pagoActivo({ anulado_en: pg.anuladoEn })) continue;
    const t = new Date(pg.fecha).getTime();
    if (t < entrada.desde.getTime() || t >= entrada.hasta.getTime()) continue;
    const c = campanaDe.get(pg.pedidoId);
    if (!c) continue;
    const m = (pg.tipo === "reembolso" ? -1 : 1) * (Number(pg.monto) || 0);
    fila(c).ingreso = redondear(fila(c).ingreso + m);
    netoPorPedido.set(pg.pedidoId, (netoPorPedido.get(pg.pedidoId) ?? 0) + m);
  }
  for (const [pedidoId, neto] of netoPorPedido) {
    const c = campanaDe.get(pedidoId);
    if (c && neto > 0) fila(c).pagados++;
  }

  for (const f of filas.values()) {
    f.cac = f.gasto > 0 && f.pagados > 0 ? redondear(f.gasto / f.pagados) : null;
    f.roas = f.gasto > 0 ? redondear(f.ingreso / f.gasto) : null;
  }
  return [...filas.values()].sort((a, b) => b.gasto - a.gasto || b.ingreso - a.ingreso);
}

/* ---------- web: leads por fuente ---------- */

export interface LeadParaReporte {
  fuente: string;
  estado: string;
  creadoEn: string;
}

export interface FilaFuente {
  fuente: string;
  leads: number;
  convertidos: number;
  /** % de leads que llegaron a cliente; null si no hay leads. */
  conversion: number | null;
}

export function leadsPorFuente(leads: LeadParaReporte[], desde: Date, hasta: Date): FilaFuente[] {
  const mapa = new Map<string, FilaFuente>();
  for (const l of leads) {
    const t = new Date(l.creadoEn).getTime();
    if (!(t >= desde.getTime() && t < hasta.getTime())) continue;
    const fuente = (l.fuente || "web").trim().toLowerCase().slice(0, 60) || "web";
    const f = mapa.get(fuente) ?? { fuente, leads: 0, convertidos: 0, conversion: null };
    f.leads++;
    if (l.estado === "convertido") f.convertidos++;
    mapa.set(fuente, f);
  }
  for (const f of mapa.values()) f.conversion = f.leads > 0 ? Math.round((f.convertidos / f.leads) * 1000) / 10 : null;
  return [...mapa.values()].sort((a, b) => b.leads - a.leads);
}

/* ---------- qué se compra más ---------- */

export function contarPor<T>(items: T[], clave: (t: T) => string | null | undefined, tope = 5): { clave: string; cuenta: number }[] {
  const m = new Map<string, number>();
  for (const i of items) {
    const k = clave(i);
    if (!k) continue;
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].map(([clave, cuenta]) => ({ clave, cuenta })).sort((a, b) => b.cuenta - a.cuenta || a.clave.localeCompare(b.clave)).slice(0, tope);
}

/* ---------- agencias ---------- */

export interface PedidoDeAgenciaReporte {
  id: string;
  agenciaId: string | null;
  estado: string;
  creadoEn: string;
}

export interface FilaAgencia {
  agenciaId: string;
  pedidos: number;
  pedidosEnPeriodo: number;
  /** Pedidos con formulario completado o más avanzados. */
  conFormulario: number;
  /** Pedidos que llevan más de 7 días sin avanzar de «nuevo»/«formulario enviado». */
  estancados: number;
  /** % de sus pedidos que se estancó; null si no tiene pedidos. */
  abandonoPct: number | null;
  ingreso: number;
  ultimoPedido: string | null;
  /** Días desde su último pedido; null si nunca tuvo uno. */
  diasSinPedidos: number | null;
  inactiva: boolean;
}

const DIA = 86_400_000;
const AVANZADOS = new Set(["formulario_completado", "en_diseno", "revision_cliente", "entregada", "activa", "vencida"]);
const SIN_AVANZAR = new Set(["nuevo", "formulario_enviado"]);
export const DIAS_INACTIVIDAD = 30;

export function rankingDeAgencias(entrada: {
  agenciaIds: string[];
  pedidos: PedidoDeAgenciaReporte[];
  pagos: PagoParaGanancia[];
  desde: Date;
  hasta: Date;
  ahoraMs: number;
}): FilaAgencia[] {
  const porAgencia = new Map<string, PedidoDeAgenciaReporte[]>();
  const agenciaDePedido = new Map<string, string>();
  for (const p of entrada.pedidos) {
    if (!p.agenciaId) continue;
    porAgencia.set(p.agenciaId, [...(porAgencia.get(p.agenciaId) ?? []), p]);
    agenciaDePedido.set(p.id, p.agenciaId);
  }
  const ingreso = new Map<string, number>();
  for (const pg of entrada.pagos) {
    if (!pagoActivo({ anulado_en: pg.anuladoEn })) continue;
    const t = new Date(pg.fecha).getTime();
    if (t < entrada.desde.getTime() || t >= entrada.hasta.getTime()) continue;
    const a = agenciaDePedido.get(pg.pedidoId);
    if (!a) continue;
    ingreso.set(a, redondear((ingreso.get(a) ?? 0) + (pg.tipo === "reembolso" ? -1 : 1) * (Number(pg.monto) || 0)));
  }

  return entrada.agenciaIds.map((id) => {
    const lista = porAgencia.get(id) ?? [];
    const ultimo = lista.reduce<string | null>((m, p) => (m === null || p.creadoEn > m ? p.creadoEn : m), null);
    const dias = ultimo ? Math.max(0, Math.floor((entrada.ahoraMs - new Date(ultimo).getTime()) / DIA)) : null;
    const estancados = lista.filter((p) => SIN_AVANZAR.has(p.estado) && entrada.ahoraMs - new Date(p.creadoEn).getTime() > 7 * DIA).length;
    return {
      agenciaId: id,
      pedidos: lista.length,
      pedidosEnPeriodo: lista.filter((p) => { const t = new Date(p.creadoEn).getTime(); return t >= entrada.desde.getTime() && t < entrada.hasta.getTime(); }).length,
      conFormulario: lista.filter((p) => AVANZADOS.has(p.estado)).length,
      estancados,
      abandonoPct: lista.length > 0 ? Math.round((estancados / lista.length) * 1000) / 10 : null,
      ingreso: ingreso.get(id) ?? 0,
      ultimoPedido: ultimo,
      diasSinPedidos: dias,
      // Sin pedidos nunca: se marca también, para que alguien se pregunte por qué.
      inactiva: dias === null || dias > DIAS_INACTIVIDAD,
    };
  }).sort((a, b) => b.ingreso - a.ingreso || b.pedidos - a.pedidos);
}

/* ---------- embudo: dónde se pierde más gente ---------- */

const TRAMOS: Etapa[][] = [
  ["visitas", "plantillas", "elecciones"],
  ["pedidos", "pagados", "entregados"],
];
const NOMBRE_ETAPA = Object.fromEntries(ETAPAS.map((e) => [e.id, e.nombre])) as Record<Etapa, string>;

export interface Fuga {
  de: string;
  a: string;
  perdidos: number;
  pct: number;
}

/** El paso del embudo donde más gente se queda, dentro de cada tramo (solo pasos con base). */
export function mayorFuga(f: FilaEmbudo): Fuga | null {
  let mejor: Fuga | null = null;
  for (const tramo of TRAMOS) {
    for (let i = 0; i < tramo.length - 1; i++) {
      const antes = f[tramo[i]!];
      const despues = f[tramo[i + 1]!];
      if (antes <= 0) continue;
      const perdidos = Math.max(0, antes - despues);
      const pct = Math.round((perdidos / antes) * 1000) / 10;
      if (perdidos > 0 && (mejor === null || pct > mejor.pct || (pct === mejor.pct && perdidos > mejor.perdidos))) {
        mejor = { de: NOMBRE_ETAPA[tramo[i]!], a: NOMBRE_ETAPA[tramo[i + 1]!], perdidos, pct };
      }
    }
  }
  return mejor;
}

/* ---------- el canal que destaca (Tablero) ---------- */

export interface Destacados {
  masIngreso: { canal: Canal; valor: number } | null;
  masGanancia: { canal: Canal; valor: number } | null;
  masClientes: { canal: Canal; valor: number } | null;
}

/** El mejor canal por ingreso, por ganancia y por clientes nuevos. «Sin clasificar» no compite: no es un canal. */
export function canalesDestacados(filas: FilaGanancia[]): Destacados {
  const candidatas = filas.filter((f) => f.canal !== "sin_clasificar");
  const mejor = (valor: (f: FilaGanancia) => number) => {
    const m = candidatas.reduce<FilaGanancia | null>((acc, f) => (acc === null || valor(f) > valor(acc) ? f : acc), null);
    return m && valor(m) > 0 ? { canal: m.canal, valor: valor(m) } : null;
  };
  return { masIngreso: mejor((f) => f.ingreso), masGanancia: mejor((f) => f.ganancia), masClientes: mejor((f) => f.clientesNuevos) };
}

/* ---------- ordenar la tabla ---------- */

export const COLUMNAS_ORDENABLES = ["canal", "ingreso", "costo", "ganancia", "clientesNuevos", "pedidosPagados", "ticketPromedio", "cac", "roas"] as const;
export type ColumnaOrden = (typeof COLUMNAS_ORDENABLES)[number];

export function esColumna(v: unknown): v is ColumnaOrden {
  return typeof v === "string" && (COLUMNAS_ORDENABLES as readonly string[]).includes(v);
}

/** Ordena filas por columna; los «—» (null) van siempre al final, sea cual sea el sentido. */
export function ordenarFilas(filas: FilaGanancia[], columna: ColumnaOrden, descendente: boolean): FilaGanancia[] {
  const valor = (f: FilaGanancia): number | string | null =>
    columna === "canal" ? NOMBRE_CANAL[f.canal] : (f[columna] as number | null);
  return [...filas].sort((a, b) => {
    const x = valor(a);
    const y = valor(b);
    if (x === null && y === null) return 0;
    if (x === null) return 1;
    if (y === null) return -1;
    const c = typeof x === "string" ? x.localeCompare(y as string, "es") : (x as number) - (y as number);
    return descendente ? -c : c;
  });
}
