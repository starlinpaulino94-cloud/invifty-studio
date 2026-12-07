import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import { URL_PRIVACIDAD, URL_TERMINOS } from "@/config/contacto";

const raiz = path.resolve(import.meta.dirname, "..");
const fuente = (ruta: string) => readFileSync(path.join(raiz, ruta), "utf8");

test("los textos legales apuntan a las páginas reales de la web de Invifty", () => {
  assert.equal(URL_PRIVACIDAD, "https://invifty.com/privacidad");
  assert.equal(URL_TERMINOS, "https://invifty.com/terminos");
});

test("toda pantalla de Studio donde se entregan datos personales enlaza a la política de privacidad", () => {
  // formulario del cliente, /empezar, entrada al portal: el componente compartido.
  for (const ruta of [
    "src/components/formulario/Asistente.tsx",
    "src/components/empezar/DatosDeContacto.tsx",
    "src/app/portal/entrar/page.tsx",
  ]) {
    assert.match(fuente(ruta), /<EnlacesLegales\b/, `${ruta} perdió el enlace a la privacidad y los términos`);
  }
  // confirmación de asistencia de los invitados (datos de terceros).
  assert.match(fuente("src/components/invitacion/base/Piezas.tsx"), /URL_PRIVACIDAD/, "el RSVP de invitados perdió el enlace a la privacidad");
});

test("el componente de enlaces trae privacidad y términos, y abre en pestaña nueva sin filtrar el origen", () => {
  const src = fuente("src/components/EnlacesLegales.tsx");
  assert.match(src, /URL_PRIVACIDAD/);
  assert.match(src, /URL_TERMINOS/);
  assert.match(src, /rel="noopener noreferrer"/);
});
