import test from "node:test";
import assert from "node:assert/strict";

import { mensajeLimiteFotos, textoFotosIncluidas } from "@/lib/limite-fotos";

test("el aviso de límite habla de «una sola imagen» en Esencial y de la cantidad en los demás", () => {
  assert.match(mensajeLimiteFotos(1), /una sola imagen/i);
  assert.match(mensajeLimiteFotos(5), /hasta 5 fotos/);
  assert.match(mensajeLimiteFotos(10), /hasta 10 fotos/);
});

test("el portal dice lo que incluye el plan, y nada si no hay límite", () => {
  assert.equal(textoFotosIncluidas(1), "Incluye una imagen principal.");
  assert.equal(textoFotosIncluidas(5), "Incluye hasta 5 fotos.");
  assert.equal(textoFotosIncluidas(10), "Incluye hasta 10 fotos.");
  assert.equal(textoFotosIncluidas(Infinity), null);
  assert.equal(textoFotosIncluidas(0), null);
});

/* ---------- El aviso del editor ---------- */

import { avisoDeTopeDeFotos } from "@/lib/limite-fotos";
import { readFileSync } from "node:fs";

test("avisoDeTopeDeFotos: dice lo que incluye el plan y cuántas fotos hay", () => {
  assert.deepEqual(avisoDeTopeDeFotos("Esencial", 1, 1), { supera: false, texto: "Plan Esencial: incluye una imagen principal. Hay 1 foto." });
  assert.deepEqual(avisoDeTopeDeFotos("Popular", 5, 3), { supera: false, texto: "Plan Popular: incluye hasta 5 fotos. Hay 3 fotos." });
  assert.equal(avisoDeTopeDeFotos("Premium", 10, 10)?.supera, false, "justo en el tope no es pasarse");
  assert.equal(avisoDeTopeDeFotos("Popular", 5, 0)?.texto, "Plan Popular: incluye hasta 5 fotos. Hay 0 fotos.");
});

test("avisoDeTopeDeFotos: avisa cuando hay más de las que incluye el plan", () => {
  const a = avisoDeTopeDeFotos("Popular", 5, 8)!;
  assert.equal(a.supera, true);
  assert.match(a.texto, /Hay 8 fotos/);
  assert.match(a.texto, /más de lo que incluye el plan/);
  assert.equal(avisoDeTopeDeFotos("Esencial", 1, 2)?.supera, true);
  // Un contrato viejo sin fotos (Esencial de antes) con fotos subidas.
  const sin = avisoDeTopeDeFotos("Esencial", 0, 2)!;
  assert.equal(sin.supera, true);
  assert.match(sin.texto, /no incluye fotos/);
  assert.equal(avisoDeTopeDeFotos("Esencial", 0, 0)?.supera, false);
});

test("avisoDeTopeDeFotos: sin tope (Luxury o contrato sin límite) no hay aviso", () => {
  assert.equal(avisoDeTopeDeFotos("Luxury", Infinity, 40), null);
});

test("conexión: el editor muestra el aviso con el contrato del pedido y sin contar videos", () => {
  const editor = readFileSync(new URL("../src/components/panel/EditorInvitacion.tsx", import.meta.url), "utf8");
  assert.match(editor, /avisoDeTopeDeFotos\(\s*CATALOGO\[contrato\.plan\]\.nombre,\s*contrato\.limiteFotos,\s*fotos\.filter\(\(f\) => !esVideo\(f\.nombre\)\)\.length/);
});
