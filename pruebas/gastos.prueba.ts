import test from "node:test";
import assert from "node:assert/strict";

import { validarGasto, gastoEnPeriodo, fechaIso } from "@/lib/gastos";
import {
  parsearCsv, numeroDeTexto, fechaDeTexto, detectarFormatoFechas, adivinarMapeo, filasDeImportacion, huellaDeImportacion,
  type OpcionesImportacion,
} from "@/lib/gastos-csv";

const UUID_OK = "3f8e1c0a-1b2c-4d5e-8f90-123456789abc";
const base = { canal: "anuncio", desde: "2026-12-01", hasta: "2026-12-31", monto: 15000, moneda: "DOP" };

/* ---------- validar un gasto ---------- */

test("un gasto válido en pesos queda tal cual, con campaña normalizada", () => {
  const r = validarGasto({ ...base, plataforma: "Instagram", campana: "Bodas Dic", nota: "  Pauta de  diciembre " });
  assert.ok(r.ok);
  assert.deepEqual(r.gasto, {
    canal: "anuncio", agenciaId: null, plataforma: "instagram", campana: "bodas-dic", desde: "2026-12-01", hasta: "2026-12-31",
    monto: 15000, moneda: "DOP", tasaCambio: null, montoDop: 15000, nota: "Pauta de diciembre",
  });
});

test("un gasto en dólares guarda la tasa y se convierte UNA vez", () => {
  const r = validarGasto({ ...base, monto: 100, moneda: "USD", tasaCambio: 58.5 });
  assert.ok(r.ok);
  assert.equal(r.gasto.montoDop, 5850);
  assert.equal(r.gasto.tasaCambio, 58.5);
  assert.equal((validarGasto({ ...base, monto: 33.33, moneda: "USD", tasaCambio: 58.77 }) as { gasto: { montoDop: number } }).gasto.montoDop, 1958.8);
});

test("dólares sin tasa se rechazan; en pesos la tasa se ignora", () => {
  assert.equal(validarGasto({ ...base, moneda: "USD" }).ok, false);
  assert.equal(validarGasto({ ...base, moneda: "USD", tasaCambio: 0 }).ok, false);
  assert.equal(validarGasto({ ...base, moneda: "USD", tasaCambio: -5 }).ok, false);
  const pesos = validarGasto({ ...base, tasaCambio: 99 });
  assert.ok(pesos.ok);
  assert.equal(pesos.gasto.tasaCambio, null);
});

test("montos negativos, cero, absurdos o no numéricos se rechazan", () => {
  for (const monto of [-1, 0, "abc", null, undefined, Number.NaN, Infinity, 1e12]) {
    assert.equal(validarGasto({ ...base, monto }).ok, false, String(monto));
  }
});

test("periodo invertido, inexistente o de más de un año se rechaza", () => {
  assert.equal(validarGasto({ ...base, desde: "2026-12-31", hasta: "2026-12-01" }).ok, false);
  assert.equal(validarGasto({ ...base, desde: "2026-02-30" }).ok, false);
  assert.equal(validarGasto({ ...base, desde: "01/12/2026" }).ok, false);
  assert.equal(validarGasto({ ...base, desde: "2025-01-01", hasta: "2026-12-31" }).ok, false);
  assert.equal(validarGasto({ ...base, desde: "2026-12-05", hasta: "2026-12-05" }).ok, true, "un solo día es válido");
});

test("canal inválido o sin clasificar se rechaza; agencia pide su id", () => {
  assert.equal(validarGasto({ ...base, canal: "sin_clasificar" }).ok, false);
  assert.equal(validarGasto({ ...base, canal: "tiktok" }).ok, false);
  assert.equal(validarGasto({ ...base, canal: "agencia" }).ok, false);
  assert.equal(validarGasto({ ...base, canal: "agencia", agenciaId: "x" }).ok, false);
  const ok = validarGasto({ ...base, canal: "agencia", agenciaId: UUID_OK });
  assert.ok(ok.ok);
  assert.equal(ok.gasto.agenciaId, UUID_OK);
  // La agencia solo viaja con el canal agencia.
  const otro = validarGasto({ ...base, agenciaId: UUID_OK });
  assert.ok(otro.ok);
  assert.equal(otro.gasto.agenciaId, null);
});

