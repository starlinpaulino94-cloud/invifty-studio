import test from "node:test";
import assert from "node:assert/strict";

import { gananciasPorCanal, cuadrar, economiaDeAgencia, type PedidoParaGanancia, type PagoParaGanancia, type GastoParaGanancia } from "@/lib/ganancias";
import { cobradoNeto } from "@/lib/pagos";
import type { Pago } from "@/lib/tipos";

/**
 * GANANCIAS POR CANAL
 * ====================
 * Cada caso lleva su cuenta hecha a mano en el comentario: si el número
 * cambia, tiene que cambiar la cuenta, no solo el test.
 */

const D = (s: string) => new Date(`${s}T00:00:00Z`);
const DIC = { desde: D("2026-12-01"), hasta: D("2027-01-01") };

const pedido = (o: Partial<PedidoParaGanancia> & { id: string }): PedidoParaGanancia => ({
  clienteId: `cli-${o.id}`, canal: "anuncio", creadoEn: "2026-11-20T10:00:00Z", primerContactoEn: null, ...o,
});
const pago = (pedidoId: string, monto: number, fecha: string, o: Partial<PagoParaGanancia> = {}): PagoParaGanancia => ({
  pedidoId, monto, tipo: "pago", anuladoEn: null, fecha: `${fecha}T12:00:00Z`, ...o,
});
const gasto = (canal: string, montoDop: number, desde = "2026-12-01", hasta = "2026-12-31", o: Partial<GastoParaGanancia> = {}): GastoParaGanancia => ({
  canal, desde, hasta, montoDop, anulado: false, ...o,
});
const fila = (r: ReturnType<typeof gananciasPorCanal>, canal: string) => r.filas.find((f) => f.canal === canal)!;

test("un canal con ventas y gasto: ingreso, costo, ganancia, ticket, CAC, ROAS, ROI", () => {
  // Anuncio: 3 pedidos pagados (2.500 + 3.000 + 1.500 = 7.000) y 2.000 de gasto.
  //   ganancia 5.000 · ticket 7.000/3 = 2.333,33 · CAC 2.000/3 = 666,67 · ROAS 7.000/2.000 = 3,5 · ROI 5.000/2.000 = 2,5
  const r = gananciasPorCanal({
    pedidos: [pedido({ id: "a" }), pedido({ id: "b" }), pedido({ id: "c" })],
    pagos: [pago("a", 2500, "2026-12-03"), pago("b", 3000, "2026-12-10"), pago("c", 1500, "2026-12-20")],
    gastos: [gasto("anuncio", 2000)],
    ...DIC,
  });
  const f = fila(r, "anuncio");
  assert.equal(f.ingreso, 7000);
  assert.equal(f.costo, 2000);
  assert.equal(f.ganancia, 5000);
  assert.equal(f.pedidosPagados, 3);
  assert.equal(f.clientesNuevos, 3);
  assert.equal(f.ticketPromedio, 2333.33);
  assert.equal(f.cac, 666.67);
  assert.equal(f.roas, 3.5);
  assert.equal(f.roi, 2.5);
});

test("un reembolso resta del mes en que ocurre", () => {
  // Cobró 3.000 en noviembre; en diciembre devolvió 1.000 → diciembre neto −1.000, noviembre +3.000.
  const entrada = {
    pedidos: [pedido({ id: "a" })],
    pagos: [pago("a", 3000, "2026-11-15"), pago("a", 1000, "2026-12-05", { tipo: "reembolso" })],
    gastos: [],
  };
  const dic = gananciasPorCanal({ ...entrada, ...DIC });
  assert.equal(fila(dic, "anuncio").ingreso, -1000);
  assert.equal(fila(dic, "anuncio").reembolsos, 1000);
  assert.equal(fila(dic, "anuncio").pedidosPagados, 0, "el neto del mes es negativo: no cuenta como pagado ese mes");
  const nov = gananciasPorCanal({ ...entrada, desde: D("2026-11-01"), hasta: D("2026-12-01") });
  assert.equal(fila(nov, "anuncio").ingreso, 3000);
});

test("un pago anulado no existe", () => {
  const r = gananciasPorCanal({
    pedidos: [pedido({ id: "a" })],
    pagos: [pago("a", 5000, "2026-12-02", { anuladoEn: "2026-12-03T00:00:00Z" }), pago("a", 1000, "2026-12-04")],
    gastos: [], ...DIC,
  });
  assert.equal(fila(r, "anuncio").ingreso, 1000);
});

