import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { eventoDeMuestra, htmlDeMiniatura } from "@/lib/miniatura-plantilla";
import { analizar } from "@/lib/plantilla-html";

/**
 * LA PORTADA DE UNA PLANTILLA EN LA BIBLIOTECA
 * El diseño dibujado en pequeño con datos de ejemplo, para reconocerlo de un vistazo.
 */

const HTML = `<!DOCTYPE html><html><head><title>Mi diseño</title><style>body{background:#112233}h1{color:#ff8800}</style></head>
<body><h1>Gran concierto</h1><img src="{{PORTADA}}" alt="Anfitrión"><img src="{{MEDIO_0123456789ABCDEF}}" alt="Logo"></body></html>`;

function demo(tiposEvento: string[] = ["cumpleanos"]) {
  const a = analizar(HTML);
  return { codigoHtml: a.html, plantillaHtml: { campos: a.campos, valores: {} }, archivos: { "0123456789ABCDEF": "https://cdn.test/logo.png?token=1" }, tiposEvento };
}

test("eventoDeMuestra: el primer tipo válido de la plantilla, o boda", () => {
  assert.equal(eventoDeMuestra(["otro_raro", "cumpleanos", "boda"]), "cumpleanos");
  assert.equal(eventoDeMuestra([]), "boda");
  assert.equal(eventoDeMuestra(["no_existe"]), "boda");
});

test("htmlDeMiniatura: el diseño completo, sin marcadores sin resolver", () => {
  const html = htmlDeMiniatura(demo());
  assert.match(html, /<h1[^>]*>/);
  assert.ok(!/\{\{\s*(?:[CTILFS]_\d+|MEDIO_[0-9A-F]{16}|PORTADA|FOTO_\d+)/.test(html), "no queda ningún marcador sin resolver");
  assert.ok(html.includes("https://cdn.test/logo.png?token=1"), "los archivos del diseño salen con su dirección firmada");
  assert.match(html, /src="\/muestra\/[^"]+\.webp"/, "la foto de portada es una de muestra, no la de ningún cliente");
});

test("htmlDeMiniatura: los textos atados a datos toman el ejemplo del evento", () => {
  const a = analizar(`<html><body><h1>Camila & Lucas</h1><p>Sábado 14 de febrero</p></body></html>`, {
    datos: { titulo: "Camila & Lucas", fechaEvento: "2026-02-14", subtitulo: "", lugares: [], rsvp: { whatsapp: "", fechaLimite: "", acompanantes: true } } as never,
  });
  const html = htmlDeMiniatura({ codigoHtml: a.html, plantillaHtml: { campos: a.campos, valores: {} }, archivos: {}, tiposEvento: ["cumpleanos"] });
  assert.ok(!html.includes("{{"), "nada sin resolver");
});

test("htmlDeMiniatura: no revienta con código vacío o sin campos", () => {
  assert.equal(typeof htmlDeMiniatura({ codigoHtml: "", plantillaHtml: { campos: [], valores: {} }, archivos: {}, tiposEvento: [] }), "string");
});

const leer = (ruta: string) => readFileSync(new URL(`../src/${ruta}`, import.meta.url), "utf8");

test("conexión: la lista enseña la portada, aislada y solo cuando se ve; la acción exige permiso", () => {
  assert.match(leer("components/panel/ListaPlantillasHtml.tsx"), /<PortadaDePlantilla id=\{p\.id\} version=\{p\.actualizadoEn\}/);
  const comp = leer("components/panel/PortadaDePlantilla.tsx");
  assert.match(comp, /sandbox="allow-scripts"/);
  assert.ok(!/allow-same-origin/.test(comp), "el diseño no puede tocar la página");
  assert.match(comp, /IntersectionObserver/);
  assert.match(comp, /pointer-events-none/);
  const accion = leer("lib/acciones-plantillas-html.ts");
  assert.match(accion, /demoParaMiniatura[\s\S]*?exigirPermiso\(supabase, "editar_invitaciones"\)/);
});
