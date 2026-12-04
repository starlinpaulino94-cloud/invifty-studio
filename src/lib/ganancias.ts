import { CANALES, esCanal, type Canal } from "./canales";
import { gastoEnPeriodo, redondear } from "./gastos";
import { pagoActivo } from "./pagos";

/**
 * GANANCIAS POR CANAL
 * ====================
 * Lo que deja cada canal, calculado con las definiciones aprobadas en la
 * tarjeta 0.3 (2026-12-04):
 *
 *   INGRESO   cobrado NETO (pagos y ajustes − reembolsos, sin anulados) de los
 *             pedidos del canal, en el mes en que el dinero entra o se devuelve:
 *             el mismo criterio de `cobradoNeto` y de /panel/metricas. Por eso
 *             la suma de todos los canales CUADRA con el panel (hay una prueba).
 *   COSTO     gasto del canal (anuncios y otros costos de `gastos_canal`),
 *             prorrateado a los días del periodo. El descuento mayorista de una
 *             agencia NO es costo: el mayorista ya es el ingreso.
 *   GANANCIA  ingreso − costo. Es «ganancia ANTES DE PRODUCCIÓN»: no resta el
 *             trabajo de diseño. Etiquétese así en toda pantalla.
 *
 * Todo puro (sin base, sin reloj propio). Una división entre cero devuelve null,
 * nunca Infinity ni NaN: «sin gasto» no tiene CAC, no tiene CAC infinito.
 */

export interface PedidoParaGanancia {
  id: string;
  clienteId: string;
  canal: string | null;
  creadoEn: string;
  primerContactoEn: string | null;
}

export interface PagoParaGanancia {
  pedidoId: string;
  monto: number;
  tipo: "pago" | "reembolso" | "ajuste";
  anuladoEn: string | null;
  fecha: string;
}

export interface GastoParaGanancia {
  canal: string;
  desde: string;
  hasta: string;
  montoDop: number;
  anulado: boolean;
}

export interface FilaGanancia {
  canal: Canal;
  /** Cobrado neto en el periodo (reembolsos ya restados). */
  ingreso: number;
  reembolsos: number;
  costo: number;
  /** Ganancia antes de producción: ingreso − costo. */
  ganancia: number;
  /** Pedidos con dinero neto cobrado en el periodo. */
  pedidosPagados: number;
  /** Clientes cuyo PRIMER pago de la vida cayó en el periodo. */
  clientesNuevos: number;
  ticketPromedio: number | null;
  cac: number | null;
  roas: number | null;
  roi: number | null;
  /** Mediana de días entre el primer contacto y el primer pago (de los pedidos que cobraron por primera vez en el periodo). */
  cicloDias: number | null;
  /** Clientes con pago en el periodo que tienen 2 o más pedidos pagados en su historia. */
  recompradores: number;
}

export interface ResultadoGanancias {
  filas: FilaGanancia[];
  total: FilaGanancia;
  /** Pagos cuyo pedido no se conoce (p. ej. fuera de las filas cargadas): van a «sin clasificar» y se avisan. */
  huerfanos: { pagos: number; monto: number };
}

const DIA_MS = 86_400_000;

const dividir = (a: number, b: number): number | null => (b > 0 ? redondear(a / b) : null);

function mediana(valores: number[]): number | null {
  if (valores.length === 0) return null;
  const v = [...valores].sort((a, b) => a - b);
  const medio = Math.floor(v.length / 2);
  return v.length % 2 ? v[medio]! : redondear((v[medio - 1]! + v[medio]!) / 2);
}

const canalDe = (c: string | null | undefined): Canal => (esCanal(c) ? c : "sin_clasificar");
const montoFirmado = (p: PagoParaGanancia) => (p.tipo === "reembolso" ? -1 : 1) * (Number(p.monto) || 0);

