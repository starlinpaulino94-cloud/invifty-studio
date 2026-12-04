import test from "node:test";
import assert from "node:assert/strict";

import {
  CANALES, NOMBRE_CANAL, VENTANA_DIAS, esCanal, limpiarUtm, utmDeParametros, plataformaDeUtm,
  canalDeEntrada, etiquetaDeCanal, toqueDeParametros, serializarToque, leerToque,
  resolverConflicto, validarCorreccion, type EntradaDeCanal,
} from "@/lib/canales";

/**
 * CANALES — DE DÓNDE VIENE CADA CLIENTE
 * ======================================
 * Lo que se cuida: que cada entrada caiga en el canal que dicen las reglas
 * de la tarjeta 0.2, que el primer contacto gane durante 30 días, y que
 * NADA de lo que controla el cliente (cookie, parámetros) lance o falsee.
 */

const AHORA = Date.UTC(2026, 11, 4, 12, 0, 0);
const DIA = 24 * 60 * 60 * 1000;
const luna = { id: "ag-luna", codigo: "eventos-luna" };

const entrada = (e: Partial<EntradaDeCanal> = {}): EntradaDeCanal => ({ sinSenal: "directo", ...e });

/* ---------- catálogo ---------- */

test("hay seis canales y cada uno tiene nombre para mostrar", () => {
  assert.deepEqual([...CANALES], ["agencia", "anuncio", "web", "referido", "directo", "sin_clasificar"]);
  for (const c of CANALES) assert.ok(NOMBRE_CANAL[c].length > 0, c);
  assert.equal(esCanal("agencia"), true);
  assert.equal(esCanal("facebook"), false);
  assert.equal(esCanal(null), false);
  assert.equal(esCanal(7), false);
});

/* ---------- UTM ---------- */

test("limpiarUtm: solo las cinco llaves, en minúsculas y sin espacios sobrantes", () => {
  assert.deepEqual(
    limpiarUtm({ source: " Instagram ", medium: "CPC", campaign: "Bodas   Dic", content: "v1", term: "x", otra: "no" }),
    { source: "instagram", medium: "cpc", campaign: "bodas dic", content: "v1", term: "x" }
  );
});

test("limpiarUtm: basura no lanza y devuelve vacío", () => {
  for (const basura of [null, undefined, 5, "texto", [], [1, 2], true, () => 1]) {
    assert.deepEqual(limpiarUtm(basura), {});
  }
  assert.deepEqual(limpiarUtm({ source: 42, medium: {}, campaign: ["a"], content: "", term: "   " }), {});
});

test("limpiarUtm: corta el texto largo", () => {
  const largo = "a".repeat(500);
  assert.equal(limpiarUtm({ source: largo }).source.length, 120);
});

test("utmDeParametros lee utm_* de una URL", () => {
  const p = new URLSearchParams("utm_source=Facebook&utm_medium=paid_social&utm_campaign=bodas26&x=1");
  assert.deepEqual(utmDeParametros(p), { source: "facebook", medium: "paid_social", campaign: "bodas26" });
});

test("plataformaDeUtm reconoce alias y deja pasar las desconocidas", () => {
  assert.equal(plataformaDeUtm({ source: "fb" }), "facebook");
  assert.equal(plataformaDeUtm({ source: "IG" }), "instagram");
  assert.equal(plataformaDeUtm({ source: "Meta" }), "facebook");
  assert.equal(plataformaDeUtm({ source: "tik-tok" }), "tiktok");
  assert.equal(plataformaDeUtm({ source: "revista" }), "revista");
  assert.equal(plataformaDeUtm({}), null);
});

/* ---------- canalDeEntrada ---------- */

test("agencia activa: canal agencia, con su código y su id", () => {
  assert.deepEqual(canalDeEntrada(entrada({ agencia: luna })), {
    canal: "agencia", detalle: "eventos-luna", agenciaId: "ag-luna", utm: {},
  });
});

test("agencia pausada o inexistente: quien llama pasa null y el cliente entra por el canal sin ella", () => {
  const r = canalDeEntrada(entrada({ agencia: null }));
  assert.equal(r.canal, "directo");
  assert.equal(r.agenciaId, null);
});

test("la agencia manda sobre un UTM de anuncio (primer enlace de la agencia)", () => {
  const r = canalDeEntrada(entrada({ agencia: luna, utm: { source: "instagram", medium: "cpc" } }));
  assert.equal(r.canal, "agencia");
  // El UTM se conserva aparte: es información, no cambia el canal.
  assert.equal(r.utm.medium, "cpc");
});

test("anuncio con campaña: plataforma · campaña", () => {
  const r = canalDeEntrada(entrada({ utm: { source: "instagram", medium: "paid_social", campaign: "Bodas26" } }));
  assert.equal(r.canal, "anuncio");
  assert.equal(r.detalle, "instagram · bodas26");
});

