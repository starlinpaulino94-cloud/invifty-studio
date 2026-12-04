import test from "node:test";
import assert from "node:assert/strict";

import { analizar } from "@/lib/plantilla-html";
import { cambioDeContenido, estadoDePlantilla, filtrarPlantillas, limpiarFicha, textoDeTipos } from "@/lib/plantillas-biblioteca";

/**
 * LA BIBLIOTECA DE PLANTILLAS HTML
 * =================================
 * El estado de una plantilla, lo que se acepta de su ficha, cuándo un cambio
 * le quita la aprobación pública y cómo se filtra la lista.
 */

const HTML = `<!doctype html><html><body style="background:#112233"><section><h1>Camila y Lucas</h1><p>Te esperamos</p></section></body></html>`;
const analisis = analizar(HTML);
const lista = { codigo_html: analisis.html, campos: analisis.campos, valores: {} };

/* ---------- Estado ---------- */

test("una plantilla sin código, o con código sin convertir, es un borrador", () => {
  assert.equal(estadoDePlantilla({ codigo_html: "", campos: [], valores: {} }), "borrador");
  assert.equal(estadoDePlantilla({ codigo_html: "   ", campos: [], valores: {} }), "borrador");
  assert.equal(estadoDePlantilla({ codigo_html: HTML, campos: [], valores: {} }), "borrador", "tiene código pero no se ha analizado");
  assert.equal(estadoDePlantilla({}), "borrador");
});

test("con código convertido en plantilla editable está lista", () => {
  assert.ok(analisis.campos.length > 0, "el HTML de prueba debe traer campos");
  assert.equal(estadoDePlantilla(lista), "lista");
});

test("campos dañados no la dejan «lista»: se trata como borrador, no revienta", () => {
  assert.equal(estadoDePlantilla({ codigo_html: HTML, campos: "basura", valores: 5 }), "borrador");
  assert.equal(estadoDePlantilla({ codigo_html: HTML, campos: null, valores: null }), "borrador");
});

/* ---------- La ficha ---------- */

test("la ficha se limpia: espacios, duplicados y tipos que no existen", () => {
  const r = limpiarFicha({ nombre: "  Boda   azul  ", descripcion: "  Elegante  ", tiposEvento: ["boda", "boda", "inventado", "xv_anos"] });
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.ficha.nombre, "Boda azul");
    assert.equal(r.ficha.descripcion, "Elegante");
    assert.deepEqual(r.ficha.tiposEvento, ["boda", "xv_anos"]);
  }
});

test("una descripción vacía queda en null, y sin tipos sirve para todos", () => {
  const r = limpiarFicha({ nombre: "Mi diseño", descripcion: "   ", tiposEvento: undefined });
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.ficha.descripcion, null);
    assert.deepEqual(r.ficha.tiposEvento, []);
  }
});

test("el nombre y la descripción respetan los límites de la base, con un mensaje que lo explica", () => {
  for (const nombre of ["", " a ", "x".repeat(81), undefined]) {
    const r = limpiarFicha({ nombre });
    assert.equal(r.ok, false, `«${String(nombre)}»`);
    if (!r.ok) assert.match(r.error, /entre 2 y 80/);
  }
  const larga = limpiarFicha({ nombre: "Ok", descripcion: "d".repeat(301) });
  assert.equal(larga.ok, false);
  assert.ok(limpiarFicha({ nombre: "Ok", descripcion: "d".repeat(300) }).ok);
});

/* ---------- Cuándo un cambio quita la aprobación pública ---------- */

test("cambiar el código, los campos o sus valores cuenta como cambio de contenido", () => {
  const igual = { codigo: lista.codigo_html, plantilla: { campos: analisis.campos, valores: {} } };
  assert.equal(cambioDeContenido(lista, igual), false);
  assert.equal(cambioDeContenido(lista, { ...igual, codigo: lista.codigo_html + "<!-- x -->" }), true, "el código");
  assert.equal(cambioDeContenido(lista, { ...igual, plantilla: { campos: analisis.campos, valores: { [analisis.campos[0]!.id]: "otro" } } }), true, "un valor");
  assert.equal(cambioDeContenido(lista, { ...igual, plantilla: { campos: analisis.campos.slice(1), valores: {} } }), true, "los campos");
  assert.equal(cambioDeContenido(lista, { ...igual, plantilla: undefined }), true, "quitarle la conversión");
});

/* ---------- La lista ---------- */

const plantillas = [
  { nombre: "Boda Azul Noche", descripcion: "Elegante y oscura", tiposEvento: ["boda", "aniversario"], estado: "lista" as const, demoPublica: true },
  { nombre: "XV Rosa", descripcion: null, tiposEvento: ["xv_anos"], estado: "lista" as const, demoPublica: false },
  { nombre: "Universal", descripcion: "Para cualquier ocasión", tiposEvento: [], estado: "borrador" as const, demoPublica: false },
];

test("se filtra por tipo de evento; una plantilla sin tipos sirve para todos y siempre sale", () => {
  assert.deepEqual(filtrarPlantillas(plantillas, { tipo: "boda" }).map((p) => p.nombre), ["Boda Azul Noche", "Universal"]);
  assert.deepEqual(filtrarPlantillas(plantillas, { tipo: "xv_anos" }).map((p) => p.nombre), ["XV Rosa", "Universal"]);
  assert.equal(filtrarPlantillas(plantillas, { tipo: "todos" }).length, 3);
  assert.equal(filtrarPlantillas(plantillas, {}).length, 3);
});

test("se filtra por estado: borradores, listas y publicadas", () => {
  assert.deepEqual(filtrarPlantillas(plantillas, { estado: "borrador" }).map((p) => p.nombre), ["Universal"]);
  assert.deepEqual(filtrarPlantillas(plantillas, { estado: "lista" }).map((p) => p.nombre), ["Boda Azul Noche", "XV Rosa"]);
  assert.deepEqual(filtrarPlantillas(plantillas, { estado: "publica" }).map((p) => p.nombre), ["Boda Azul Noche"]);
  assert.equal(filtrarPlantillas(plantillas, { estado: "todas" }).length, 3);
});

test("se busca por nombre o descripción, sin importar mayúsculas ni acentos", () => {
  assert.deepEqual(filtrarPlantillas(plantillas, { texto: "ELEGANTE" }).map((p) => p.nombre), ["Boda Azul Noche"]);
  assert.deepEqual(filtrarPlantillas(plantillas, { texto: "ocasion" }).map((p) => p.nombre), ["Universal"], "«ocasión» con acento");
  assert.deepEqual(filtrarPlantillas(plantillas, { texto: "xv" }).map((p) => p.nombre), ["XV Rosa"]);
  assert.equal(filtrarPlantillas(plantillas, { texto: "nada que coincida" }).length, 0);
  assert.equal(filtrarPlantillas(plantillas, { texto: "   " }).length, 3);
});

test("los filtros se combinan", () => {
  assert.deepEqual(filtrarPlantillas(plantillas, { tipo: "boda", estado: "lista", texto: "azul" }).map((p) => p.nombre), ["Boda Azul Noche"]);
});

test("los tipos se dicen en palabras, y sin tipos es «Todos los eventos»", () => {
  assert.equal(textoDeTipos(["boda", "xv_anos"]), "Boda · XV años");
  assert.equal(textoDeTipos([]), "Todos los eventos");
  assert.equal(textoDeTipos(["inventado"]), "Todos los eventos");
});
