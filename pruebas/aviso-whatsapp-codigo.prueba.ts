import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { enlaceDeAvisoWhatsApp } from "@/lib/rsvp";

/**
 * AVISO POR WHATSAPP EN LAS INVITACIONES DE CÓDIGO PROPIO
 * El formulario de confirmación lo trae el HTML; la confirmación se guarda por el puente y, si el
 * anfitrión puso su número, el invitado puede avisarle también por WhatsApp.
 */

const base = { whatsapp: "18091234567", titulo: "Gran Concierto", nombre: "Ana Pérez", asiste: true, cantidad: 3, nota: "Sin gluten" };

test("el enlace va al número del anfitrión con el mensaje completo", () => {
  const url = enlaceDeAvisoWhatsApp(base)!;
  assert.ok(url.startsWith("https://wa.me/18091234567?text="));
  const texto = decodeURIComponent(url.split("?text=")[1]);
  assert.match(texto, /Evento: \*Gran Concierto\*/);
  assert.match(texto, /Nombre:\* Ana Pérez/);
  assert.match(texto, /CONFIRMADO ✓/);
  assert.match(texto, /Total de personas:\* 3/);
  assert.match(texto, /Nota:\* Sin gluten/);
});

test("quien no asiste lo dice, y sin acompañantes no hay total", () => {
  const no = decodeURIComponent(enlaceDeAvisoWhatsApp({ ...base, asiste: false, cantidad: 0 })!.split("?text=")[1]);
  assert.match(no, /No podré asistir/);
  assert.ok(!no.includes("Total de personas"));
  const uno = decodeURIComponent(enlaceDeAvisoWhatsApp({ ...base, cantidad: 1, nota: "" })!.split("?text=")[1]);
  assert.ok(!uno.includes("Total de personas") && !uno.includes("Nota:"));
});

test("sin número válido no hay enlace (y los signos del número se limpian)", () => {
  for (const mal of ["", "abc", "12345", "1".repeat(16)]) assert.equal(enlaceDeAvisoWhatsApp({ ...base, whatsapp: mal }), null, mal);
  assert.ok(enlaceDeAvisoWhatsApp({ ...base, whatsapp: "+1 (809) 123-4567" })!.startsWith("https://wa.me/18091234567?"));
});

test("lo escrito por el invitado no puede romper el enlace", () => {
  const url = enlaceDeAvisoWhatsApp({ ...base, nombre: 'Ana & "Luis" <b>?text=x#' })!;
  assert.equal(url.split("?text=").length, 2);
  assert.ok(!url.includes("#") && !url.includes(" ") && !url.includes("<"));
});

const leer = (ruta: string) => readFileSync(new URL(`../src/${ruta}`, import.meta.url), "utf8");

test("conexión: el editor muestra el WhatsApp también en código propio y el puente ofrece el aviso", () => {
  const editor = leer("components/panel/EditorInvitacion.tsx");
  assert.match(editor, /\{esCodigo && \(\s*<Tarjeta\s+titulo="Confirmaciones de asistencia"/);
  const codigo = leer("components/invitacion/CodigoPropio.tsx");
  assert.match(codigo, /enlaceDeAvisoWhatsApp\(/);
  assert.match(codigo, /Avisar por WhatsApp/);
});
