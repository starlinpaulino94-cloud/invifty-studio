import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { puedeCorregirFormulario } from "@/lib/correccion-formulario";

test("se puede volver al formulario mientras la invitación se está haciendo", () => {
  for (const estado of ["formulario_completado", "en_diseno", "revision_cliente"]) {
    assert.equal(puedeCorregirFormulario(estado, null), true, estado);
  }
});

test("aprobada, entregada o cancelada ya no se reabre", () => {
  assert.equal(puedeCorregirFormulario("revision_cliente", "2026-12-01T00:00:00Z"), false);
  for (const estado of ["entregada", "activa", "vencida", "cancelado"]) {
    assert.equal(puedeCorregirFormulario(estado, null), false, estado);
  }
});

test("conexión: corregir no devuelve el formulario a «en progreso» ni cambia su primera fecha", () => {
  const api = readFileSync(new URL("../src/app/api/formulario/[token]/route.ts", import.meta.url), "utf8");
  assert.match(api, /correccion \? \{ respuestas \} : \{ respuestas, estado: "en_progreso" \}/);
  assert.match(api, /correccion && formulario\.fecha_completado \? \{\}/);
});