test("basura no lanza", () => {
  for (const b of [null, undefined, 5, "x", [], {}]) assert.doesNotThrow(() => validarGasto(b));
});

test("fechaIso solo acepta fechas reales", () => {
  assert.ok(fechaIso("2026-02-28") !== null);
  assert.equal(fechaIso("2026-02-29"), null);
  assert.equal(fechaIso("2028-02-29") !== null, true, "2028 es bisiesto");
  assert.equal(fechaIso("2026-13-01"), null);
  assert.equal(fechaIso(20261201), null);
});

/* ---------- prorrateo ---------- */

const D = (s: string) => new Date(`${s}T00:00:00Z`);

test("un gasto dentro del periodo cuenta entero; fuera, nada", () => {
  const g = { desde: "2026-12-01", hasta: "2026-12-31", montoDop: 31000 };
  assert.equal(gastoEnPeriodo(g, { desde: D("2026-12-01"), hasta: D("2027-01-01") }), 31000);
  assert.equal(gastoEnPeriodo(g, { desde: D("2026-11-01"), hasta: D("2026-12-01") }), 0);
  assert.equal(gastoEnPeriodo(g, { desde: D("2027-01-01"), hasta: D("2027-02-01") }), 0);
});

test("un gasto que cruza meses se reparte por días", () => {
  // 10 días (25 dic → 3 ene) por 10.000: 7 días en diciembre, 3 en enero.
  const g = { desde: "2026-12-25", hasta: "2027-01-03", montoDop: 10000 };
  assert.equal(gastoEnPeriodo(g, { desde: D("2026-12-01"), hasta: D("2027-01-01") }), 7000);
  assert.equal(gastoEnPeriodo(g, { desde: D("2027-01-01"), hasta: D("2027-02-01") }), 3000);
  assert.equal(
    gastoEnPeriodo(g, { desde: D("2026-12-01"), hasta: D("2027-01-01") }) + gastoEnPeriodo(g, { desde: D("2027-01-01"), hasta: D("2027-02-01") }),
    10000,
    "lo repartido suma lo gastado"
  );
});

test("un periodo corto dentro de un gasto largo toma su parte", () => {
  const g = { desde: "2026-12-01", hasta: "2026-12-30", montoDop: 3000 }; // 30 días, 100 al día
  assert.equal(gastoEnPeriodo(g, { desde: D("2026-12-10"), hasta: D("2026-12-17") }), 700);
});

test("fechas malas en un gasto no lanzan: cuentan cero", () => {
  assert.equal(gastoEnPeriodo({ desde: "x", hasta: "y", montoDop: 5 }, { desde: D("2026-12-01"), hasta: D("2027-01-01") }), 0);
  assert.equal(gastoEnPeriodo({ desde: "2026-12-10", hasta: "2026-12-01", montoDop: 5 }, { desde: D("2026-12-01"), hasta: D("2027-01-01") }), 0);
});

/* ---------- CSV ---------- */

test("el CSV se lee con comillas, comas dentro de comillas, BOM, CRLF y separador «;»", () => {
  assert.deepEqual(parsearCsv('﻿a,b,c\r\n1,"x, y",3\r\n'), [["a", "b", "c"], ["1", "x, y", "3"]]);
  assert.deepEqual(parsearCsv('a;b\n"di ""hola""";2'), [["a", "b"], ['di "hola"', "2"]]);
  assert.deepEqual(parsearCsv("a\tb\n1\t2"), [["a", "b"], ["1", "2"]]);
  assert.deepEqual(parsearCsv(""), []);
  assert.deepEqual(parsearCsv("a,b\n\n\n1,2\n,\n"), [["a", "b"], ["1", "2"]]);
  assert.deepEqual(parsearCsv('a,b\n"salto\nde línea",2'), [["a", "b"], ["salto\nde línea", "2"]]);
});