export function gananciasPorCanal(entrada: {
  pedidos: PedidoParaGanancia[];
  pagos: PagoParaGanancia[];
  gastos: GastoParaGanancia[];
  /** Periodo [desde, hasta). */
  desde: Date;
  hasta: Date;
}): ResultadoGanancias {
  const { desde, hasta } = entrada;
  const dentro = (iso: string) => {
    const t = new Date(iso).getTime();
    return t >= desde.getTime() && t < hasta.getTime();
  };
  const pedidoPorId = new Map(entrada.pedidos.map((p) => [p.id, p]));
  const activos = entrada.pagos.filter((p) => pagoActivo({ anulado_en: p.anuladoEn }));

  const base = (canal: Canal): FilaGanancia => ({
    canal, ingreso: 0, reembolsos: 0, costo: 0, ganancia: 0, pedidosPagados: 0, clientesNuevos: 0,
    ticketPromedio: null, cac: null, roas: null, roi: null, cicloDias: null, recompradores: 0,
  });
  const filas = new Map<Canal, FilaGanancia>(CANALES.map((c) => [c, base(c)]));
  const huerfanos = { pagos: 0, monto: 0 };

  // Ingreso neto del periodo, por canal del pedido; y neto del periodo por pedido.
  const netoPedidoEnPeriodo = new Map<string, number>();
  for (const p of activos) {
    if (!dentro(p.fecha)) continue;
    const pedido = pedidoPorId.get(p.pedidoId);
    if (!pedido) { huerfanos.pagos++; huerfanos.monto = redondear(huerfanos.monto + montoFirmado(p)); }
    const fila = filas.get(canalDe(pedido?.canal))!;
    const m = montoFirmado(p);
    fila.ingreso = redondear(fila.ingreso + m);
    if (p.tipo === "reembolso") fila.reembolsos = redondear(fila.reembolsos + (Number(p.monto) || 0));
    netoPedidoEnPeriodo.set(p.pedidoId, redondear((netoPedidoEnPeriodo.get(p.pedidoId) ?? 0) + m));
  }
  for (const [pedidoId, neto] of netoPedidoEnPeriodo) {
    if (neto > 0) filas.get(canalDe(pedidoPorId.get(pedidoId)?.canal))!.pedidosPagados++;
  }

  // Primer pago de la vida de cada cliente y de cada pedido (con pagos positivos activos).
  const primerPagoPedido = new Map<string, number>();
  for (const p of activos) {
    if (p.tipo === "reembolso") continue;
    const t = new Date(p.fecha).getTime();
    const previo = primerPagoPedido.get(p.pedidoId);
    if (previo === undefined || t < previo) primerPagoPedido.set(p.pedidoId, t);
  }
  const primerPagoCliente = new Map<string, { t: number; canal: Canal }>();
  const pedidosPagadosPorCliente = new Map<string, Set<string>>();
  for (const [pedidoId, t] of primerPagoPedido) {
    const pedido = pedidoPorId.get(pedidoId);
    if (!pedido) continue;
    const previo = primerPagoCliente.get(pedido.clienteId);
    if (!previo || t < previo.t) primerPagoCliente.set(pedido.clienteId, { t, canal: canalDe(pedido.canal) });
    const set = pedidosPagadosPorCliente.get(pedido.clienteId) ?? new Set<string>();
    set.add(pedidoId);
    pedidosPagadosPorCliente.set(pedido.clienteId, set);
  }

  // Clientes nuevos: su primer pago cayó en el periodo; se acreditan al canal de ESE pedido.
  for (const { t, canal } of primerPagoCliente.values()) {
    if (t >= desde.getTime() && t < hasta.getTime()) filas.get(canal)!.clientesNuevos++;
  }

  // Ciclo de venta: pedidos que cobraron por primera vez en el periodo.
  const ciclos = new Map<Canal, number[]>();
  for (const [pedidoId, t] of primerPagoPedido) {
    if (t < desde.getTime() || t >= hasta.getTime()) continue;
    const pedido = pedidoPorId.get(pedidoId);
    if (!pedido) continue;
    const inicio = new Date(pedido.primerContactoEn ?? pedido.creadoEn).getTime();
    if (!Number.isFinite(inicio)) continue;
    const dias = Math.max(0, Math.round((t - inicio) / DIA_MS));
    const lista = ciclos.get(canalDe(pedido.canal)) ?? [];
    lista.push(dias);
    ciclos.set(canalDe(pedido.canal), lista);
  }

  // Recompra: clientes con pago en el periodo que ya tienen 2+ pedidos pagados.
  const recompra = new Map<Canal, Set<string>>();
  for (const pedidoId of netoPedidoEnPeriodo.keys()) {
    const pedido = pedidoPorId.get(pedidoId);
    if (!pedido) continue;
    if ((pedidosPagadosPorCliente.get(pedido.clienteId)?.size ?? 0) >= 2) {
      const set = recompra.get(canalDe(pedido.canal)) ?? new Set<string>();
      set.add(pedido.clienteId);
      recompra.set(canalDe(pedido.canal), set);
    }
  }

  // Costo: gasto del canal, prorrateado a los días del periodo.
  for (const g of entrada.gastos) {
    if (g.anulado) continue;
    const fila = filas.get(canalDe(g.canal));
    if (!fila || fila.canal === "sin_clasificar") continue;
    fila.costo = redondear(fila.costo + gastoEnPeriodo(g, { desde, hasta }));
  }

  for (const fila of filas.values()) {
    fila.recompradores = recompra.get(fila.canal)?.size ?? 0;
    fila.cicloDias = mediana(ciclos.get(fila.canal) ?? []);
    cerrar(fila);
  }

  const total = base("sin_clasificar");
  for (const f of filas.values()) {
    total.ingreso = redondear(total.ingreso + f.ingreso);
    total.reembolsos = redondear(total.reembolsos + f.reembolsos);
    total.costo = redondear(total.costo + f.costo);
    total.pedidosPagados += f.pedidosPagados;
    total.clientesNuevos += f.clientesNuevos;
    total.recompradores += f.recompradores;
  }
  cerrar(total);

  return { filas: [...filas.values()], total, huerfanos };
}