test("anuncio sin campaña: solo la plataforma", () => {
  const r = canalDeEntrada(entrada({ utm: { source: "fb", medium: "cpc" } }));
  assert.equal(r.canal, "anuncio");
  assert.equal(r.detalle, "facebook");
});

test("anuncio sin plataforma reconocible ni campaña: canal anuncio, detalle vacío", () => {
  const r = canalDeEntrada(entrada({ utm: { medium: "cpc" } }));
  assert.equal(r.canal, "anuncio");
  assert.equal(r.detalle, null);
});

test("un UTM orgánico NO es anuncio: respeta el canal por defecto y deja el origen como detalle", () => {
  const r = canalDeEntrada(entrada({ utm: { source: "instagram", medium: "bio" } }));
  assert.equal(r.canal, "directo");
  assert.equal(r.detalle, "instagram");
  const web = canalDeEntrada(entrada({ sinSenal: "web", utm: { source: "newsletter", medium: "email" } }));
  assert.equal(web.canal, "web");
});

test("referido: por el UTM o porque se sabe quién refirió", () => {
  assert.equal(canalDeEntrada(entrada({ utm: { medium: "referral" } })).canal, "referido");
  assert.equal(canalDeEntrada(entrada({ utm: { source: "referido" } })).canal, "referido");
  const r = canalDeEntrada(entrada({ referido: "  María Pérez " }));
  assert.equal(r.canal, "referido");
  assert.equal(r.detalle, "María Pérez");
});

test("sin ninguna señal: directo en el espacio de plantillas, web en el formulario de contacto", () => {
  assert.equal(canalDeEntrada(entrada()).canal, "directo");
  assert.equal(canalDeEntrada({ sinSenal: "web" }).canal, "web");
});

test("el canal elegido por una persona manda sobre todo", () => {
  const r = canalDeEntrada(entrada({
    agencia: luna, utm: { medium: "cpc", source: "ig" },
    manual: { canal: "referido", detalle: "primo del novio" },
  }));
  assert.equal(r.canal, "referido");
  assert.equal(r.detalle, "primo del novio");
  assert.equal(r.agenciaId, null);
});

test("manual con canal agencia usa la agencia comprobada; sin ella no inventa un id", () => {
  const con = canalDeEntrada(entrada({ manual: { canal: "agencia", agencia: luna } }));
  assert.deepEqual([con.canal, con.detalle, con.agenciaId], ["agencia", "eventos-luna", "ag-luna"]);
  const sin = canalDeEntrada(entrada({ manual: { canal: "agencia", detalle: "otra" } }));
  assert.equal(sin.agenciaId, null);
});

test("un canal manual inválido se ignora y se clasifica normal", () => {
  const r = canalDeEntrada(entrada({ manual: { canal: "tiktok" as never } }));
  assert.equal(r.canal, "directo");
});

test("entradas hostiles nunca lanzan", () => {
  const hostiles: unknown[] = [null, undefined, 1, "x", [], {}, { source: { a: 1 } }, "<script>"];
  for (const utm of hostiles) {
    assert.doesNotThrow(() => canalDeEntrada({ sinSenal: "directo", utm }));
  }
  assert.doesNotThrow(() => canalDeEntrada({ sinSenal: "directo", referido: 5 }));
});

test("el detalle nunca pasa de 120 caracteres", () => {
  const r = canalDeEntrada(entrada({ referido: "x".repeat(500) }));
  assert.ok((r.detalle ?? "").length <= 120);
});

test("etiquetaDeCanal arma el texto de pantallas y reportes", () => {
  assert.equal(etiquetaDeCanal("agencia", "eventos-luna"), "Agencia · eventos-luna");
  assert.equal(etiquetaDeCanal("web"), "Página web");
  assert.equal(etiquetaDeCanal("raro", "algo"), "Sin clasificar · algo");
  assert.equal(etiquetaDeCanal(null), "Sin clasificar");
});

/* ---------- primer contacto ---------- */

test("toqueDeParametros: agencia y UTM del enlace; sin nada, null", () => {
  const raro = toqueDeParametros(new URLSearchParams("ag=../../etc&utm_source=ig"), AHORA);
  assert.equal(raro?.ag, null, "un código que no es un código no atribuye a nadie");
  assert.deepEqual(raro?.utm, { source: "ig" });
  const may = toqueDeParametros(new URLSearchParams("ag=Eventos-Luna"), AHORA);
  assert.equal(may?.ag, "eventos-luna", "las mayúsculas se normalizan");
  const ok = toqueDeParametros(new URLSearchParams("ag=eventos-luna&utm_source=ig"), AHORA);
  assert.deepEqual(ok, { ag: "eventos-luna", utm: { source: "ig" }, t: AHORA });
  assert.equal(toqueDeParametros(new URLSearchParams("evento=boda&plan=popular"), AHORA), null);
});

