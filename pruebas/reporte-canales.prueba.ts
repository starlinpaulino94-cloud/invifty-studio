import test from "node:test";
import assert from "node:assert/strict";

import {
  tendenciaMensual, porCampana, leadsPorFuente, contarPor, rankingDeAgencias, mayorFuga, canalesDestacados, ordenarFilas, esColumna,
  type PedidoConUtm, type GastoConCampana,
} from "@/lib/reporte-canales";
import { gananciasPorCanal, type PagoParaGanancia } from "@/lib/ganancias";
import type { FilaEmbudo } from "@/lib/embudo";

const D = (s: string) => new Date(`${s}T00:00:00Z`);
const DIC = { desde: D("2026-12-01"), hasta: D("2027-01-01") };
const AHORA = Date.UTC(2026, 11, 20, 12);

const pedido = (id: string, o: Partial<PedidoConUtm> = {}): PedidoConUtm => ({
  id, clienteId: `c-${id}`, canal: "anuncio", creadoEn: "2026-12-02T10:00:00Z", primerContactoEn: null, utm: null, estado: "nuevo", ...o,
});
const pago = (pedidoId: string, monto: number, fecha: string, o: Partial<PagoParaGanancia> = {}): PagoParaGanancia => ({
  pedidoId, monto, tipo: "pago", anuladoEn: null, fecha: `${fecha}T12:00:00Z`, ...o,
});
const gasto = (campana: string | null, montoDop: number, o: Partial<GastoConCampana> = {}): GastoConCampana => ({
  canal: "anuncio", campana, desde: "2026-12-01", hasta: "2026-12-31", montoDop, anulado: false, ...o,
});

/* ---------- tendencia ---------- */

test("la tendencia da 12 meses de más viejo a más nuevo, y cada mes cuadra con el cálculo directo", () => {
  const entrada = {
    pedidos: [pedido("a")],
    pagos: [pago("a", 1000, "2026-10-05"), pago("a", 2000, "2026-12-05")],
    gastos: [gasto("x", 3100)],
  };
  const t = tendenciaMensual(entrada, "anuncio", AHORA);
  assert.equal(t.length, 12);
  assert.equal(t[0]!.mes, "2026-01");
  assert.equal(t[11]!.mes, "2026-12");
  assert.equal(t.find((x) => x.mes === "2026-10")!.ingreso, 1000);
  assert.equal(t.find((x) => x.mes === "2026-11")!.ingreso, 0);
  const dic = t[11]!;
  const directo = gananciasPorCanal({ ...entrada, ...DIC }).filas.find((f) => f.canal === "anuncio")!;
  assert.deepEqual([dic.ingreso, dic.costo, dic.ganancia], [directo.ingreso, directo.costo, directo.ganancia]);
  assert.deepEqual([dic.ingreso, dic.costo, dic.ganancia], [2000, 3100, -1100]);
});

test("la tendencia cruza el cambio de año", () => {
  const t = tendenciaMensual({ pedidos: [], pagos: [], gastos: [] }, "web", Date.UTC(2027, 1, 10), 3);
  assert.deepEqual(t.map((x) => x.mes), ["2026-12", "2027-01", "2027-02"]);
});

/* ---------- campañas ---------- */

test("por campaña: gasto, pedidos, pagados, ingreso, CAC y ROAS (con la cuenta a mano)", () => {
  // bodas-dic: gasto 2.000; 3 pedidos, 2 pagaron (1.500 y 2.500 = 4.000) → CAC 1.000, ROAS 2.
  // xv: gasto 1.000; 1 pedido sin pagar → CAC «—», ROAS 0.
  const r = porCampana({
    pedidos: [
      pedido("1", { utm: { campaign: "Bodas Dic" } }), pedido("2", { utm: { campaign: "bodas-dic" } }),
      pedido("3", { utm: { campaign: "bodas_dic" } }), pedido("4", { utm: { campaign: "xv" } }),
      pedido("5", { canal: "web", utm: { campaign: "bodas-dic" } }),
    ],
    pagos: [pago("1", 1500, "2026-12-05"), pago("2", 2500, "2026-12-06"), pago("5", 9999, "2026-12-07")],
    gastos: [gasto("Bodas Dic", 2000), gasto("xv", 1000), gasto("vieja", 700, { anulado: true })],
    ...DIC,
  });
  const bodas = r.find((f) => f.campana === "bodas-dic")!;
  assert.deepEqual([bodas.gasto, bodas.pedidos, bodas.pagados, bodas.ingreso, bodas.cac, bodas.roas], [2000, 3, 2, 4000, 1000, 2]);
  const xv = r.find((f) => f.campana === "xv")!;
  assert.deepEqual([xv.gasto, xv.pedidos, xv.pagados, xv.ingreso, xv.cac, xv.roas], [1000, 1, 0, 0, null, 0]);
  assert.equal(r.find((f) => f.campana === "vieja"), undefined, "el gasto anulado no cuenta");
  assert.equal(r[0]!.campana, "bodas-dic", "ordenadas por gasto");
});

