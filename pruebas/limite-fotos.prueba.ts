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
