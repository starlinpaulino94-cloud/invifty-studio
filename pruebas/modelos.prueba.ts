import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import {
  FOTOS_PUBLICAS, datosDeModelo, esTipoDeEvento, fotosDeModelo, fotosPublicasUsadas, modelosParaEvento,
} from "@/config/modelos";
import { PLANTILLAS } from "@/config/plantillas";
import { ORDEN_TIPOS_EVENTO } from "@/lib/planes";
import type { Plan, TipoEvento } from "@/lib/tipos";

/**
 * EL CATÁLOGO PÚBLICO DE MODELOS
 * ===============================
 * Es una página pública que se manda a clientes. Dos cosas no se negocian:
 * no sale nada real, y no sale ninguna foto sin licencia verificada.
 */

const PLANES: Plan[] = ["esencial", "popular", "premium", "luxury"];
const HOY = new Date("2026-12-02T12:00:00Z");

/* ---------- Licencias de las fotos ---------- */

/** Las fotos con licencia verificada, tal como las lista docs/creditos-fotos-muestra.md. */
function fotosVerificadas(): Set<string> {
  const md = readFileSync(path.resolve(import.meta.dirname, "../docs/creditos-fotos-muestra.md"), "utf8");
  const verificadas = md.split("## Con licencia verificada")[1].split("## Origen no verificado")[0];
  return new Set([...verificadas.matchAll(/`([a-z0-9-]+)\.webp`/g)].map((m) => m[1]));
}

test("el catálogo público solo usa fotos con licencia verificada", () => {
  const ok = fotosVerificadas();
  assert.ok(ok.size >= 9, "el documento de créditos debe listar las verificadas");
  for (const foto of fotosPublicasUsadas()) {
    assert.ok(ok.has(foto), `«${foto}» no tiene licencia verificada: no puede salir en una página pública`);
  }
});

test("las fotos del catálogo existen en public/muestra", () => {
  for (const foto of fotosPublicasUsadas()) {
    assert.ok(existsSync(path.resolve(import.meta.dirname, `../public/muestra/${foto}.webp`)), foto);
  }
});

test("cada tipo de evento tiene su lista de fotos (aunque sea vacía)", () => {
  for (const t of ORDEN_TIPOS_EVENTO) assert.ok(Array.isArray(FOTOS_PUBLICAS[t]), t);
  assert.equal(fotosDeModelo("graduacion").length, 0, "no hay fotos verificadas de graduación: no se inventan");
  assert.ok(fotosDeModelo("boda", "botanica").length >= 2);
});

/* ---------- Nada real ---------- */

test("los datos de ejemplo son inventados: el teléfono es de la numeración ficticia", () => {
  for (const t of ORDEN_TIPOS_EVENTO) {
    const d = datosDeModelo(t, "editorial", "luxury", HOY);
    assert.equal(d.rsvp.whatsapp, "18095550100", t);
    assert.ok(!JSON.stringify(d).match(/\b809[2-9]\d{6}\b(?<!5550100)/), `${t}: parece un teléfono real`);
  }
});

/* ---------- Cada evento y cada plan ---------- */

test("todo tipo de evento tiene modelos, y todos existen", () => {
  const ids = new Set(PLANTILLAS.map((p) => p.id));
  for (const t of ORDEN_TIPOS_EVENTO) {
    const modelos = modelosParaEvento(t);
    assert.ok(modelos.length >= 5, `${t} tiene muy pocos modelos`);
    for (const m of modelos) assert.ok(ids.has(m.id), `${t}: ${m.id}`);
  }
});

test("la demo de cada evento llega completa: título, fecha futura, lugar y plantilla", () => {
  for (const t of ORDEN_TIPOS_EVENTO) {
    for (const m of modelosParaEvento(t)) {
      const d = datosDeModelo(t, m.id, "luxury", HOY);
      assert.ok(d.titulo.length > 1, `${t}/${m.id}`);
      assert.ok(d.fechaEvento > "2026-12-02", `${t}: la fecha de ejemplo ya pasó`);
      assert.ok(d.lugares.length >= 1, `${t}/${m.id}: sin lugar`);
      assert.equal(d.paleta, m.paletaSugerida, "la demo lleva la paleta del diseño");
      assert.equal(d.tipografia, m.tipografiaSugerida);
    }
  }
});

test("el plan elegido gobierna las secciones que enseña la demo", () => {
  for (const t of ORDEN_TIPOS_EVENTO) {
    const de = (p: Plan) => datosDeModelo(t, "editorial", p, HOY);
    const esencial = de("esencial"), popular = de("popular"), premium = de("premium");
    assert.equal(esencial.secciones.rsvp, false, `${t}: Esencial sin confirmación`);
    assert.equal(esencial.secciones.galeria, false);
    assert.equal(esencial.efectos?.sobre, false);
    assert.equal(popular.secciones.rsvp, true, `${t}: Popular con confirmación`);
    assert.equal(popular.secciones.historia, true);
    assert.equal(popular.secciones.padrinos, true);
    assert.equal(popular.secciones.notas, true);
    assert.equal(popular.efectos?.sobre, true);
    assert.equal(popular.secciones.cronograma, false, `${t}: el itinerario es de Premium`);
    assert.equal(premium.secciones.cronograma, true);
  }
});

test("la demo no enseña música ni video que no existen", () => {
  for (const t of ORDEN_TIPOS_EVENTO) {
    const d = datosDeModelo(t, "editorial", "luxury", HOY);
    assert.equal(d.efectos?.musica, false);
    assert.equal(d.efectos?.videoPortada, false);
  }
});

test("cada evento enseña su propio contenido, no el de otro", () => {
  const titulos = ORDEN_TIPOS_EVENTO.map((t) => datosDeModelo(t, "editorial", "luxury", HOY).titulo);
  assert.equal(new Set(titulos).size, ORDEN_TIPOS_EVENTO.length, titulos.join(" | "));
  assert.match(datosDeModelo("baby_shower", "acuarela", "premium", HOY).subtitulo, /Esperamos/);
  assert.match(datosDeModelo("graduacion", "editorial", "premium", HOY).subtitulo, /Medicina/);
});

test("esTipoDeEvento solo acepta los tipos reales", () => {
  assert.equal(esTipoDeEvento("boda"), true);
  assert.equal(esTipoDeEvento("xv_anos"), true);
  assert.equal(esTipoDeEvento("../../etc"), false);
  assert.equal(esTipoDeEvento(undefined), false);
});

test("los modelos recomendados para cada evento no se repiten", () => {
  for (const t of ORDEN_TIPOS_EVENTO as TipoEvento[]) {
    const ids = modelosParaEvento(t).map((m) => m.id);
    assert.equal(new Set(ids).size, ids.length, t);
  }
});