test("el CSV nunca lanza con basura", () => {
  for (const x of [null, undefined, 5, {}, '"sin cerrar', "\0\0\0"]) assert.doesNotThrow(() => parsearCsv(x as never));
});

test("números: formatos de dominicanos, de Meta y de Google", () => {
  const casos: [string, number | null][] = [
    ["1234.56", 1234.56], ["1,234.56", 1234.56], ["1.234,56", 1234.56], ["1234,56", 1234.56],
    ["1,234", 1234], ["12,5", 12.5], ["RD$ 1,500.00", 1500], ["$1.500.000", 1500000], ["-45", -45], ["0", 0],
    ["", null], ["abc", null], ["--", null],
  ];
  for (const [entrada, esperado] of casos) assert.equal(numeroDeTexto(entrada), esperado, entrada);
});

test("fechas: ISO, con barras y día/mes (lo normal en RD) o mes/día cuando el archivo lo delata", () => {
  assert.equal(fechaDeTexto("2026-12-01"), "2026-12-01");
  assert.equal(fechaDeTexto("2026/12/1"), "2026-12-01");
  assert.equal(fechaDeTexto("2026-12-01T10:00:00Z"), "2026-12-01");
  assert.equal(fechaDeTexto("01/12/2026"), "2026-12-01");
  assert.equal(fechaDeTexto("03/04/2026", "DMY"), "2026-04-03");
  assert.equal(fechaDeTexto("03/04/2026", "MDY"), "2026-03-04");
  assert.equal(fechaDeTexto("31/02/2026"), null);
  assert.equal(fechaDeTexto("ayer"), null);
  assert.equal(detectarFormatoFechas(["03/04/2026", "25/04/2026"]), "DMY");
  assert.equal(detectarFormatoFechas(["03/04/2026", "04/25/2026"]), "MDY");
  assert.equal(detectarFormatoFechas(["03/04/2026"]), "DMY", "ambiguo = día/mes");
});

test("las columnas de Meta, Google y las de un archivo en español se adivinan", () => {
  assert.deepEqual(adivinarMapeo(["Campaign name", "Reporting starts", "Reporting ends", "Amount spent (USD)"]), { campana: 0, desde: 1, hasta: 2, monto: 3 });
  assert.deepEqual(adivinarMapeo(["Día", "Campaña", "Costo"]), { campana: 1, desde: 0, hasta: -1, monto: 2 });
  assert.deepEqual(adivinarMapeo(["Day", "Campaign", "Cost"]), { campana: 1, desde: 0, hasta: -1, monto: 2 });
  assert.equal(adivinarMapeo(["x", "y"]).monto, -1);
});

/* ---------- importar ---------- */

const opc: OpcionesImportacion = { canal: "anuncio", plataforma: "instagram", moneda: "DOP", tasaCambio: null, agenciaId: null };
const MAPEO = { campana: 0, desde: 1, hasta: -1, monto: 2 };

test("importación feliz: filas del mismo día y campaña se suman, las de cero se omiten", () => {
  const tabla = parsearCsv("Campaña,Día,Gasto\nBodas Dic,2026-12-01,100\nBodas Dic,2026-12-01,50.5\nBodas Dic,2026-12-02,70\nXV,2026-12-01,0\n");
  const r = filasDeImportacion(tabla, MAPEO, opc);
  assert.ok(r.ok);
  assert.equal(r.filas.length, 2);
  assert.equal(r.filas[0]!.monto, 150.5);
  assert.equal(r.filas[0]!.campana, "bodas-dic");
  assert.equal(r.omitidasSinGasto, 1);
  assert.equal(r.totalDop, 220.5);
});

