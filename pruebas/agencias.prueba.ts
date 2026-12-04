import test from "node:test";
import assert from "node:assert/strict";

import {
  CODIGO_AGENCIA, codigoDeAgencia, codigoDeEnlace, limpiarAgencia, enlaceDeAgencia,
  tipoDePlantillaElegida, validarEleccion, notaDeEleccion, PLAN_AL_ELEGIR,
} from "@/lib/agencias";
import { CATALOGO } from "@/lib/planes";

/**
 * AGENCIAS Y ELECCIÓN DE PLANTILLA
 * =================================
 * Dos cosas se cuidan aquí: que el código de una agencia sea siempre algo
 * que se pueda poner en un enlace, y que lo que llega de la ruta pública
 * (texto de cualquiera) no deje pasar basura.
 */

test("el código sale del nombre: minúsculas, sin tildes ni símbolos", () => {
  assert.equal(codigoDeAgencia("Eventos Soleil & Co."), "eventos-soleil-y-co");
  assert.equal(codigoDeAgencia("  Bodas   Ñandú  "), "bodas-nandu");
  assert.equal(codigoDeAgencia("Ángel"), "angel");
});

test("un nombre sin letras no produce un código «invitacion» por accidente", () => {
  // slugificar devuelve «invitacion» cuando no queda nada: eso no es un código de agencia.
  assert.equal(codigoDeAgencia("!!!"), "");
  assert.equal(limpiarAgencia({ nombre: "!!!" }).ok, false);
});

test("el código nunca pasa de 40 caracteres ni termina en guion", () => {
  const largo = codigoDeAgencia("Agencia de eventos y celebraciones inolvidables del Caribe dominicano");
  assert.ok(largo.length <= 40, largo);
  assert.ok(!largo.endsWith("-"), largo);
  assert.ok(CODIGO_AGENCIA.test(largo), largo);
});

test("limpiarAgencia: nombre mínimo, código derivado o escrito, y topes", () => {
  assert.equal(limpiarAgencia({ nombre: "A" }).ok, false);
  assert.equal(limpiarAgencia({}).ok, false);

  const derivado = limpiarAgencia({ nombre: "Eventos Luna" });
  assert.ok(derivado.ok);
  assert.equal(derivado.agencia.codigo, "eventos-luna");
  assert.equal(derivado.agencia.contacto, null);

  const escrito = limpiarAgencia({ nombre: "Eventos Luna", codigo: "Luna RD", contacto: " 809-555-0100 ", notas: "x".repeat(900) });
  assert.ok(escrito.ok);
  assert.equal(escrito.agencia.codigo, "luna-rd");
  assert.equal(escrito.agencia.contacto, "809-555-0100");
  assert.equal(escrito.agencia.notas?.length, 500);

  // Código demasiado corto: se rechaza con un mensaje que dice qué hacer.
  const corto = limpiarAgencia({ nombre: "Luna", codigo: "ab" });
  assert.equal(corto.ok, false);
});

test("codigoDeEnlace ignora todo lo que no tiene forma de código", () => {
  assert.equal(codigoDeEnlace("eventos-luna"), "eventos-luna");
  assert.equal(codigoDeEnlace("  EVENTOS-Luna "), "eventos-luna");
  for (const malo of [undefined, null, 5, "", "a", "-malo-", "con espacios", "con/barra", "<script>", "a".repeat(41)]) {
    assert.equal(codigoDeEnlace(malo), null, String(malo));
  }
});

test("el enlace de la agencia lleva su código, sin dobles barras", () => {
  assert.equal(enlaceDeAgencia("https://studio.invifty.com", "luna"), "https://studio.invifty.com/modelos?ag=luna");
  assert.equal(enlaceDeAgencia("https://studio.invifty.com/", "luna"), "https://studio.invifty.com/modelos?ag=luna");
});

test("tipoDePlantillaElegida distingue sistema, HTML y basura", () => {
  assert.equal(tipoDePlantillaElegida("botanica"), "sistema");
  assert.equal(tipoDePlantillaElegida("00000000-0000-4000-8000-000000000001"), "html");
  assert.equal(tipoDePlantillaElegida("no-existe"), null);
  assert.equal(tipoDePlantillaElegida(7), null);
  assert.equal(tipoDePlantillaElegida("../etc/passwd"), null);
});

const buena = {
  nombre: "Camila Pérez",
  telefono: "809-555-0100",
  tipo_evento: "xv_anos",
  plantilla: "botanica",
  agencia: "eventos-luna",
  consentimiento: true,
  clave_idempotencia: "abcdefghijklmnop1234",
};

test("una elección completa pasa, con el teléfono normalizado y la agencia saneada", () => {
  const r = validarEleccion(buena);
  assert.ok(r.ok);
  assert.equal(r.eleccion.telefono, "18095550100");
  assert.equal(r.eleccion.tipoEvento, "xv_anos");
  assert.equal(r.eleccion.agencia, "eventos-luna");
});

test("sin agencia, o con una agencia que no tiene forma de código, entra igual sin agencia", () => {
  const sin = validarEleccion({ ...buena, agencia: undefined });
  assert.ok(sin.ok);
  assert.equal(sin.eleccion.agencia, null);
  const rara = validarEleccion({ ...buena, agencia: "Mal Código!" });
  assert.ok(rara.ok);
  assert.equal(rara.eleccion.agencia, null);
});

