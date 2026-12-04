import test from "node:test";
import assert from "node:assert/strict";

import { resolverPeriodo, periodoAnterior, variacion, esPeriodo, describirPeriodo } from "@/lib/periodos";

// Jueves 10 de diciembre de 2026, 15:30 UTC.
const AHORA = Date.UTC(2026, 11, 10, 15, 30);
const iso = (d: Date) => d.toISOString().slice(0, 10);

test("hoy: el día UTC en curso", () => {
  const p = resolverPeriodo("hoy", AHORA);
  assert.deepEqual([iso(p.desde), iso(p.hasta)], ["2026-12-10", "2026-12-11"]);
});

test("7 días: hoy y los 6 anteriores", () => {
  const p = resolverPeriodo("7d", AHORA);
  assert.deepEqual([iso(p.desde), iso(p.hasta)], ["2026-12-04", "2026-12-11"]);
});

test("este mes: del 1 hasta hoy inclusive", () => {
  const p = resolverPeriodo("mes", AHORA);
  assert.deepEqual([iso(p.desde), iso(p.hasta)], ["2026-12-01", "2026-12-11"]);
});

test("mes anterior: el mes completo, también cruzando de año", () => {
  assert.deepEqual([iso(resolverPeriodo("mes_anterior", AHORA).desde), iso(resolverPeriodo("mes_anterior", AHORA).hasta)], ["2026-11-01", "2026-12-01"]);
  const enero = Date.UTC(2027, 0, 15);
  const p = resolverPeriodo("mes_anterior", enero);
  assert.deepEqual([iso(p.desde), iso(p.hasta)], ["2026-12-01", "2027-01-01"]);
});

test("trimestre: desde el 1 del primer mes del trimestre", () => {
  assert.equal(iso(resolverPeriodo("trimestre", AHORA).desde), "2026-10-01");
  assert.equal(iso(resolverPeriodo("trimestre", Date.UTC(2026, 1, 3)).desde), "2026-01-01");
  assert.equal(iso(resolverPeriodo("trimestre", Date.UTC(2026, 6, 31)).desde), "2026-07-01");
});

test("año: desde el 1 de enero", () => {
  assert.equal(iso(resolverPeriodo("anio", AHORA).desde), "2026-01-01");
});

test("rango libre: fechas inclusivas; lo inválido cae en este mes", () => {
  const p = resolverPeriodo("rango", AHORA, { desde: "2026-11-05", hasta: "2026-11-20" });
  assert.deepEqual([p.id, iso(p.desde), iso(p.hasta)], ["rango", "2026-11-05", "2026-11-21"]);
  for (const malo of [
    { desde: "2026-11-20", hasta: "2026-11-05" },
    { desde: "x", hasta: "y" },
    { desde: "2020-01-01", hasta: "2026-12-01" }, // más de dos años
    {}, undefined,
  ]) {
    assert.equal(resolverPeriodo("rango", AHORA, malo).id, "mes");
  }
});

test("un periodo desconocido cae en este mes y nunca lanza", () => {
  for (const raro of [undefined, null, "", "ayer", 5, {}, []]) {
    assert.equal(resolverPeriodo(raro, AHORA).id, "mes");
  }
  assert.equal(esPeriodo("7d"), true);
  assert.equal(esPeriodo("ayer"), false);
});

test("el periodo anterior tiene la misma duración y termina donde empieza el actual", () => {
  const mes = resolverPeriodo("mes", AHORA); // 10 días: 1 → 11 dic
  const prev = periodoAnterior(mes);
  assert.deepEqual([iso(prev.desde), iso(prev.hasta)], ["2026-11-21", "2026-12-01"]);
  assert.equal(prev.hasta.getTime(), mes.desde.getTime());
  const d7 = periodoAnterior(resolverPeriodo("7d", AHORA));
  assert.deepEqual([iso(d7.desde), iso(d7.hasta)], ["2026-11-27", "2026-12-04"]);
});

test("la variación es porcentual y vacía cuando no hay base", () => {
  assert.equal(variacion(150, 100), 50);
  assert.equal(variacion(50, 100), -50);
  assert.equal(variacion(100, 100), 0);
  assert.equal(variacion(100, 0), null);
  assert.equal(variacion(0, 0), null);
  assert.equal(variacion(100, -100), 200);
  assert.equal(variacion(Number.NaN, 5), null);
  assert.equal(variacion(1, 3), -66.7);
});

test("describir un periodo no lanza y menciona el año", () => {
  assert.match(describirPeriodo(resolverPeriodo("mes", AHORA)), /2026/);
  assert.match(describirPeriodo(resolverPeriodo("hoy", AHORA)), /2026/);
});