test("campaña sin gasto no tiene ROAS; pedido sin campaña va a «(sin campaña)»", () => {
  const r = porCampana({ pedidos: [pedido("1")], pagos: [pago("1", 500, "2026-12-03")], gastos: [], ...DIC });
  assert.equal(r.length, 1);
  assert.equal(r[0]!.campana, "(sin campaña)");
  assert.equal(r[0]!.roas, null);
  assert.equal(r[0]!.cac, null);
});

/* ---------- leads ---------- */

test("leads por fuente: cuenta, convierte y respeta el periodo", () => {
  const r = leadsPorFuente(
    [
      { fuente: "web", estado: "convertido", creadoEn: "2026-12-02T00:00:00Z" },
      { fuente: "Web", estado: "nuevo", creadoEn: "2026-12-03T00:00:00Z" },
      { fuente: "instagram", estado: "convertido", creadoEn: "2026-12-04T00:00:00Z" },
      { fuente: "web", estado: "nuevo", creadoEn: "2026-11-30T00:00:00Z" },
      { fuente: "", estado: "perdido", creadoEn: "2026-12-05T00:00:00Z" },
    ],
    DIC.desde, DIC.hasta
  );
  const web = r.find((f) => f.fuente === "web")!;
  assert.deepEqual([web.leads, web.convertidos, web.conversion], [3, 1, 33.3]);
  assert.equal(r.find((f) => f.fuente === "instagram")!.conversion, 100);
});

test("sin leads no hay conversión que inventar", () => {
  assert.deepEqual(leadsPorFuente([], DIC.desde, DIC.hasta), []);
});

/* ---------- más comprados ---------- */

test("contarPor ordena, corta y descarta vacíos", () => {
  const r = contarPor(["a", "b", "a", null, "c", "a", "b", ""].map((x) => ({ x })), (i) => i.x, 2);
  assert.deepEqual(r, [{ clave: "a", cuenta: 3 }, { clave: "b", cuenta: 2 }]);
});

/* ---------- agencias ---------- */

test("ranking de agencias: ingresos del periodo, abandono, última actividad e inactividad", () => {
  const r = rankingDeAgencias({
    agenciaIds: ["luna", "sol", "nueva"],
    pedidos: [
      { id: "1", agenciaId: "luna", estado: "entregada", creadoEn: "2026-12-10T00:00:00Z" },
      { id: "2", agenciaId: "luna", estado: "nuevo", creadoEn: "2026-12-01T00:00:00Z" },   // 19 días sin avanzar
      { id: "3", agenciaId: "luna", estado: "nuevo", creadoEn: "2026-12-19T00:00:00Z" },   // reciente: no es estancado
      { id: "4", agenciaId: "sol", estado: "formulario_completado", creadoEn: "2026-10-01T00:00:00Z" },
      { id: "5", agenciaId: null, estado: "nuevo", creadoEn: "2026-12-01T00:00:00Z" },
    ],
    pagos: [pago("1", 3000, "2026-12-11"), pago("1", 500, "2026-12-12", { tipo: "reembolso" }), pago("4", 900, "2026-10-02"), pago("1", 700, "2026-12-13", { anuladoEn: "2026-12-14T00:00:00Z" })],
    ...DIC, ahoraMs: AHORA,
  });
  const luna = r.find((f) => f.agenciaId === "luna")!;
  assert.deepEqual([luna.pedidos, luna.pedidosEnPeriodo, luna.conFormulario, luna.estancados, luna.abandonoPct, luna.ingreso], [3, 3, 1, 1, 33.3, 2500]);
  assert.equal(luna.diasSinPedidos, 1);
  assert.equal(luna.inactiva, false);
  const sol = r.find((f) => f.agenciaId === "sol")!;
  assert.equal(sol.inactiva, true, "último pedido hace más de 30 días");
  assert.equal(sol.ingreso, 0, "su pago fue en otro periodo");
  const nueva = r.find((f) => f.agenciaId === "nueva")!;
  assert.deepEqual([nueva.pedidos, nueva.abandonoPct, nueva.diasSinPedidos, nueva.inactiva], [0, null, null, true]);
  assert.equal(r[0]!.agenciaId, "luna", "ordenado por ingreso");
});