test("una sola fila rota rechaza TODO el archivo, con su número de fila", () => {
  const tabla = parsearCsv("Campaña,Día,Gasto\nA,2026-12-01,100\nB,no-es-fecha,50\nC,2026-12-03,mucho\nD,2026-12-04,-5\n");
  const r = filasDeImportacion(tabla, MAPEO, opc);
  assert.equal(r.ok, false);
  assert.ok(!r.ok);
  assert.equal(r.totalErrores, 3);
  assert.match(r.errores[0]!, /Fila 3/);
  assert.match(r.errores.join("\n"), /Fila 4.*número/);
  assert.match(r.errores.join("\n"), /Fila 5.*negativo/);
});

test("archivos vacíos o mal mapeados se rechazan con un mensaje claro", () => {
  assert.equal(filasDeImportacion([], MAPEO, opc).ok, false);
  assert.equal(filasDeImportacion([["Campaña", "Día", "Gasto"]], MAPEO, opc).ok, false);
  assert.equal(filasDeImportacion(parsearCsv("a,b\n1,2"), { campana: 0, desde: 1, hasta: -1, monto: 7 }, opc).ok, false);
  const ceros = filasDeImportacion(parsearCsv("Campaña,Día,Gasto\nA,2026-12-01,0"), MAPEO, opc);
  assert.equal(ceros.ok, false);
});

test("las filas de total que exportan las plataformas no cuentan", () => {
  const r = filasDeImportacion(parsearCsv("Campaña,Día,Gasto\nA,2026-12-01,100\nTotal,,100\n"), MAPEO, opc);
  assert.ok(r.ok);
  assert.equal(r.filas.length, 1);
});

test("dólares en la importación llevan la tasa; sin tasa se rechaza", () => {
  const tabla = parsearCsv("Campaña,Día,Gasto\nA,2026-12-01,10\n");
  const ok = filasDeImportacion(tabla, MAPEO, { ...opc, moneda: "USD", tasaCambio: 58 });
  assert.ok(ok.ok);
  assert.equal(ok.filas[0]!.montoDop, 580);
  assert.equal(filasDeImportacion(tabla, MAPEO, { ...opc, moneda: "USD", tasaCambio: null }).ok, false);
});

test("importar dos veces el mismo archivo da las MISMAS huellas (la base no duplica)", () => {
  const texto = "Campaña,Día,Gasto\nA,2026-12-01,100\nB,2026-12-01,40\n";
  const a = filasDeImportacion(parsearCsv(texto), MAPEO, opc);
  const b = filasDeImportacion(parsearCsv(texto), MAPEO, opc);
  assert.ok(a.ok && b.ok);
  assert.deepEqual(a.filas.map((f) => f.huella), b.filas.map((f) => f.huella));
  assert.equal(new Set(a.filas.map((f) => f.huella)).size, 2);
});

test("la huella es por periodo + campaña, no por monto: un archivo corregido no duplica", () => {
  const a = filasDeImportacion(parsearCsv("Campaña,Día,Gasto\nA,2026-12-01,100"), MAPEO, opc);
  const b = filasDeImportacion(parsearCsv("Campaña,Día,Gasto\nA,2026-12-01,999"), MAPEO, opc);
  assert.ok(a.ok && b.ok);
  assert.equal(a.filas[0]!.huella, b.filas[0]!.huella);
  const otraPlataforma = filasDeImportacion(parsearCsv("Campaña,Día,Gasto\nA,2026-12-01,100"), MAPEO, { ...opc, plataforma: "tiktok" });
  assert.ok(otraPlataforma.ok);
  assert.notEqual(a.filas[0]!.huella, otraPlataforma.filas[0]!.huella, "otra plataforma es otro gasto");
  assert.equal(huellaDeImportacion(a.filas[0]!), "csv|anuncio||instagram|a|2026-12-01|2026-12-01|DOP");
});

test("fechas día/mes y mes/día se leen según lo que delata el archivo", () => {
  const dmy = filasDeImportacion(parsearCsv("Campaña,Día,Gasto\nA,25/12/2026,100\nA,03/12/2026,5"), MAPEO, opc);
  assert.ok(dmy.ok);
  assert.deepEqual(dmy.filas.map((f) => f.desde).sort(), ["2026-12-03", "2026-12-25"]);
  const mdy = filasDeImportacion(parsearCsv("Campaña,Día,Gasto\nA,12/25/2026,100\nA,12/03/2026,5"), MAPEO, opc);
  assert.ok(mdy.ok);
  assert.deepEqual(mdy.filas.map((f) => f.desde).sort(), ["2026-12-03", "2026-12-25"]);
});

