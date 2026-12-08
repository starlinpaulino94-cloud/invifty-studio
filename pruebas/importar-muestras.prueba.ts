import test from "node:test";
import assert from "node:assert/strict";

import { MUESTRAS_DE_LA_WEB } from "@/config/plantillas-web/index";
import { prepararMuestra } from "@/lib/importar-muestras";
import { limpiarFicha } from "@/lib/plantillas-biblioteca";
import { aplicarCampos, esPlantillaHtml, sanearPlantillaHtml } from "@/lib/plantilla-html";
import { errorDePesoCodigo } from "@/lib/codigo";

// Las que todas traen (el itinerario, la vestimenta y los regalos dependen del plan y del tipo de evento).
const SECCIONES_BASE = ["portada", "cuenta_regresiva", "historia", "detalles", "padrinos", "galeria", "notas", "rsvp", "mensaje_final"];

test("están las 12 muestras de la web, con nombre único y ficha válida", () => {
  assert.equal(MUESTRAS_DE_LA_WEB.length, 12);
  const nombres = MUESTRAS_DE_LA_WEB.map((m) => m.nombre.toLowerCase());
  assert.equal(new Set(nombres).size, nombres.length, "hay nombres repetidos");
  assert.equal(new Set(MUESTRAS_DE_LA_WEB.map((m) => m.slug)).size, 12);
  for (const m of MUESTRAS_DE_LA_WEB) {
    const f = limpiarFicha({ nombre: m.nombre, descripcion: m.descripcion, tiposEvento: m.tiposEvento });
    assert.ok(f.ok, `${m.slug}: ${f.ok ? "" : f.error}`);
  }
});

for (const m of MUESTRAS_DE_LA_WEB) {
  test(`«${m.nombre}» se convierte en una plantilla editable completa`, async () => {
    const original = await m.cargar();
    assert.equal(errorDePesoCodigo(original, { contandoMedios: true }), null, "pasa el tope de peso");

    const prep = prepararMuestra(original);
    assert.ok(prep.ok, prep.ok ? "" : prep.error);
    if (!prep.ok) return;

    const pl = sanearPlantillaHtml({ campos: prep.campos, valores: {} });
    assert.ok(esPlantillaHtml(pl), "tiene campos editables");
    const tipos = new Set(pl!.campos.map((c) => c.tipo));
    for (const t of ["color", "texto", "imagen", "fuente", "seccion"] as const) assert.ok(tipos.has(t), `sin campos de tipo ${t}`);

    // Con los valores originales vuelve a verse el diseño: todas sus secciones.
    const visto = aplicarCampos(prep.html, pl, undefined, { seccionDisponible: () => true });
    const ids = [...visto.matchAll(/data-seccion="([a-z_]+)"/g)].map((x) => x[1]);
    for (const base of SECCIONES_BASE) assert.ok(ids.includes(base), `perdió la sección ${base}`);
    // Y no pierde ninguna de las que tenía el diseño original.
    const originales = [...original.matchAll(/data-seccion="([a-z_]+)"/g)].map((x) => x[1]);
    assert.deepEqual(ids, originales, "las secciones cambiaron al convertir");
    assert.equal(ids[0], "portada");
    assert.equal(ids[ids.length - 1], "mensaje_final");
  });

  test(`«${m.nombre}» es autocontenida y no arrastra nada de la web`, async () => {
    const html = await m.cargar();
    assert.doesNotMatch(html, /<script[^>]+\bsrc=/i, "carga scripts externos");
    assert.doesNotMatch(html, /Volver a Invifty|M[uú]sica de fondo|cotizar este dise/i, "arrastra elementos de la web");
    // La confirmación habla con Studio y el menú/cuenta regresiva traen su guion.
    assert.match(html, /<form[^>]*data-invifty-rsvp/, "la confirmación no está conectada a Studio");
    assert.match(html, /name="nombre"/);
    assert.match(html, /name="asiste"/);
    assert.match(html, /data-cuenta="d"/, "sin cuenta regresiva");
    assert.match(html, /<script>[\s\S]*pintar[\s\S]*<\/script>/, "sin guion de la plantilla");
  });
}