test("varios pagos de un pedido: un solo pedido pagado y un solo cliente nuevo", () => {
  const r = gananciasPorCanal({
    pedidos: [pedido({ id: "a" })],
    pagos: [pago("a", 1000, "2026-12-02"), pago("a", 1500, "2026-12-09"), pago("a", 500, "2026-12-20", { tipo: "ajuste" })],
    gastos: [], ...DIC,
  });
  const f = fila(r, "anuncio");
  assert.equal(f.ingreso, 3000);
  assert.equal(f.pedidosPagados, 1);
  assert.equal(f.clientesNuevos, 1);
  assert.equal(f.ticketPromedio, 3000);
});

test("pago de un mes y pedido del anterior: el dinero cuenta cuando entra", () => {
  const r = gananciasPorCanal({
    pedidos: [pedido({ id: "a", creadoEn: "2026-10-01T00:00:00Z" })],
    pagos: [pago("a", 2000, "2026-12-15")],
    gastos: [], ...DIC,
  });
  assert.equal(fila(r, "anuncio").ingreso, 2000);
});

test("un pedido cancelado conserva lo que ya cobró (el dinero no se borra)", () => {
  // La cancelación no cambia los pagos: si se devolvió, hay un reembolso que lo resta.
  const r = gananciasPorCanal({
    pedidos: [pedido({ id: "a" })],
    pagos: [pago("a", 2000, "2026-12-02"), pago("a", 2000, "2026-12-08", { tipo: "reembolso" })],
    gastos: [], ...DIC,
  });
  assert.equal(fila(r, "anuncio").ingreso, 0);
});

test("canal sin gasto: CAC, ROAS y ROI son «—», no infinito ni NaN", () => {
  const r = gananciasPorCanal({
    pedidos: [pedido({ id: "a", canal: "web" })],
    pagos: [pago("a", 2000, "2026-12-02")],
    gastos: [], ...DIC,
  });
  const f = fila(r, "web");
  assert.equal(f.ingreso, 2000);
  assert.equal(f.costo, 0);
  assert.equal(f.ganancia, 2000);
  assert.equal(f.cac, null);
  assert.equal(f.roas, null);
  assert.equal(f.roi, null);
});

test("canal con gasto y sin ventas: ganancia negativa y sin ticket ni CAC", () => {
  const r = gananciasPorCanal({ pedidos: [], pagos: [], gastos: [gasto("anuncio", 1500)], ...DIC });
  const f = fila(r, "anuncio");
  assert.equal(f.ganancia, -1500);
  assert.equal(f.ticketPromedio, null);
  assert.equal(f.cac, null, "sin clientes nuevos no hay CAC");
  assert.equal(f.roas, 0);
  assert.equal(f.roi, -1);
});

test("canal sin nada: todo en cero y razones vacías", () => {
  const f = fila(gananciasPorCanal({ pedidos: [], pagos: [], gastos: [], ...DIC }), "referido");
  assert.deepEqual([f.ingreso, f.costo, f.ganancia, f.pedidosPagados], [0, 0, 0, 0]);
  assert.deepEqual([f.ticketPromedio, f.cac, f.roas, f.roi, f.cicloDias], [null, null, null, null, null]);
});

test("el gasto en dólares entra ya convertido y el anulado no cuenta", () => {
  const r = gananciasPorCanal({
    pedidos: [], pagos: [],
    gastos: [gasto("anuncio", 5850), gasto("anuncio", 9999, "2026-12-01", "2026-12-31", { anulado: true })],
    ...DIC,
  });
  assert.equal(fila(r, "anuncio").costo, 5850);
});

test("un gasto de varios meses se prorratea al periodo", () => {
  // 62 días (1 dic → 31 ene) por 6.200: diciembre tiene 31 → 3.100.
  const r = gananciasPorCanal({ pedidos: [], pagos: [], gastos: [gasto("anuncio", 6200, "2026-12-01", "2027-01-31")], ...DIC });
  assert.equal(fila(r, "anuncio").costo, 3100);
});

