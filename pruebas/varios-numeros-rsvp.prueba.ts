import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  MAX_DESTINATARIOS, enlacesDeAvisoWhatsApp, etiquetaDeAviso, sanearDestinatarios, todosLosDestinatarios,
} from "@/lib/rsvp";

/**
 * VARIOS NÚMEROS QUE RECIBEN LAS CONFIRMACIONES
 * Un enlace de WhatsApp abre un solo chat: no hay «mandar a todos de un toque». Lo que sí hay es un
 * botón de aviso por cada número. Estas pruebas fijan que los números se limpian, no se repiten y tienen tope.
 */

test("sanearDestinatarios: solo válidos, normalizados, sin repetir y sin repetir al principal", () => {
  const r = sanearDestinatarios(
    [
      { nombre: "  Ana   Pérez ", numero: "(809) 555-0101" }, // 10 dígitos → se le pone el 1
      { nombre: "Repetida", numero: "18095550101" }, // mismo número que la anterior
      { nombre: "Principal", numero: "18091112222" }, // igual al principal
      { nombre: "Corto", numero: "12345" },
      { nombre: "Letras", numero: "abc" },
      { nombre: "Luis", numero: "+1 829 555 0202" },
      null, "texto", 7,
    ],
    "1-809-111-2222"
  );
  assert.deepEqual(r, [
    { nombre: "Ana Pérez", numero: "18095550101" },
    { nombre: "Luis", numero: "18295550202" },
  ]);
});

test("sanearDestinatarios: tope de 5 en total (el principal cuenta) y nombres recortados", () => {
  const muchos = Array.from({ length: 9 }, (_, i) => ({ nombre: "N".repeat(80), numero: `1809555${String(1000 + i)}` }));
  const conPrincipal = sanearDestinatarios(muchos, "18090000000");
  assert.equal(conPrincipal.length, MAX_DESTINATARIOS - 1);
  assert.ok(conPrincipal.every((d) => d.nombre.length === 40));
  assert.equal(sanearDestinatarios(muchos, "").length, MAX_DESTINATARIOS);
  assert.deepEqual(sanearDestinatarios(undefined), []);
  assert.deepEqual(sanearDestinatarios("no es lista"), []);
});

test("todosLosDestinatarios: el principal primero y luego los adicionales", () => {
  const r = todosLosDestinatarios({ whatsapp: "18091112222", whatsappAdicionales: [{ nombre: "Ana", numero: "18095550101" }] });
  assert.deepEqual(r, [{ nombre: "", numero: "18091112222" }, { nombre: "Ana", numero: "18095550101" }]);
  // Sin principal, los adicionales igual reciben.
  assert.deepEqual(todosLosDestinatarios({ whatsapp: "", whatsappAdicionales: [{ nombre: "Ana", numero: "18095550101" }] }), [{ nombre: "Ana", numero: "18095550101" }]);
  assert.deepEqual(todosLosDestinatarios({ whatsapp: "" }), []);
  assert.deepEqual(todosLosDestinatarios(undefined), []);
});

test("etiquetaDeAviso: un número, «por WhatsApp»; varios, a quién", () => {
  assert.equal(etiquetaDeAviso({ nombre: "", numero: "1" }, 0, 1), "Avisar por WhatsApp");
  assert.equal(etiquetaDeAviso({ nombre: "Ana", numero: "1" }, 1, 3), "Avisar a Ana");
  assert.equal(etiquetaDeAviso({ nombre: "", numero: "1" }, 0, 3), "Avisar al número 1");
  assert.equal(etiquetaDeAviso({ nombre: "Ana", numero: "1" }, 1, 3, "Escribir"), "Escribir a Ana");
});

test("enlacesDeAvisoWhatsApp: un enlace por número, cada uno al suyo y con el mismo mensaje", () => {
  const e = enlacesDeAvisoWhatsApp(
    { titulo: "Boda", nombre: "Pedro", asiste: true, cantidad: 2 },
    [{ nombre: "", numero: "18091112222" }, { nombre: "Ana", numero: "18095550101" }, { nombre: "Raro", numero: "123" }]
  );
  assert.equal(e.length, 2, "el número inválido no genera enlace");
  assert.deepEqual(e.map((x) => x.etiqueta), ["Avisar al número 1", "Avisar a Ana"]);
  assert.ok(e[0].url.startsWith("https://wa.me/18091112222?text="));
  assert.ok(e[1].url.startsWith("https://wa.me/18095550101?text="));
  assert.equal(e[0].url.split("?text=")[1], e[1].url.split("?text=")[1]);
});

const leer = (ruta: string) => readFileSync(new URL(`../src/${ruta}`, import.meta.url), "utf8");

test("conexión: se guardan saneados, se editan en las dos tarjetas y cada invitado ve un botón por número", () => {
  assert.match(leer("lib/acciones-invitacion.ts"), /sanearDestinatarios\(datos\.rsvp\.whatsappAdicionales, datos\.rsvp\.whatsapp\)/);
  const editor = leer("components/panel/EditorInvitacion.tsx");
  assert.equal((editor.match(/<NumerosDeConfirmacion/g) ?? []).length, 2);
  assert.match(leer("components/invitacion/base/Secciones.tsx"), /destinatarios=\{destinatarios\}/);
  assert.match(leer("components/invitacion/base/Piezas.tsx"), /lista\.map\(\(d, i\) =>/);
  assert.match(leer("components/invitacion/CodigoPropio.tsx"), /enlacesDeAvisoWhatsApp\(/);
});
