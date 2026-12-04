import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import { debeAceptarAcuerdo, llavesSinCompletar, acuerdoParaAgencia, avisoParaCliente } from "@/lib/acuerdo-agencia";
import { ACUERDO_REQUERIDO, AVISO_CLIENTE, AVISO_CLIENTE_ACTIVO, CLAUSULAS_ACUERDO, VERSION_ACUERDO } from "@/config/acuerdo-agencias";

const raiz = path.resolve(import.meta.dirname, "..");
const fuente = (ruta: string) => readFileSync(path.join(raiz, ruta), "utf8");

test("el acuerdo solo se exige si la bandera está encendida y no aceptó la versión vigente", () => {
  const on = { requerido: true, version: "1.0" };
  assert.equal(debeAceptarAcuerdo({ acuerdo_version: null }, on), true);
  assert.equal(debeAceptarAcuerdo(null, on), true);
  assert.equal(debeAceptarAcuerdo({ acuerdo_version: "0.9" }, on), true, "una versión nueva pide aceptar de nuevo");
  assert.equal(debeAceptarAcuerdo({ acuerdo_version: "1.0" }, on), false);
  assert.equal(debeAceptarAcuerdo({ acuerdo_version: null }, { requerido: false, version: "1.0" }), false, "apagado: nadie tiene que aceptar nada");
});

test("NO se puede encender el acuerdo ni el aviso con un texto legal a medias (llaves sin completar)", () => {
  if (ACUERDO_REQUERIDO) {
    for (const c of CLAUSULAS_ACUERDO) assert.deepEqual(llavesSinCompletar(c.texto), [], `cláusula «${c.titulo}» con campos sin completar`);
    assert.doesNotMatch(VERSION_ACUERDO, /borrador/i, "la versión sigue siendo de borrador");
  }
  if (AVISO_CLIENTE_ACTIVO) {
    assert.deepEqual(llavesSinCompletar(AVISO_CLIENTE), [], "el aviso al cliente tiene campos sin completar");
  }
  // Y la detección funciona: el borrador de hoy SÍ tiene llaves abiertas.
  assert.ok(CLAUSULAS_ACUERDO.some((c) => llavesSinCompletar(c.texto).length > 0), "el borrador debería tener campos por completar");
  assert.deepEqual(llavesSinCompletar("Hola {agencia} y {completar: algo}"), ["completar: algo"]);
});

test("el texto lleva el nombre de la agencia y el aviso al cliente solo sale si está encendido", () => {
  const a = acuerdoParaAgencia("Agencia A");
  assert.match(a.clausulas[0].texto, /Agencia A/);
  assert.doesNotMatch(JSON.stringify(a), /\{agencia\}/);
  assert.equal(avisoParaCliente("Agencia A", false), null);
  assert.equal(avisoParaCliente(null, true), null);
  assert.match(avisoParaCliente("Agencia A", true) ?? "", /para Agencia A/);
  assert.match(avisoParaCliente("Agencia A", true) ?? "", /no tus fotos, las respuestas de tu formulario ni tus pagos/);
});

test("el acuerdo es un borrador APAGADO hasta la revisión legal (decisión del propietario)", () => {
  assert.equal(ACUERDO_REQUERIDO, false);
  assert.equal(AVISO_CLIENTE_ACTIVO, false);
});

test("cuando se exige, se exige de verdad: layout, acciones y descarga", () => {
  assert.match(fuente("src/app/agencia/(privado)/layout.tsx"), /debeAceptarAcuerdo\(cuenta\)/);
  const acciones = fuente("src/lib/acciones-venta-agencia.ts");
  const sesion = acciones.slice(acciones.indexOf("async function agenciaDeSesion"), acciones.indexOf("/* ====================== 7.1"));
  assert.match(sesion, /debeAceptarAcuerdo\(/);
  assert.match(sesion, /if \(!opciones\.sinAcuerdo\)/);
  // Solo aceptar el acuerdo funciona sin haberlo aceptado.
  assert.match(acciones, /aceptarAcuerdoAgencia[\s\S]*agenciaDeSesion\(\{ sinAcuerdo: true \}\)/);
  assert.equal((acciones.match(/sinAcuerdo: true/g) ?? []).length, 1);
  assert.match(fuente("src/app/agencia/(privado)/ganancias/exportar/route.ts"), /debeAceptarAcuerdo\(/);
});

test("la aceptación guarda versión, fecha y quién, y queda en la auditoría", () => {
  const s = fuente("src/lib/acciones-venta-agencia.ts");
  const f = s.slice(s.indexOf("export async function aceptarAcuerdoAgencia"));
  assert.match(f, /acuerdo_version: CONFIG_ACUERDO\.version/);
  assert.match(f, /acuerdo_aceptado_en/);
  assert.match(f, /acuerdo_aceptado_por: actor\.id/);
  assert.match(f, /agencia_cuenta:acuerdo/);
});

test("el aviso al cliente de /modelos solo busca la agencia si está encendido y solo agencias activas", () => {
  const s = fuente("src/app/modelos/page.tsx");
  assert.match(s, /if \(AVISO_CLIENTE_ACTIVO && agencia\)/);
  assert.match(s, /\.eq\("codigo", agencia\)\.eq\("activa", true\)/);
});