/* ---------- embudo ---------- */

const fila = (c: Partial<FilaEmbudo>): FilaEmbudo => ({
  canal: "anuncio", agenciaId: null, visitas: 0, plantillas: 0, elecciones: 0, pedidos: 0, pagados: 0, formularios: 0, entregados: 0, ...c,
});

test("la mayor fuga: el paso donde más gente se queda, con base y sin dividir entre cero", () => {
  // visitas 100 → plantillas 40 (−60 %) → elecciones 30 (−25 %); pedidos 10 → pagados 9 (−10 %).
  const f = mayorFuga(fila({ visitas: 100, plantillas: 40, elecciones: 30, pedidos: 10, pagados: 9, entregados: 8 }));
  assert.deepEqual(f, { de: "Visitas al espacio", a: "Vieron una plantilla", perdidos: 60, pct: 60 });
  assert.equal(mayorFuga(fila({})), null, "sin datos no hay fuga");
  assert.equal(mayorFuga(fila({ visitas: 10, plantillas: 10, elecciones: 10 })), null, "nadie se pierde");
  const venta = mayorFuga(fila({ pedidos: 10, pagados: 4, entregados: 4 }));
  assert.equal(venta?.de, "Pedidos");
  assert.equal(venta?.pct, 60);
});

/* ---------- destacados y orden ---------- */

test("canales destacados: sin clasificar no compite y sin ventas no hay destacado", () => {
  const filas = gananciasPorCanal({
    pedidos: [pedido("1", { canal: "web" }), pedido("2", { canal: "agencia" }), pedido("3", { canal: "sin_clasificar" })],
    pagos: [pago("1", 5000, "2026-12-02"), pago("2", 3000, "2026-12-03"), pago("3", 99999, "2026-12-04")],
    gastos: [{ canal: "web", desde: "2026-12-01", hasta: "2026-12-31", montoDop: 4500, anulado: false }],
    ...DIC,
  }).filas;
  const d = canalesDestacados(filas);
  assert.equal(d.masIngreso?.canal, "web");
  assert.equal(d.masGanancia?.canal, "agencia", "web gana 500; agencia 3.000");
  assert.equal(canalesDestacados(gananciasPorCanal({ pedidos: [], pagos: [], gastos: [], ...DIC }).filas).masIngreso, null);
});

test("ordenar la tabla: por columna y sentido, con los «—» siempre al final", () => {
  const filas = gananciasPorCanal({
    pedidos: [pedido("1", { canal: "web" }), pedido("2", { canal: "agencia" })],
    pagos: [pago("1", 100, "2026-12-02"), pago("2", 900, "2026-12-03")],
    gastos: [{ canal: "web", desde: "2026-12-01", hasta: "2026-12-31", montoDop: 50, anulado: false }],
    ...DIC,
  }).filas;
  const desc = ordenarFilas(filas, "ingreso", true).map((f) => f.canal);
  assert.deepEqual(desc.slice(0, 2), ["agencia", "web"]);
  const asc = ordenarFilas(filas, "ingreso", false).map((f) => f.canal);
  assert.equal(asc[asc.length - 1], "agencia");
  // ROAS: solo web tiene gasto → el resto («—») va al final en los dos sentidos.
  assert.equal(ordenarFilas(filas, "roas", true)[0]!.canal, "web");
  assert.equal(ordenarFilas(filas, "roas", false)[0]!.canal, "web");
  assert.equal(esColumna("ingreso"), true);
  assert.equal(esColumna("drop table"), false);
});