test("cliente nuevo = su PRIMER pago de la vida cayó en el periodo; la recompra no es nueva", () => {
  const r = gananciasPorCanal({
    pedidos: [
      pedido({ id: "p1", clienteId: "maria", canal: "referido" }),
      pedido({ id: "p2", clienteId: "maria", canal: "anuncio" }),
      pedido({ id: "p3", clienteId: "juan", canal: "anuncio" }),
    ],
    pagos: [pago("p1", 1000, "2026-09-10"), pago("p2", 2000, "2026-12-05"), pago("p3", 1500, "2026-12-06")],
    gastos: [gasto("anuncio", 3000)], ...DIC,
  });
  const anuncio = fila(r, "anuncio");
  assert.equal(anuncio.clientesNuevos, 1, "María ya había pagado en septiembre: solo Juan es nuevo");
  assert.equal(anuncio.cac, 3000);
  assert.equal(anuncio.recompradores, 1, "María pagó 2 pedidos");
  assert.equal(fila(r, "referido").clientesNuevos, 0);
});

test("ciclo de venta: mediana de días del primer contacto al primer pago", () => {
  // 4 días, 10 días, 30 días → mediana 10.
  const r = gananciasPorCanal({
    pedidos: [
      pedido({ id: "a", primerContactoEn: "2026-11-29T12:00:00Z" }),
      pedido({ id: "b", primerContactoEn: "2026-11-23T12:00:00Z" }),
      pedido({ id: "c", primerContactoEn: "2026-11-03T12:00:00Z" }),
    ],
    pagos: [pago("a", 100, "2026-12-03"), pago("b", 100, "2026-12-03"), pago("c", 100, "2026-12-03")],
    gastos: [], ...DIC,
  });
  assert.equal(fila(r, "anuncio").cicloDias, 10);
});

test("pagos de un pedido desconocido van a «sin clasificar» y se avisan", () => {
  const r = gananciasPorCanal({ pedidos: [], pagos: [pago("fantasma", 700, "2026-12-02")], gastos: [], ...DIC });
  assert.equal(fila(r, "sin_clasificar").ingreso, 700);
  assert.deepEqual(r.huerfanos, { pagos: 1, monto: 700 });
});

test("datos hostiles no lanzan", () => {
  assert.doesNotThrow(() =>
    gananciasPorCanal({
      pedidos: [pedido({ id: "a", canal: "inventado", creadoEn: "no-fecha" })],
      pagos: [pago("a", Number.NaN, "2026-12-02"), pago("a", 100, "fecha-rara")],
      gastos: [gasto("raro", Number.NaN, "x", "y")], ...DIC,
    })
  );
});

/* ---------- LA PRUEBA DE CUADRE ---------- */

test("CUADRE: la suma de ingresos por canal es EXACTAMENTE el cobrado neto del panel", () => {
  const pedidos = [
    pedido({ id: "1", canal: "agencia" }), pedido({ id: "2", canal: "anuncio" }), pedido({ id: "3", canal: "web" }),
    pedido({ id: "4", canal: "referido" }), pedido({ id: "5", canal: "directo" }), pedido({ id: "6", canal: "sin_clasificar" }),
    pedido({ id: "7", canal: null }),
  ];
  const pagos: PagoParaGanancia[] = [
    pago("1", 1500.5, "2026-12-02"), pago("2", 2500, "2026-12-03"), pago("2", 800, "2026-12-09", { tipo: "reembolso" }),
    pago("3", 3000, "2026-12-04"), pago("4", 700.25, "2026-12-05"), pago("5", 1200, "2026-12-06", { tipo: "ajuste" }),
    pago("6", 900, "2026-12-07"), pago("7", 450, "2026-12-08"),
    pago("3", 5000, "2026-12-10", { anuladoEn: "2026-12-11T00:00:00Z" }),     // anulado: no cuenta
    pago("2", 4000, "2026-11-20"),                                            // otro mes: no cuenta
  ];
  const r = gananciasPorCanal({ pedidos, pagos, gastos: [], ...DIC });

  // Lo que calcula el panel de siempre (/panel/metricas): cobradoNeto desde el inicio de mes.
  const comoPanel: Pick<Pago, "monto" | "tipo" | "anulado_en" | "fecha">[] = pagos.map((p) => ({
    monto: p.monto, tipo: p.tipo, anulado_en: p.anuladoEn, fecha: p.fecha,
  }));
  const panel = cobradoNeto(comoPanel, DIC.desde).cobrado;

  const suma = r.filas.reduce((s, f) => s + f.ingreso, 0);
  const c = cuadrar(suma, panel);
  assert.equal(c.cuadra, true, `no cuadra: canales ${c.porCanal} vs panel ${c.panel}`);
  assert.equal(c.diferencia, 0);
  assert.equal(r.total.ingreso, c.panel);
  // 1500.5 + 2500 − 800 + 3000 + 700.25 + 1200 + 900 + 450 = 9450.75
  assert.equal(c.panel, 9450.75);
});

