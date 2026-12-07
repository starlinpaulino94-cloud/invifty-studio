import test from "node:test";
import assert from "node:assert/strict";

import { planDeMuestraHtml, PLAN_DE_MUESTRA_COMPLETA } from "@/lib/plantillas-publicas";
import { contratoDePedido } from "@/lib/capacidades";
import { SECCIONES, seccionesDelPedido } from "@/lib/secciones";

test("la muestra en vivo de una plantilla, sin ?plan=, usa el plan más completo", () => {
  assert.equal(planDeMuestraHtml(undefined), PLAN_DE_MUESTRA_COMPLETA);
  assert.equal(planDeMuestraHtml(""), PLAN_DE_MUESTRA_COMPLETA);
  assert.equal(planDeMuestraHtml("inventado"), PLAN_DE_MUESTRA_COMPLETA);
});

test("con ?plan= se respeta el plan pedido", () => {
  assert.equal(planDeMuestraHtml("esencial"), "esencial");
  assert.equal(planDeMuestraHtml("popular"), "popular");
  assert.equal(planDeMuestraHtml("premium"), "premium");
});

test("el plan de la muestra completa incluye TODAS las secciones, así que no oculta ninguna de la plantilla", () => {
  const visibles = new Set(seccionesDelPedido(contratoDePedido({ plan: PLAN_DE_MUESTRA_COMPLETA })).map((s) => s.id));
  for (const s of SECCIONES) assert.ok(visibles.has(s.id), `la sección «${s.id}» quedaría oculta en la muestra`);
  // Con el plan más bajo sí faltaban: justo lo que el visitante veía antes.
  const basicas = new Set(seccionesDelPedido(contratoDePedido({ plan: "esencial" })).map((s) => s.id));
  assert.ok(basicas.size < visibles.size, "el plan Esencial debería traer menos secciones");
});
