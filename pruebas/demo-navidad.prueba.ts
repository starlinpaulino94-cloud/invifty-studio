import test from "node:test";
import assert from "node:assert/strict";

import { CALENDARIO_NAVIDAD, FOTOS_DEMO_NAVIDAD, htmlDemoNavidad } from "@/lib/demo-navidad/index";
import { htmlDeDemo } from "@/lib/demo-html";
import { demoDeAgencia } from "@/config/demos-agencias";
import { revisarCodigo } from "@/lib/codigo";

/**
 * LA INVITACIÓN DEL CONCIERTO NAVIDEÑO
 * =====================================
 * Reproduce el tema de un afiche de evento real, pero NO lleva el rostro, el
 * nombre ni el lema de campaña de nadie: la foto del anfitrión entra por el
 * pedido (la sube quien tenga el permiso). Estas pruebas fijan eso y que los
 * datos del evento sean los del afiche.
 */

const html = htmlDemoNavidad();

test("lleva los datos del evento tal como los dio el afiche", () => {
  assert.match(html, /Gran concierto/i);
  assert.match(html, /Navideño/);
  assert.match(html, /cena de fin de año/i);
  assert.match(html, /Jueves 10/);
  assert.match(html, /6:30/);
  assert.match(html, /Hotel Matum/);
  assert.match(html, /Salón Imperial/);
  assert.match(html, /https:\/\/maps\.app\.goo\.gl\/8aywiUES7PCyXR7Z9/);
  assert.match(html, /2026-12-10T18:30:00-04:00/);
  assert.match(CALENDARIO_NAVIDAD, /dates=20261210T183000\/20261210T223000/);
});

test("destaca la cena de fin de año a nombre de la Dirección Ejecutiva Circ. 3", () => {
  assert.match(html, /Direcci[oó]n<br>Ejecutiva/);
  assert.match(html, /Circ\. 3/);
  assert.match(html, /Te invita a su cena de fin de año/);
  assert.match(html, /class="tarj dest/);
  assert.match(html, /a cargo de la <b>Dirección Ejecutiva Circ\. 3<\/b>/);
});

test("no hay invitado de honor, ni fotos, ni nombres ni lemas de campaña", () => {
  assert.doesNotMatch(html, /invitado de honor|anfitri[oó]n|\{\{PORTADA\}\}|<img/i);
  assert.doesNotMatch(html, /leonel|fern[aá]ndez|voz joven|circunscripci[oó]n/i);
  assert.doesNotMatch(html, /data:image\/(png|jpe?g|webp)/i);
  assert.equal(FOTOS_DEMO_NAVIDAD.length, 0);
});

test("sin créditos de agencia y sin nombrar a la plataforma en nada visible", () => {
  assert.doesNotMatch(html, /creditos|ORGANIZACIÓN Y COORDINACIÓN|wa\.me/);
  assert.doesNotMatch(html.replace(/data-invifty-[a-z]+/g, ""), /invifty/i);
});

test("cumple el contrato de la plataforma y respeta el movimiento reducido", () => {
  assert.match(html, /<form[^>]*data-invifty-rsvp/);
  assert.match(html, /name="nombre"/);
  assert.match(html, /name="asiste"/);
  assert.match(html, /data-invifty-mensaje/);
  assert.match(html, /prefers-reduced-motion: reduce/);
  assert.doesNotMatch(html, /%%[A-Z_]+%%/);
  assert.deepEqual(revisarCodigo(html).filter((a) => a.tipo === "error"), []);
});

test("no tiene sonido de ningún tipo", () => {
  assert.doesNotMatch(html, /AudioContext|webkitAudioContext|<audio|\.play\(\)|createOscillator/);
  assert.doesNotMatch(html, /class="snd"|aria-label="Música/);
  assert.match(html, /id="abrir"/);
});

test("la demo está registrada, sin créditos, y se exporta igual que se sirve", () => {
  const demo = demoDeAgencia("concierto-navideno");
  assert.ok(demo);
  assert.equal(demo.diseno, "navidad");
  assert.equal(demo.creditos, undefined);
  assert.equal(htmlDeDemo(demo), html);
});