test("cuadrar avisa cuando NO cuadra", () => {
  assert.equal(cuadrar(1000, 1000).cuadra, true);
  assert.equal(cuadrar(1000.004, 1000).cuadra, true, "un centavo de redondeo se tolera");
  const mal = cuadrar(1200, 1000);
  assert.equal(mal.cuadra, false);
  assert.equal(mal.diferencia, 200);
});

/* ---------- LA AGENCIA ---------- */

test("agencia: compra 10 cupos y vende 4 (la cuenta de la tarjeta 3.4)", () => {
  // 10 cupos Popular a 1.500 = 15.000 facturado. Gastó 4: devenga 4 × 1.500 = 6.000; quedan 6 por devengar (9.000).
  // Los vendió a 2.500, 2.500, 3.000 y 2.000 = 10.000 → ganancia de ella = 10.000 − 6.000 = 4.000 (margen 40 %).
  const e = economiaDeAgencia({
    paquetes: [{ cantidad: 10, precioUnitario: 1500 }],
    consumos: [
      { costoCupo: 1500, precioVenta: 2500 }, { costoCupo: 1500, precioVenta: 2500 },
      { costoCupo: 1500, precioVenta: 3000 }, { costoCupo: 1500, precioVenta: 2000 },
    ],
  });
  assert.equal(e.cuposComprados, 10);
  assert.equal(e.cuposUsados, 4);
  assert.equal(e.cuposDisponibles, 6);
  assert.equal(e.facturado, 15000);
  assert.equal(e.devengado, 6000);
  assert.equal(e.porDevengar, 9000);
  assert.equal(e.ventasDeclaradas, 10000);
  assert.equal(e.gananciaAgencia, 4000);
  assert.equal(e.margenAgenciaPct, 40);
  assert.equal(e.gananciaParaInvifty, 6000, "el descuento mayorista NO es costo");
});

test("agencia: paquetes de varios planes y precios, y una venta con pérdida se muestra tal cual", () => {
  // 5 a 750 + 5 a 2.400 = 3.750 + 12.000 = 15.750. Un cupo de 2.400 vendido en 2.000 → pérdida de 400.
  const e = economiaDeAgencia({
    paquetes: [{ cantidad: 5, precioUnitario: 750 }, { cantidad: 5, precioUnitario: 2400 }],
    consumos: [{ costoCupo: 2400, precioVenta: 2000 }],
  });
  assert.equal(e.facturado, 15750);
  assert.equal(e.gananciaAgencia, -400);
  assert.equal(e.margenAgenciaPct, -20);
});

test("agencia: sin precio de venta declarado no inventa ganancia; sin ventas no divide entre cero", () => {
  const e = economiaDeAgencia({ paquetes: [{ cantidad: 3, precioUnitario: 1500 }], consumos: [{ costoCupo: 1500, precioVenta: null }] });
  assert.equal(e.gananciaAgencia, 0);
  assert.equal(e.margenAgenciaPct, null);
  assert.equal(e.devengado, 1500);
  const vacia = economiaDeAgencia({ paquetes: [], consumos: [] });
  assert.deepEqual([vacia.cuposComprados, vacia.cuposDisponibles, vacia.facturado, vacia.margenAgenciaPct], [0, 0, 0, null]);
});

test("agencia con comisión: la comisión pagada es costo del canal", () => {
  const e = economiaDeAgencia({ paquetes: [], consumos: [{ costoCupo: 3000, precioVenta: null }], comisionesPagadas: 450 });
  assert.equal(e.costoParaInvifty, 450);
  assert.equal(e.gananciaParaInvifty, 2550);
});

test("agencia: cantidades raras se tratan con prudencia", () => {
  const e = economiaDeAgencia({ paquetes: [{ cantidad: -5, precioUnitario: 1500 }, { cantidad: 2.9, precioUnitario: -10 }], consumos: [] });
  assert.equal(e.cuposComprados, 2);
  assert.equal(e.facturado, 0);
});
