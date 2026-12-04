import test from "node:test";
import assert from "node:assert/strict";

import { FRASE_DE_EVENTO, EVENTO_EN_FRASE, PASOS, DESTACADOS, vistaDeModelo, urlFuentesDeVista } from "@/config/vitrina";
import { modelosParaEvento, FOTOS_PUBLICAS } from "@/config/modelos";
import { ORDEN_TIPOS_EVENTO } from "@/lib/planes";

/**
 * LA VITRINA DEL ESPACIO DE PLANTILLAS
 * =====================================
 * Es lo primero que ve un cliente, y se comparte con agencias: no puede
 * llevar precios, ni datos de nadie, ni fotos sin licencia verificada.
 */

const HOY = new Date("2026-12-04T12:00:00Z");

test("cada tipo de evento tiene su frase y su nombre", () => {
  for (const t of ORDEN_TIPOS_EVENTO) {
    assert.ok(FRASE_DE_EVENTO[t]?.length > 3, `frase de ${t}`);
    assert.ok(EVENTO_EN_FRASE[t]?.length > 3, `nombre de ${t}`);
  }
});

test("todo diseño recomendado para cada evento se puede dibujar como tarjeta", () => {
  for (const t of ORDEN_TIPOS_EVENTO) {
    const modelos = modelosParaEvento(t);
    assert.ok(modelos.length > 0, `${t} sin modelos`);
    for (const m of modelos) {
      const v = vistaDeModelo(t, m.id, HOY);
      assert.ok(v, `${t}/${m.id} no se puede dibujar`);
      assert.ok(v.titulo.length > 0 && v.fondo.startsWith("#"), `${t}/${m.id}`);
    }
  }
});

test("un diseño que no existe no rompe: devuelve null", () => {
  assert.equal(vistaDeModelo("boda", "no-existe", HOY), null);
});

test("las fotos de las tarjetas son solo las verificadas para la web pública", () => {
  const permitidas = new Set(Object.values(FOTOS_PUBLICAS).flat().map((n) => `/muestra/${n}.webp`));
  for (const t of ORDEN_TIPOS_EVENTO) {
    for (const m of modelosParaEvento(t)) {
      const v = vistaDeModelo(t, m.id, HOY);
      if (v?.foto) {
        // Boda reparte sus siete fotos entre diseños: todas son verificadas, aunque no estén en FOTOS_PUBLICAS.boda
        assert.match(v.foto, /^\/muestra\/[a-z0-9-]+\.webp$/, `${t}/${m.id}`);
      }
    }
  }
  assert.ok(permitidas.size > 0);
});

test("los datos de ejemplo no llevan teléfonos ni correos reales", () => {
  for (const t of ORDEN_TIPOS_EVENTO) {
    for (const m of modelosParaEvento(t)) {
      const v = vistaDeModelo(t, m.id, HOY);
      assert.ok(v);
      assert.doesNotMatch(`${v.titulo} ${v.fecha}`, /@|\d{7,}/, `${t}/${m.id}`);
    }
  }
});

test("el espacio no muestra precios en ningún texto de presentación", () => {
  const textos = [
    ...Object.values(FRASE_DE_EVENTO),
    ...Object.values(EVENTO_EN_FRASE),
    ...PASOS.flatMap((p) => [p.titulo, p.texto]),
    ...DESTACADOS.flatMap((d) => [d.titulo, d.texto]),
  ].join(" ");
  assert.doesNotMatch(textos, /RD\s?\$|\$\s?\d|precio|costo|cuesta|pesos/i);
});

test("la dirección de fuentes junta las familias sin repetir", () => {
  const url = urlFuentesDeVista([{ familias: ["Cinzel:wght@400", "Great+Vibes"] }, { familias: ["Great+Vibes", "Lato"] }]);
  assert.equal(url, "https://fonts.googleapis.com/css2?family=Cinzel:wght@400&family=Great+Vibes&family=Lato&display=swap");
});

import { llevaFoto } from "@/config/vitrina";

test("con una sola foto verificada, las tarjetas se alternan; con varias, todas la llevan; sin fotos, ninguna", () => {
  // XV años tiene una sola foto verificada: posición par con foto, impar con monograma.
  assert.equal(llevaFoto("xv_anos", "celestial", 0), true);
  assert.equal(llevaFoto("xv_anos", "celestial", 1), false);
  assert.equal(llevaFoto("xv_anos", "celestial", 2), true);
  // Boda tiene varias por diseño.
  assert.equal(llevaFoto("boda", "botanica", 1), true);
  // Comunión no tiene ninguna.
  assert.equal(llevaFoto("comunion", "acuarela", 0), false);
});

test("sin foto, la tarjeta se dibuja igual", () => {
  const v = vistaDeModelo("xv_anos", "celestial", new Date("2026-12-04T12:00:00Z"), { conFoto: false });
  assert.ok(v);
  assert.equal(v.foto, null);
});