/** Las razones derivadas. Una división entre cero es «—» (null), no un número inventado. */
function cerrar(f: FilaGanancia): void {
  f.ganancia = redondear(f.ingreso - f.costo);
  f.ticketPromedio = dividir(f.ingreso, f.pedidosPagados);
  // Sin gasto no hay costo de adquisición que medir: «—», no «0» (que parecería clientes gratis).
  f.cac = f.costo > 0 ? dividir(f.costo, f.clientesNuevos) : null;
  f.roas = dividir(f.ingreso, f.costo);
  f.roi = f.costo > 0 ? redondear(f.ganancia / f.costo) : null;
}

/* ---------------------------------------------------------------------- */
/* Cuadre con el panel de siempre                                         */
/* ---------------------------------------------------------------------- */

export interface Cuadre {
  porCanal: number;
  panel: number;
  diferencia: number;
  cuadra: boolean;
}

/** Σ ingresos por canal frente al cobrado neto del panel. Tolera solo el centavo de redondeo. */
export function cuadrar(porCanal: number, panel: number): Cuadre {
  const diferencia = redondear(porCanal - panel);
  return { porCanal: redondear(porCanal), panel: redondear(panel), diferencia, cuadra: Math.abs(diferencia) < 0.01 };
}

/* ---------------------------------------------------------------------- */
/* Economía de una agencia (modelo de cupos / comisión)                   */
/* ---------------------------------------------------------------------- */

export interface EntradaEconomiaAgencia {
  /** Paquetes comprados (no anulados). */
  paquetes: { cantidad: number; precioUnitario: number }[];
  /** Cupos ya gastados: lo que costó cada uno y a cuánto lo vendió ella (si lo declaró). */
  consumos: { costoCupo: number; precioVenta: number | null }[];
  /** Comisión pagada por ventas a precio de lista (modelo de comisión); 0 si no aplica. */
  comisionesPagadas?: number;
}

export interface EconomiaAgencia {
  cuposComprados: number;
  cuposUsados: number;
  cuposDisponibles: number;
  /** Lo facturado a la agencia por sus paquetes (caja). */
  facturado: number;
  /** Ingreso devengado de Invifty: el costo de los cupos ya consumidos. */
  devengado: number;
  /** Cobrado por adelantado que aún no se ha ganado (cupos sin usar). */
  porDevengar: number;
  /** Lo que ella declaró vender y lo que ganó (precio de venta − costo del cupo). */
  ventasDeclaradas: number;
  gananciaAgencia: number;
  /** Margen de la agencia sobre lo que vendió, en %. */
  margenAgenciaPct: number | null;
  /** Costo para el canal «agencia»: las comisiones. El descuento mayorista NO es costo. */
  costoParaInvifty: number;
  /** Ingreso devengado − comisiones. */
  gananciaParaInvifty: number;
}

export function economiaDeAgencia(e: EntradaEconomiaAgencia): EconomiaAgencia {
  const comprados = e.paquetes.reduce((s, p) => s + Math.max(0, Math.floor(p.cantidad)), 0);
  const facturado = redondear(e.paquetes.reduce((s, p) => s + Math.max(0, Math.floor(p.cantidad)) * Math.max(0, p.precioUnitario), 0));
  const usados = e.consumos.length;
  const devengado = redondear(e.consumos.reduce((s, c) => s + Math.max(0, c.costoCupo), 0));
  const conPrecio = e.consumos.filter((c) => c.precioVenta !== null && Number.isFinite(c.precioVenta));
  const ventas = redondear(conPrecio.reduce((s, c) => s + (c.precioVenta as number), 0));
  // Una venta por debajo del costo es PÉRDIDA y se muestra tal cual; no se esconde ni da error.
  const ganancia = redondear(conPrecio.reduce((s, c) => s + ((c.precioVenta as number) - c.costoCupo), 0));
  const costo = redondear(Math.max(0, e.comisionesPagadas ?? 0));
  return {
    cuposComprados: comprados,
    cuposUsados: usados,
    cuposDisponibles: comprados - usados,
    facturado,
    devengado,
    porDevengar: redondear(facturado - devengado),
    ventasDeclaradas: ventas,
    gananciaAgencia: ganancia,
    margenAgenciaPct: ventas > 0 ? redondear((ganancia / ventas) * 100) : null,
    costoParaInvifty: costo,
    gananciaParaInvifty: redondear(devengado - costo),
  };
}
