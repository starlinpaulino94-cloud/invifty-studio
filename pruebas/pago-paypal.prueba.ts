import test from "node:test";
import assert from "node:assert/strict";

import {
  PLANES_WEB,
  claveDePedidoPaypal,
  notaDePagoPaypal,
  planWebValido,
  rutaDelFormulario,
  validarInicioPago,
} from "@/lib/pago-paypal";
import { construirAviso, construirNovedad } from "@/lib/avisos";
import { CATALOGO } from "@/lib/planes";

/**
 * PAGO CON PAYPAL → FORMULARIO
 * =============================
 * La web cobra con PayPal y devuelve al cliente a /empezar?plan=…; de ahí sale
 * un pedido con su formulario. Estas pruebas vigilan lo que no da error si se
 * rompe pero cuesta dinero o confunde: que cada plan de la web llegue al plan
 * correcto de Studio, que ningún dato inválido cree un pedido, y que nada
 * afirme que el pago está confirmado (la web no puede saberlo).
 */

const claveValida = "a1b2c3d4e5f60718293a4b5c6d7e8f90";

const cuerpoValido = {
  plan: "popular",
  nombre: "  María Pérez  ",
  telefono: "809-555-1234",
  email: "Maria@Correo.com",
  tipo_evento: "boda",
  consentimiento: true,
  clave_idempotencia: claveValida,
};

/* ---------- Mapa de planes ---------- */

test("los tres planes que la web cobra con PayPal existen y cada uno apunta a un plan real de Studio", () => {
  assert.deepEqual(Object.keys(PLANES_WEB).sort(), ["esencial", "popular", "premium"]);
  for (const [id, p] of Object.entries(PLANES_WEB)) {
    assert.ok(p.plan in CATALOGO, `«${id}» apunta a un plan que Studio no tiene: ${p.plan}`);
  }
});

test("los planes de la web se llaman igual que en Studio", () => {
  assert.equal(PLANES_WEB.esencial.plan, "esencial");
  assert.equal(PLANES_WEB.popular.plan, "popular");
  assert.equal(PLANES_WEB.premium.plan, "premium");
});

test("los planes de la web se pagan en dólares crecientes y no se repiten", () => {
  const usd = Object.values(PLANES_WEB).map((p) => p.usd);
  assert.deepEqual(usd, [25, 49, 79]);
  assert.equal(new Set(usd).size, usd.length);
});

test("«A medida» (Luxury) no se cobra con PayPal: se cotiza por WhatsApp", () => {
  for (const id of ["a-medida", "luxury"]) {
    assert.ok(!planWebValido(id), `«${id}» no debe ser un plan cobrable con PayPal`);
    assert.ok(!validarInicioPago({ ...cuerpoValido, plan: id }).ok, `«${id}» no debe crear un pedido`);
  }
});

test("solo se aceptan ids de plan exactos (nada de propiedades heredadas del objeto)", () => {
  for (const bueno of ["esencial", "popular", "premium"]) assert.ok(planWebValido(bueno));
  const malos: unknown[] = ["", "ESENCIAL", "luxury", "constructor", "__proto__", "toString", "hasOwnProperty", undefined, null, 7, {}];
  for (const malo of malos) {
    assert.ok(!planWebValido(malo), `se coló ${String(malo)}`);
  }
});

/* ---------- Validación ---------- */

test("un cuerpo válido pasa, normalizado", () => {
  const r = validarInicioPago(cuerpoValido);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.inicio.nombre, "María Pérez");
  assert.equal(r.inicio.telefono, "18095551234");
  assert.equal(r.inicio.email, "maria@correo.com");
  assert.equal(r.inicio.tipoEvento, "boda");
  assert.equal(r.inicio.planWeb, "popular");
  assert.equal(r.inicio.clave, claveValida);
});