test("cada dato obligatorio se rechaza por separado, con su mensaje", () => {
  const casos: [string, Record<string, unknown>][] = [
    ["nombre", { nombre: "A" }],
    ["WhatsApp", { telefono: "123" }],
    ["tipo de evento", { tipo_evento: "fiesta-rara" }],
    ["plantilla", { plantilla: "inventada" }],
    ["consentimiento", { consentimiento: false }],
    ["clave", { clave_idempotencia: "corta" }],
  ];
  for (const [que, cambio] of casos) {
    const r = validarEleccion({ ...buena, ...cambio });
    assert.equal(r.ok, false, que);
  }
  for (const basura of [null, undefined, "texto", 7, []]) {
    assert.equal(validarEleccion(basura).ok, false);
  }
});

test("el consentimiento tiene que ser true de verdad, no «true» ni 1", () => {
  assert.equal(validarEleccion({ ...buena, consentimiento: "true" }).ok, false);
  assert.equal(validarEleccion({ ...buena, consentimiento: 1 }).ok, false);
});

test("el pedido nace con un plan que existe", () => {
  assert.ok(PLAN_AL_ELEGIR in CATALOGO);
});

test("la nota del pedido dice de dónde vino y que falta confirmar el plan", () => {
  const nota = notaDeEleccion({ plantilla: "botanica", nombrePlantilla: "Botánica", agencia: "Eventos Luna" });
  assert.match(nota, /Eventos Luna/);
  assert.match(nota, /Botánica/);
  assert.match(nota, /confirmarlos/);
  assert.doesNotMatch(notaDeEleccion({ plantilla: "x", nombrePlantilla: "X", agencia: null }), /agencia:/);
});

import { resumirPorAgencia } from "@/lib/agencias";

test("el resumen cuenta por agencia, ignora los pedidos sin agencia y respeta los 30 días", () => {
  const ahora = Date.parse("2026-12-04T12:00:00Z");
  const r = resumirPorAgencia(
    [
      { agencia_id: "a", estado: "nuevo", creado_en: "2026-12-03T10:00:00Z" },
      { agencia_id: "a", estado: "formulario_completado", creado_en: "2026-11-20T10:00:00Z" },
      { agencia_id: "a", estado: "activa", creado_en: "2026-09-01T10:00:00Z" },
      { agencia_id: "b", estado: "formulario_enviado", creado_en: "2026-12-01T10:00:00Z" },
      { agencia_id: null, estado: "nuevo", creado_en: "2026-12-03T10:00:00Z" },
    ],
    ahora
  );
  assert.deepEqual(r.get("a"), { pedidos: 3, ultimos30: 2, conFormulario: 2, ultimo: "2026-12-03T10:00:00Z" });
  assert.deepEqual(r.get("b"), { pedidos: 1, ultimos30: 1, conFormulario: 0, ultimo: "2026-12-01T10:00:00Z" });
  assert.equal(r.size, 2);
});

test("el resumen de una lista vacía está vacío", () => {
  assert.equal(resumirPorAgencia([], Date.now()).size, 0);
});

import { readFileSync } from "node:fs";
import path from "node:path";

const raiz = path.resolve(import.meta.dirname, "..");

test("las acciones de agencias exigen el permiso en el servidor, no solo en el botón", () => {
  const src = readFileSync(path.join(raiz, "src/lib/acciones-agencias.ts"), "utf8");
  for (const accion of ["crearAgencia", "cambiarEstadoAgencia"]) {
    const cuerpo = new RegExp(`export async function ${accion}[\\s\\S]*?\\n\\}\\n`).exec(src);
    assert.ok(cuerpo, `no encuentro ${accion}`);
    assert.match(cuerpo[0], /exigirPermiso\(supabase, "marcar_demos"\)/, `${accion} no exige permiso`);
  }
});

test("la ruta pública de elegir conserva sus defensas: freno, honeypot, validación e idempotencia", () => {
  const src = readFileSync(path.join(raiz, "src/app/api/public/elegir/route.ts"), "utf8");
  assert.match(src, /limitarCompartido/, "sin freno por IP");
  assert.match(src, /\.web\b/, "sin honeypot");
  assert.match(src, /validarEleccion\(body\)/, "sin validación estricta");
  assert.match(src, /clave_eleccion/, "sin idempotencia");
  // Una plantilla HTML solo se acepta si el equipo la aprobó para el catálogo público.
  assert.match(src, /demo_publica !== true/, "acepta plantillas HTML sin aprobar");
  // El pedido nace sin precio y con origen catálogo: el equipo lo confirma con el cliente.
  assert.match(src, /precio: 0/);
  assert.match(src, /origen: "catalogo"/);
});

test("el espacio de plantillas no enseña precios ni planes", () => {
  for (const archivo of ["src/app/modelos/page.tsx", "src/components/modelos/BarraDeModelo.tsx", "src/components/modelos/ElegirPlantilla.tsx"]) {
    const src = readFileSync(path.join(raiz, archivo), "utf8");
    assert.doesNotMatch(src, /formatoDOP|precioDOP|CATALOGO\[|PLANES\[/, `${archivo} muestra precios o planes`);
  }
});
