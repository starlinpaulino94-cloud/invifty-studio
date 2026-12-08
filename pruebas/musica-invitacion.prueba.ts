import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { esMarcadorDeMedio, resolverMarcadorDeMedio } from "@/lib/codigo-medios";
import { inyectarMusica, tieneMusicaPropia } from "@/lib/codigo";

/**
 * LA CANCIÓN SUBIDA DESDE LA COMPUTADORA
 * ======================================
 * La canción de una invitación (de plantilla o de código propio) se aloja aparte y en
 * `datos.musicaUrl` queda su marcador `{{MEDIO_…}}`; al dibujar se cambia por la dirección real.
 */

const ID = "0123456789ABCDEF";
const MARCADOR = `{{MEDIO_${ID}}}`;

test("esMarcadorDeMedio: solo un marcador completo, nada más", () => {
  assert.equal(esMarcadorDeMedio(MARCADOR), true);
  assert.equal(esMarcadorDeMedio(`  {{ MEDIO_${ID} }}  `), true);
  for (const no of ["", undefined, null, 5, "https://x.com/a.mp3", `x ${MARCADOR}`, "{{MEDIO_ABC}}", "{{MEDIO_0123456789abcdef}}"]) {
    assert.equal(esMarcadorDeMedio(no), false, String(no));
  }
});

test("resolverMarcadorDeMedio: marcador → dirección firmada; enlace → igual; sin archivo → vacío", () => {
  const archivos = { [ID]: "https://cdn.test/firmada?token=1" };
  assert.equal(resolverMarcadorDeMedio(MARCADOR, archivos), "https://cdn.test/firmada?token=1");
  assert.equal(resolverMarcadorDeMedio("https://x.com/a.mp3", archivos), "https://x.com/a.mp3");
  // Un archivo que ya no existe no debe intentar sonar como si «{{MEDIO_…}}» fuera un enlace.
  assert.equal(resolverMarcadorDeMedio(MARCADOR, {}), "");
  assert.equal(resolverMarcadorDeMedio(MARCADOR, undefined), "");
  assert.equal(resolverMarcadorDeMedio(undefined, archivos), "");
  assert.equal(resolverMarcadorDeMedio("", archivos), "");
});

test("tieneMusicaPropia: detecta el gancho __xvMusica", () => {
  assert.equal(tieneMusicaPropia('<script>__xvMusica("{{MEDIO_0123456789ABCDEF}}")</script>'), true);
  assert.equal(tieneMusicaPropia("<body>sin música</body>"), false);
});

test("inyectarMusica: añade el botón antes de </body>", () => {
  const r = inyectarMusica("<html><body><h1>Hola</h1></body></html>", "https://cdn.test/c.mp3");
  assert.match(r, /new Audio\(URL_MUSICA\)/);
  assert.match(r, /"https:\/\/cdn\.test\/c\.mp3"/);
  assert.ok(r.indexOf("<script>") < r.indexOf("</body>"));
  assert.ok(r.endsWith("</body></html>"));
});

test("inyectarMusica: sin </body> lo añade al final; un $ en la dirección no rompe el reemplazo", () => {
  assert.match(inyectarMusica("<h1>Hola</h1>", "https://cdn.test/c.mp3"), /<h1>Hola<\/h1><script>/);
  const r = inyectarMusica("<body></body>", "https://cdn.test/a$&b.mp3");
  assert.match(r, /a\$&b\.mp3/);
});

test("inyectarMusica: no duplica si el diseño ya trae su música", () => {
  const propio = '<body><script>__xvMusica("{{MEDIO_0123456789ABCDEF}}")</script></body>';
  assert.equal(inyectarMusica(propio, "https://cdn.test/c.mp3"), propio);
});

test("inyectarMusica: ignora direcciones que no son http(s) y HTML vacío", () => {
  const html = "<body></body>";
  for (const url of ["", "javascript:alert(1)", "data:audio/mp3;base64,AAAA", "{{MEDIO_0123456789ABCDEF}}", "//x.com/a.mp3"]) {
    assert.equal(inyectarMusica(html, url), html, url);
  }
  assert.equal(inyectarMusica("   ", "https://cdn.test/c.mp3"), "   ");
});

test("inyectarMusica: una dirección con </script> no cierra la etiqueta antes de tiempo", () => {
  const r = inyectarMusica("<body></body>", "https://x.com/a</script><img src=x onerror=alert(1)>.mp3");
  assert.equal((r.match(/<\/script>/g) ?? []).length, 1);
  assert.match(r, /\\u003c\/script>/);
});

// Comprobaciones de que todo está conectado (el render real depende del navegador y de la base).
const leer = (ruta: string) => readFileSync(new URL(`../src/${ruta}`, import.meta.url), "utf8");

test("conexión: la página pública resuelve la canción para invitaciones normales y de código", () => {
  const publicada = leer("components/invitacion/Publicada.tsx");
  assert.match(publicada, /esMarcadorDeMedio\(datos\.musicaUrl\)/);
  assert.match(publicada, /resolverMarcadorDeMedio\(datos\.musicaUrl, archivosCodigo\)/);
  assert.equal((publicada.match(/datos=\{datosVisibles\}/g) ?? []).length, 2);
});

test("conexión: panel, vista previa y código propio usan la misma resolución", () => {
  assert.match(leer("app/panel/invitaciones/[id]/page.tsx"), /esMarcadorDeMedio\(invitacion\.datos\?\.musicaUrl\)/);
  assert.match(leer("components/panel/VistaPreviaEnVivo.tsx"), /resolverMarcadorDeMedio\(datosBase\.musicaUrl/);
  const codigo = leer("components/invitacion/CodigoPropio.tsx");
  assert.match(codigo, /inyectarMusica\(base, direccionMusica\)/);
  assert.match(codigo, /datos\.efectos\?\.musica/);
});

test("conexión: el editor ofrece subir la canción en los dos modos", () => {
  const editor = leer("components/panel/EditorInvitacion.tsx");
  assert.match(editor, /<MusicaDeLaInvitacion/);
  assert.match(editor, /<PanelMusicaPlantilla/);
  assert.match(editor, /puedeEncender\("musica", true\)/);
});
