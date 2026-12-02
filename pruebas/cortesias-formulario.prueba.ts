import test from "node:test";
import assert from "node:assert/strict";

import { bloquesNuevosPorCortesia } from "@/lib/cortesias-formulario";
import { contextoDePedido } from "@/config/formularios";
import type { Cortesia } from "@/lib/tipos";

/**
 * UNA CORTESÍA DESPUÉS DEL FORMULARIO
 * ====================================
 * Si el cliente ya completó su formulario y luego se le regala una sección,
 * el mismo enlace le pide SOLO lo de esa sección. El criterio es la fecha:
 * lo habilitado después de completar es lo nuevo.
 */

const COMPLETADO = "2026-12-01T12:00:00.000Z";

const cortesia = (seccion: string, en: string): Cortesia => ({
  seccion, origen: "regalo", monto: null, nota: "", por: "equipo@invifty.test", en,
});

const ctx = (cortesias: Cortesia[]) => contextoDePedido({ plan: "esencial", cortesias });

test("una cortesía dada después de completar pide solo sus preguntas", () => {
  const nuevos = bloquesNuevosPorCortesia("boda", ctx([cortesia("padrinos", "2026-12-02T10:00:00.000Z")]), COMPLETADO);
  assert.ok(nuevos.length >= 1, "la sección de padrinos trae preguntas");
  for (const b of nuevos) {
    assert.ok(b.requiere && "seccion" in b.requiere && b.requiere.seccion === "padrinos");
  }
  const ids = nuevos.flatMap((b) => b.preguntas.map((p) => p.id));
  assert.ok(ids.includes("personas_especiales"));
});

test("una cortesía dada antes de completar ya fue preguntada: no se vuelve a pedir", () => {
  const nuevos = bloquesNuevosPorCortesia("boda", ctx([cortesia("padrinos", "2026-11-30T10:00:00.000Z")]), COMPLETADO);
  assert.deepEqual(nuevos, []);
});

test("sin fecha de completado (formulario sin terminar) no hay ampliación: se pregunta completo", () => {
  assert.deepEqual(bloquesNuevosPorCortesia("boda", ctx([cortesia("padrinos", "2026-12-02T10:00:00.000Z")]), null), []);
  assert.deepEqual(bloquesNuevosPorCortesia("boda", ctx([cortesia("padrinos", "2026-12-02T10:00:00.000Z")]), undefined), []);
  assert.deepEqual(bloquesNuevosPorCortesia("boda", ctx([cortesia("padrinos", "2026-12-02T10:00:00.000Z")]), "no es fecha"), []);
});

test("sin cortesías no hay nada nuevo, y quitar la cortesía vacía la ampliación", () => {
  assert.deepEqual(bloquesNuevosPorCortesia("boda", ctx([]), COMPLETADO), []);
});

test("varias cortesías nuevas piden cada una lo suyo, y solo las nuevas", () => {
  const nuevos = bloquesNuevosPorCortesia(
    "boda",
    ctx([
      cortesia("padrinos", "2026-12-02T10:00:00.000Z"),
      cortesia("regalos", "2026-12-03T10:00:00.000Z"),
      cortesia("cronograma", "2026-11-20T10:00:00.000Z"), // anterior: ya se preguntó
    ]),
    COMPLETADO
  );
  const secciones = new Set(nuevos.map((b) => (b.requiere as { seccion: string }).seccion));
  assert.deepEqual([...secciones].sort(), ["padrinos", "regalos"]);
});