test("el correo es opcional, pero si viene debe parecer un correo", () => {
  const sin = validarInicioPago({ ...cuerpoValido, email: "" });
  assert.ok(sin.ok);
  if (sin.ok) assert.equal(sin.inicio.email, null);
  assert.ok(validarInicioPago({ ...cuerpoValido, email: undefined }).ok);
  for (const malo of ["sin-arroba", "a@b", "a b@c.com", "@c.com"]) {
    assert.ok(!validarInicioPago({ ...cuerpoValido, email: malo }).ok, `aceptó «${malo}»`);
  }
});

test("rechaza lo que no sirve para atender a alguien", () => {
  const casos: [string, unknown][] = [
    ["nada", null],
    ["una lista", []],
    ["plan desconocido", { ...cuerpoValido, plan: "oro" }],
    ["sin plan", { ...cuerpoValido, plan: undefined }],
    ["nombre corto", { ...cuerpoValido, nombre: "M" }],
    ["sin nombre", { ...cuerpoValido, nombre: "   " }],
    ["teléfono inválido", { ...cuerpoValido, telefono: "123" }],
    ["tipo de evento inventado", { ...cuerpoValido, tipo_evento: "fiesta_loca" }],
    ["tipo de evento heredado del objeto", { ...cuerpoValido, tipo_evento: "constructor" }],
    ["sin consentimiento", { ...cuerpoValido, consentimiento: false }],
    ["consentimiento en texto", { ...cuerpoValido, consentimiento: "true" }],
    ["clave corta", { ...cuerpoValido, clave_idempotencia: "abc" }],
    ["clave con símbolos", { ...cuerpoValido, clave_idempotencia: "a1b2c3d4e5f6071!293a4b5c6d7e8f90" }],
  ];
  for (const [nombre, cuerpo] of casos) {
    const r = validarInicioPago(cuerpo);
    assert.ok(!r.ok, `aceptó: ${nombre}`);
    if (!r.ok) assert.ok(r.error.length > 0, `sin mensaje para: ${nombre}`);
  }
});

test("el nombre se recorta: nadie manda un texto enorme", () => {
  const r = validarInicioPago({ ...cuerpoValido, nombre: "x".repeat(500) });
  assert.ok(r.ok);
  if (r.ok) assert.equal(r.inicio.nombre.length, 100);
});

/* ---------- Clave, nota y ruta ---------- */

test("la clave del pedido lleva prefijo propio: no choca con las del espacio de plantillas", () => {
  assert.equal(claveDePedidoPaypal(claveValida), `pp:${claveValida}`);
  assert.notEqual(claveDePedidoPaypal(claveValida), claveValida);
});

test("la nota del pedido dice «por verificar» y nunca que el pago está confirmado", () => {
  for (const id of Object.keys(PLANES_WEB)) {
    const nota = notaDePagoPaypal(id);
    assert.match(nota, /POR VERIFICAR/);
    assert.match(nota, new RegExp(`US\\$${PLANES_WEB[id].usd}\\b`));
    assert.match(nota, new RegExp(PLANES_WEB[id].nombre));
    assert.doesNotMatch(nota, /pagado|pago confirmado|pagó correctamente/i);
  }
});

test("el cliente pasa al formulario por su token", () => {
  assert.equal(rutaDelFormulario("abc123"), "/f/abc123");
});

/* ---------- Aviso al equipo ---------- */

test("el aviso al equipo avisa que el pago está por verificar y escapa lo hostil", () => {
  const ctx = {
    nombre: "<script>x</script>",
    detalle: "Boda · Plan Popular · US$49",
    rutaPanel: "/panel/pedidos/1",
    urlBase: "https://s.test",
  };
  const { asunto, cuerpo_html } = construirAviso("pago_paypal", ctx);
  assert.match(asunto, /PayPal/);
  assert.match(cuerpo_html, /por verificar/i);
  assert.match(cuerpo_html, /https:\/\/s\.test\/panel\/pedidos\/1/);
  assert.doesNotMatch(cuerpo_html, /<script>/, "el nombre se debe escapar");
  assert.doesNotMatch(asunto + cuerpo_html, /pago (confirmado|recibido)/i);
  const novedad = construirNovedad("pago_paypal", ctx);
  assert.match(novedad.titulo, /por verificar/);
  assert.equal(novedad.ruta, "/panel/pedidos/1");
});