test("la cookie viaja y vuelve igual", () => {
  const t = { ag: "eventos-luna", utm: { source: "ig" }, t: AHORA - 2 * DIA };
  assert.deepEqual(leerToque(serializarToque(t), AHORA), t);
});

test("cookie vigente a los 29 días; vencida a los 31", () => {
  const base = { ag: "eventos-luna", utm: {} };
  assert.ok(leerToque(serializarToque({ ...base, t: AHORA - 29 * DIA }), AHORA));
  assert.equal(leerToque(serializarToque({ ...base, t: AHORA - (VENTANA_DIAS + 1) * DIA }), AHORA), null);
});

test("cookie manipulada: del futuro, JSON roto, tipos raros, código inválido o enorme → null sin lanzar", () => {
  const malas = [
    serializarToque({ ag: "eventos-luna", utm: {}, t: AHORA + 40 * DIA }),
    "{no es json",
    "null", "[]", "5", '"texto"',
    JSON.stringify({ v: 2, ag: "eventos-luna", utm: {}, t: AHORA }),
    JSON.stringify({ v: 1, ag: "eventos-luna", utm: {}, t: "ayer" }),
    JSON.stringify({ v: 1, ag: "../../etc", utm: {}, t: AHORA }),
    JSON.stringify({ v: 1, ag: "A", utm: "x", t: AHORA }),
    JSON.stringify({ v: 1, ag: "eventos-luna", utm: {}, t: AHORA }) + " ".repeat(2000),
  ];
  for (const m of malas) assert.doesNotThrow(() => leerToque(m, AHORA));
  for (const m of malas) assert.equal(leerToque(m, AHORA), null, m.slice(0, 60));
  assert.equal(leerToque(undefined, AHORA), null);
  assert.equal(leerToque(null, AHORA), null);
  assert.equal(leerToque("", AHORA), null);
});

test("una cookie sin señal (ni agencia ni UTM) no cuenta", () => {
  assert.equal(leerToque(serializarToque({ ag: null, utm: {}, t: AHORA }), AHORA), null);
});

test("primer contacto gana: la cookie vigente no se pisa con un enlace nuevo", () => {
  const vieja = serializarToque({ ag: "eventos-luna", utm: {}, t: AHORA - 10 * DIA });
  const nueva = { ag: "otra-agencia", utm: {}, t: AHORA };
  const r = resolverConflicto(vieja, nueva, AHORA);
  assert.equal(r.toque?.ag, "eventos-luna");
  assert.equal(r.escribir, false);
});

test("cookie vencida: manda el enlace nuevo y se reescribe", () => {
  const vencida = serializarToque({ ag: "eventos-luna", utm: {}, t: AHORA - 45 * DIA });
  const nueva = { ag: "otra-agencia", utm: {}, t: AHORA };
  const r = resolverConflicto(vencida, nueva, AHORA);
  assert.equal(r.toque?.ag, "otra-agencia");
  assert.equal(r.escribir, true);
});

test("sin cookie y sin señal en el enlace: nada que guardar", () => {
  assert.deepEqual(resolverConflicto(undefined, null, AHORA), { toque: null, escribir: false });
  assert.deepEqual(resolverConflicto("basura", { ag: null, utm: {}, t: AHORA }, AHORA), { toque: null, escribir: false });
});

test("sin cookie y con enlace: se guarda el primer contacto", () => {
  const nueva = { ag: "eventos-luna", utm: {}, t: AHORA };
  assert.deepEqual(resolverConflicto(undefined, nueva, AHORA), { toque: nueva, escribir: true });
});

/* ---------- corregir un canal ---------- */

test("corregir un canal exige canal válido y motivo", () => {
  assert.equal(validarCorreccion({ canal: "x", motivo: "porque sí lo vi" }).ok, false);
  assert.equal(validarCorreccion({ canal: "web", motivo: "" }).ok, false);
  assert.equal(validarCorreccion({ canal: "web", motivo: "abc" }).ok, false);
  assert.equal(validarCorreccion({ canal: "web" }).ok, false);
  const ok = validarCorreccion({ canal: "referido", detalle: " María ", motivo: "  Lo dijo ella por WhatsApp  " });
  assert.deepEqual(ok, { ok: true, canal: "referido", detalle: "María", motivo: "Lo dijo ella por WhatsApp" });
});

test("el motivo largo se recorta a 300", () => {
  const r = validarCorreccion({ canal: "web", motivo: "m".repeat(900) });
  assert.ok(r.ok && r.motivo.length === 300);
});
