import test from "node:test";
import assert from "node:assert/strict";

import { construirAviso, construirNovedad, registrarNovedad, type TipoAviso } from "@/lib/avisos";

/**
 * NOVEDADES: EL TIMBRE DEL PANEL
 * ===============================
 * Cada aviso que ya salía por correo ahora también queda como novedad dentro
 * del panel. Lo que se cuida: que todos los tipos tengan su texto, que no se
 * cuele ningún dato de contacto y que registrarla jamás tumbe a quien llama.
 */

const TIPOS: TipoAviso[] = [
  "formulario_completado", "revision_aprobada", "revision_cambios", "comentario_nuevo",
  "portal_activado", "portal_colaborador", "portal_textos", "portal_password",
  "pago_reportado", "plantilla_elegida", "pago_paypal", "error_nuevo",
];

const ctx = { nombre: "Camila Pérez", detalle: "XV años · Botánica", rutaPanel: "/panel/pedidos/abc", urlBase: "https://s.test" };

test("el aviso de «plantilla elegida» existe, dice qué hacer y no lleva teléfono", () => {
  const { asunto, cuerpo_html } = construirAviso("plantilla_elegida", ctx);
  assert.match(asunto, /Camila/);
  assert.match(asunto, /plantilla/i);
  assert.match(cuerpo_html, /confirmar el plan/);
  assert.match(cuerpo_html, /https:\/\/s\.test\/panel\/pedidos\/abc/);
  assert.doesNotMatch(cuerpo_html, /\d{10}/);
});

test("todos los tipos de aviso tienen su novedad con título y ruta", () => {
  for (const tipo of TIPOS) {
    const n = construirNovedad(tipo, ctx);
    assert.ok(n.titulo.includes("Camila"), `${tipo}: el título debe nombrar a quien corresponde`);
    assert.equal(n.ruta, "/panel/pedidos/abc");
  }
});

test("la novedad lleva el detalle tal cual, o null si no hay", () => {
  assert.equal(construirNovedad("plantilla_elegida", ctx).detalle, "XV años · Botánica");
  assert.equal(construirNovedad("plantilla_elegida", { ...ctx, detalle: undefined }).detalle, null);
  assert.equal(construirNovedad("plantilla_elegida", { ...ctx, detalle: "   " }).detalle, null);
});

test("el título es texto plano: no escapa nada (React lo hace al pintar)", () => {
  const n = construirNovedad("formulario_completado", { ...ctx, nombre: "Joyería Pérez & Hijos" });
  assert.match(n.titulo, /Pérez & Hijos/);
  assert.doesNotMatch(n.titulo, /&amp;/);
});

test("registrarNovedad inserta la fila con tipo, título y ruta", async () => {
  const filas: unknown[] = [];
  const admin = { from: (t: string) => ({ insert: async (f: unknown) => { filas.push([t, f]); return { error: null }; } }) };
  await registrarNovedad(admin as never, "plantilla_elegida", ctx);
  assert.equal(filas.length, 1);
  const [tabla, fila] = filas[0] as [string, Record<string, unknown>];
  assert.equal(tabla, "novedades");
  assert.equal(fila.tipo, "plantilla_elegida");
  assert.equal(fila.ruta, "/panel/pedidos/abc");
});

test("registrarNovedad nunca lanza: ni con error de la base ni con la tabla sin migrar", async () => {
  const conError = { from: () => ({ insert: async () => ({ error: { message: "relation novedades does not exist", code: "42P01" } }) }) };
  await registrarNovedad(conError as never, "formulario_completado", ctx);
  const quePeta = { from: () => ({ insert: async () => { throw new Error("red caída"); } }) };
  await registrarNovedad(quePeta as never, "formulario_completado", ctx);
});

test("los errores del sistema no entran en la campana: tienen su pantalla", async () => {
  let llamadas = 0;
  const admin = { from: () => ({ insert: async () => { llamadas++; return { error: null }; } }) };
  await registrarNovedad(admin as never, "error_nuevo", ctx);
  assert.equal(llamadas, 0);
});