/* ---------- las defensas del servidor ---------- */

import { readFileSync } from "node:fs";
import path from "node:path";
const raiz = path.resolve(import.meta.dirname, "..");

test("cargar un gasto exige permiso en el servidor y anular exige el de anular pagos", () => {
  const src = readFileSync(path.join(raiz, "src/lib/acciones-gastos.ts"), "utf8");
  const cuerpo = (nombre: string) => new RegExp(`export async function ${nombre}[\\s\\S]*?\\n\\}\\n`).exec(src)?.[0] ?? "";
  assert.match(cuerpo("registrarGasto"), /exigirPermiso\(supabase, "registrar_pagos"\)/);
  assert.match(cuerpo("importarGastosCsv"), /exigirPermiso\(supabase, "registrar_pagos"\)/);
  assert.match(cuerpo("anularGasto"), /exigirPermiso\(supabase, "anular_pagos"\)/);
});

test("la importación vuelve a validar en el servidor, salta lo ya cargado y guarda todo o nada", () => {
  const src = readFileSync(path.join(raiz, "src/lib/acciones-gastos.ts"), "utf8");
  const cuerpo = /export async function importarGastosCsv[\s\S]*$/.exec(src)?.[0] ?? "";
  assert.match(cuerpo, /filasDeImportacion\(parsearCsv\(texto\)/, "no revalida el archivo en el servidor");
  assert.match(cuerpo, /huella_importacion/);
  assert.match(cuerpo, /\.in\("huella_importacion"/);
  assert.equal((cuerpo.match(/\.insert\(/g) ?? []).length, 1, "la inserción debe ser UNA sola sentencia");
});

test("un gasto no se borra: no hay ninguna ruta que lo elimine", () => {
  const src = readFileSync(path.join(raiz, "src/lib/acciones-gastos.ts"), "utf8");
  assert.doesNotMatch(src, /\.delete\(\)/);
  const sql = readFileSync(path.join(raiz, "supabase/migrations/20261210090000_gastos-canal.sql"), "utf8");
  assert.match(sql, /constraint gastos_canal_anulacion check \(anulado_en is null or motivo_anulacion is not null\)/);
  assert.match(sql, /check \(monto > 0\)/);
  assert.match(sql, /check \(hasta >= desde\)/);
  assert.match(sql, /moneda = 'DOP' or tasa_cambio is not null/);
});

test("las pantallas de gastos y cuadre existen y están en el menú", () => {
  for (const archivo of ["src/app/panel/canales/gastos/page.tsx", "src/app/panel/canales/cuadre/page.tsx"]) {
    assert.ok(readFileSync(path.join(raiz, archivo), "utf8").length > 200, archivo);
  }
  const menu = readFileSync(path.join(raiz, "src/app/panel/layout.tsx"), "utf8");
  assert.match(menu, /\/panel\/canales\/gastos/);
  assert.match(menu, /\/panel\/canales\/cuadre/);
  assert.match(readFileSync(path.join(raiz, "src/app/panel/mantenimiento/page.tsx"), "utf8"), /\/panel\/canales\/cuadre/);
});

test("el diccionario de métricas define cada número y cita ejemplos", () => {
  const doc = readFileSync(path.join(raiz, "docs/canales-y-metricas.md"), "utf8");
  for (const termino of ["Ingreso (neto)", "Costo del canal", "Ganancia del canal", "Ticket promedio", "CAC", "ROAS", "Ciclo de venta", "Recompradores", "Devengado", "Embudo", "Cuadre"]) {
    assert.ok(doc.includes(termino), `falta «${termino}» en el diccionario`);
  }
  assert.match(doc, /ANTES de producción|antes de producción/i);
});
