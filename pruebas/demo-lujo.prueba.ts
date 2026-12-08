import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { FOTOS_DEMO_LUJO, creditosHtml, escaparHtml, fechaDeDemo, htmlDemoLujo, limpiarPara } from "@/lib/demo-lujo/index";
import { DEMOS_AGENCIAS } from "@/config/demos-agencias";
import { fotosPublicasUsadas } from "@/config/modelos";
import { revisarCodigo } from "@/lib/codigo";

/**
 * LA INVITACIÓN DE LUJO DE LAS DEMOS
 * ===================================
 * Es lo primero que ve una agencia. Lo que no puede fallar: que no nombre a
 * la plataforma, que los créditos cierren la invitación, que lo que falte
 * se omita y que el nombre que llega por el enlace no pueda inyectar nada.
 */

const logo = "data:image/png;base64,AAAA";
const demoYim = DEMOS_AGENCIAS.find((d) => d.slug === "studio-party-by-yim")!;
const yim = { ...demoYim, creditos: demoYim.creditos!, logoDataUri: demoYim.logoDataUri! };
const html = htmlDemoLujo({ creditos: yim.creditos, logoDataUri: logo, para: "Familia Pérez", hoy: new Date("2026-12-07T12:00:00Z") });

test("no nombra a la plataforma en ninguna parte visible (ni con el logo real)", () => {
  const real = htmlDemoLujo({ creditos: yim.creditos, logoDataUri: yim.logoDataUri });
  // Lo único permitido son los atributos técnicos del contrato de confirmación
  // (data-invifty-rsvp…): no se ven y sin ellos la respuesta no llegaría al panel.
  const sinContrato = real.replace(/data-invifty-[a-z]+/g, "");
  assert.doesNotMatch(sinContrato, /invifty/i);
});

test("los créditos son lo último de la página, en el orden pedido", () => {
  const i = html.indexOf('class="creditos"');
  assert.ok(i > 0);
  // Después de la confirmación y del cierre, y nada de contenido de la invitación detrás.
  assert.ok(i > html.indexOf('id="confirmar"'));
  assert.ok(i > html.indexOf('class="cierre"'));
  const seccion = html.slice(i, html.indexOf("</main>", i));
  const orden = ["ORGANIZACIÓN Y COORDINACIÓN", 'class="logo"', "Studio Party by YIM", "https://wa.me/18299104199", "Contactar por WhatsApp", "829-910-4199"].map((t) => seccion.indexOf(t));
  assert.ok(orden.every((n) => n >= 0), "falta alguna pieza: " + orden.join(","));
  assert.deepEqual([...orden].sort((a, b) => a - b), orden, "las piezas están desordenadas");
  assert.match(seccion, /Bodas &amp; Eventos/);
});

test("el logo no sale en la portada: solo en los créditos", () => {
  assert.equal(html.split(logo).length - 1, 1);
  assert.ok(html.indexOf(logo) > html.indexOf('class="creditos"'));
});

test("Instagram y zona se omiten si faltan y salen si existen", () => {
  assert.doesNotMatch(html, /instagram\.com/);
  assert.doesNotMatch(html, /class="zona"/);
  const con = creditosHtml({ ...yim.creditos, instagram: "@studio.yim", zona: "Santo Domingo" }, logo);
  assert.match(con, /href="https:\/\/instagram\.com\/studio\.yim"/);
  assert.match(con, />@studio\.yim</);
  assert.match(con, /class="zona">Santo Domingo</);
});

test("sin WhatsApp válido no hay botón (no se inventa un enlace)", () => {
  assert.doesNotMatch(creditosHtml({ ...yim.creditos, whatsapp: "123" }, logo), /wa\.me/);
});

test("el nombre del invitado se limpia y se escapa: no inyecta marcado ni marcadores", () => {
  assert.equal(limpiarPara('  Familia   <b>Pérez</b>{{FOTO_1}}%%CREDITOS%%  '), "Familia bPérez/bFOTO_1CREDITOS");
  assert.equal(limpiarPara(undefined), "");
  assert.equal(limpiarPara("x".repeat(200)).length, 48);
  const malo = htmlDemoLujo({ creditos: yim.creditos, logoDataUri: logo, para: escaparHtml('"><img src=x onerror=alert(1)>') });
  assert.doesNotMatch(malo, /<img src=x/);
  // Sin personalizar, no queda ningún marcador sin sustituir.
  assert.doesNotMatch(htmlDemoLujo({ creditos: yim.creditos, logoDataUri: logo }), /%%[A-Z_]+%%/);
});

test("la fecha de la demo es un sábado, entre 4 y 5 meses por delante", () => {
  for (const hoy of ["2026-12-07", "2027-02-28", "2027-07-01", "2028-02-29"]) {
    const f = fechaDeDemo(new Date(hoy + "T12:00:00Z"));
    const fecha = new Date(f.iso);
    const dias = (fecha.getTime() - new Date(hoy + "T12:00:00Z").getTime()) / 86_400_000;
    assert.ok(dias >= 119 && dias <= 127, `${hoy}: ${dias} días`);
    assert.match(f.larga, /^sábado \d{1,2} de [a-z]+ de \d{4}$/);
    assert.match(f.iso, /T16:30:00-04:00$/);
  }
});

test("usa solo fotos de boda con licencia verificada", () => {
  const verificadas = new Set(["boda-1-novios", "boda-2-preboda", "boda-3-anillos", "boda-4-brindis", "boda-5-ramo", "boda-6-sesion", "boda-7-ceremonia"]);
  assert.equal(FOTOS_DEMO_LUJO.length, 7);
  for (const f of FOTOS_DEMO_LUJO) assert.ok(verificadas.has(f), `${f} no está verificada`);
  // Y los marcadores del HTML nunca piden una foto que no existe.
  const pedidas = [...html.matchAll(/\{\{FOTO_(\d+)\}\}/g)].map((m) => Number(m[1]));
  assert.ok(pedidas.every((n) => n >= 1 && n <= FOTOS_DEMO_LUJO.length));
  assert.ok(fotosPublicasUsadas().length > 0);
});

test("cumple el contrato de la plataforma: formulario de confirmación, sin rutas relativas", () => {
  assert.match(html, /<form[^>]*data-invifty-rsvp/);
  assert.match(html, /name="nombre"/);
  assert.match(html, /name="asiste"/);
  assert.match(html, /data-invifty-mensaje/);
  const avisos = revisarCodigo(html).filter((a) => a.tipo === "error");
  assert.deepEqual(avisos, []);
});

test("respeta el movimiento reducido y la música nunca arranca sola", () => {
  assert.match(html, /prefers-reduced-motion: reduce/);
  assert.match(html, /aria-pressed="false"/);
  // Solo se activa desde un clic del invitado.
  assert.match(html, /abrirMusica'\)\.addEventListener\('click'/);
  assert.doesNotMatch(html, /\.play\(\)|<audio/);
});

test("el archivo del logo de la agencia coincide con el que va dentro del HTML", () => {
  const png = readFileSync(`public${yim.creditos.logo}`).toString("base64");
  assert.equal(yim.logoDataUri, "data:image/png;base64," + png);
});
