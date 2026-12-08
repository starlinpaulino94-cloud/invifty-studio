import test from "node:test";
import assert from "node:assert/strict";

import {
  TOKEN_DE_ENLACE, enlaceDeWhatsApp, esTokenDeEnlace, estaVigente, limpiarEnlace, mensajeParaEnviar, ordenarEnlaces,
  textoDeAperturas, tokenDesdeBytes, urlDeEnlacePrivado, urlPublicaDePlantilla, type EnlaceFila,
} from "@/lib/enlaces-plantilla";

const UUID = "7db08cb6-ad85-4bed-a91b-043afbc31d27";

test("token: 24 bytes dan 32 caracteres url-safe que cumplen la regla de la base", () => {
  const t = tokenDesdeBytes(new Uint8Array(24).fill(255)); // el peor caso para + y /
  assert.equal(t.length, 32);
  assert.match(t, TOKEN_DE_ENLACE);
  assert.ok(!/[+/=]/.test(t));
  for (let i = 0; i < 50; i++) {
    const bytes = new Uint8Array(24).map(() => Math.floor(Math.random() * 256));
    assert.ok(esTokenDeEnlace(tokenDesdeBytes(bytes)));
  }
});

test("token: bytes distintos dan tokens distintos y el mismo da el mismo", () => {
  const a = tokenDesdeBytes(new Uint8Array(24).fill(1));
  const b = tokenDesdeBytes(new Uint8Array(24).fill(2));
  assert.notEqual(a, b);
  assert.equal(a, tokenDesdeBytes(new Uint8Array(24).fill(1)));
  assert.throws(() => tokenDesdeBytes(new Uint8Array(10)));
});

test("token: solo vale el que tiene la forma exacta", () => {
  assert.equal(esTokenDeEnlace("a".repeat(32)), true);
  assert.equal(esTokenDeEnlace("a".repeat(31)), false);
  assert.equal(esTokenDeEnlace("a".repeat(33)), false);
  assert.equal(esTokenDeEnlace("a".repeat(31) + "/"), false);
  assert.equal(esTokenDeEnlace("../" + "a".repeat(29)), false);
  assert.equal(esTokenDeEnlace(undefined), false);
  assert.equal(esTokenDeEnlace(42), false);
});

test("enlace privado: se arma con la base sin barra final", () => {
  const t = "a".repeat(32);
  assert.equal(urlDeEnlacePrivado("https://invifty.com", t), `https://invifty.com/modelos/v/${t}`);
  assert.equal(urlDeEnlacePrivado("https://invifty.com///", t), `https://invifty.com/modelos/v/${t}`);
  assert.equal(urlDeEnlacePrivado("https://invifty.com", t, { plan: "luxury" }), `https://invifty.com/modelos/v/${t}?plan=luxury`);
});

test("enlace público: lleva evento y agencia solo si son válidos", () => {
  assert.equal(urlPublicaDePlantilla("https://invifty.com", UUID), `https://invifty.com/modelos/a/${UUID}`);
  assert.equal(
    urlPublicaDePlantilla("https://invifty.com", UUID, { evento: "xv_anos", agencia: "eventos-soleil" }),
    `https://invifty.com/modelos/a/${UUID}?evento=xv_anos&ag=eventos-soleil`
  );
  // Un evento inventado o un código de agencia mal formado se ignoran: el enlace sigue funcionando.
  assert.equal(urlPublicaDePlantilla("https://invifty.com", UUID, { evento: "fiesta_rara", agencia: "NO ES CODIGO!" }), `https://invifty.com/modelos/a/${UUID}`);
  assert.equal(urlPublicaDePlantilla("https://invifty.com", UUID, { evento: null, agencia: null }), `https://invifty.com/modelos/a/${UUID}`);
});

test("mensaje: saluda por el nombre si lo hay y trae el enlace", () => {
  const url = "https://invifty.com/modelos/v/x";
  assert.equal(mensajeParaEnviar("mis vx rosa", url), `Hola, te comparto el diseño «mis vx rosa» para que lo veas:\n${url}`);
  assert.match(mensajeParaEnviar("mis vx rosa", url, "  Marta "), /^Hola Marta, /);
  assert.match(mensajeParaEnviar("mis vx rosa", url, "   "), /^Hola, /);
});

test("whatsapp: el texto va codificado y se puede leer de vuelta", () => {
  const texto = mensajeParaEnviar("Boda & más", "https://invifty.com/modelos/a/x?evento=boda&ag=a-b");
  const enlace = enlaceDeWhatsApp(texto);
  assert.ok(enlace.startsWith("https://wa.me/?text="));
  assert.equal(decodeURIComponent(enlace.slice("https://wa.me/?text=".length)), texto);
  assert.ok(!enlace.includes(" ") && !enlace.includes("\n"));
});

test("limpiar: pide para quién es, y valida agencia y evento", () => {
  assert.equal(limpiarEnlace({}).ok, false);
  assert.equal(limpiarEnlace({ etiqueta: "A" }).ok, false);
  assert.equal(limpiarEnlace({ etiqueta: "Eventos Soleil", agencia_id: "no-es-uuid" }).ok, false);
  assert.equal(limpiarEnlace({ etiqueta: "Eventos Soleil", evento: "fiesta_rara" }).ok, false);
  const r = limpiarEnlace({ etiqueta: "  Eventos   Soleil ", agencia_id: UUID, evento: "xv_anos" });
  assert.ok(r.ok);
  assert.deepEqual(r.ok && r.enlace, { etiqueta: "Eventos Soleil", agencia_id: UUID, evento: "xv_anos" });
  const sinOpcionales = limpiarEnlace({ etiqueta: "Marta" });
  assert.deepEqual(sinOpcionales.ok && sinOpcionales.enlace, { etiqueta: "Marta", agencia_id: null, evento: null });
  const larga = limpiarEnlace({ etiqueta: "E".repeat(200) });
  assert.equal(larga.ok && larga.enlace.etiqueta.length, 80);
});

test("aperturas: texto claro, sin números raros", () => {
  assert.equal(textoDeAperturas(0), "Sin abrir");
  assert.equal(textoDeAperturas(-3), "Sin abrir");
  assert.equal(textoDeAperturas(NaN), "Sin abrir");
  assert.equal(textoDeAperturas(1), "Abierto 1 vez");
  assert.equal(textoDeAperturas(7), "Abierto 7 veces");
});

test("orden: vigentes primero, el más nuevo arriba; los revocados al final", () => {
  const e = (id: string, creado: string, revocado: string | null = null): EnlaceFila => ({
    id, token: "t", etiqueta: id, agencia_id: null, evento: null, creado_en: creado, revocado_en: revocado,
    vistas: 0, primera_vista_en: null, ultima_vista_en: null,
  });
  const r = ordenarEnlaces([e("viejo", "2026-12-01T00:00:00Z"), e("revocado", "2026-12-09T00:00:00Z", "2026-12-09T01:00:00Z"), e("nuevo", "2026-12-05T00:00:00Z")]);
  assert.deepEqual(r.map((x) => x.id), ["nuevo", "viejo", "revocado"]);
  assert.equal(estaVigente(e("a", "x")), true);
  assert.equal(estaVigente(e("a", "x", "2026-12-09T01:00:00Z")), false);
});
