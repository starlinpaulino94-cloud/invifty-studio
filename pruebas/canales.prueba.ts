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

/* ---------- elegir el canal a mano ---------- */

import { validarCanalManual, leerAtribucionDeLead, CANALES_ELEGIBLES } from "@/lib/canales";

const UUID_OK = "3f8e1c0a-1b2c-4d5e-8f90-123456789abc";

test("el selector manual no ofrece «sin clasificar»", () => {
  assert.ok(!CANALES_ELEGIBLES.includes("sin_clasificar"));
  assert.equal(validarCanalManual({ canal: "sin_clasificar" }).ok, false);
  assert.equal(validarCanalManual({ canal: "tiktok" }).ok, false);
  assert.equal(validarCanalManual({}).ok, false);
  assert.equal(validarCanalManual({ canal: 7 }).ok, false);
});

test("agencia exige el id de una agencia", () => {
  assert.equal(validarCanalManual({ canal: "agencia" }).ok, false);
  assert.equal(validarCanalManual({ canal: "agencia", agenciaId: "no-es-uuid" }).ok, false);
  assert.deepEqual(validarCanalManual({ canal: "agencia", agenciaId: UUID_OK }), {
    ok: true, canal: "agencia", detalle: null, agenciaId: UUID_OK,
  });
});

test("anuncio exige plataforma conocida; la campaña es opcional", () => {
  assert.equal(validarCanalManual({ canal: "anuncio" }).ok, false);
  assert.equal(validarCanalManual({ canal: "anuncio", plataforma: "myspace" }).ok, false);
  assert.deepEqual(validarCanalManual({ canal: "anuncio", plataforma: "Instagram", campana: " Bodas  26 " }), {
    ok: true, canal: "anuncio", detalle: "instagram · bodas 26", agenciaId: null,
  });
  assert.equal((validarCanalManual({ canal: "anuncio", plataforma: "tiktok" }) as { detalle: string }).detalle, "tiktok");
});

test("referido exige saber quién", () => {
  assert.equal(validarCanalManual({ canal: "referido" }).ok, false);
  assert.equal(validarCanalManual({ canal: "referido", referido: "a" }).ok, false);
  assert.deepEqual(validarCanalManual({ canal: "referido", referido: "  María   Pérez " }), {
    ok: true, canal: "referido", detalle: "María Pérez", agenciaId: null,
  });
});

test("web y directo no piden nada más", () => {
  for (const canal of ["web", "directo"]) {
    assert.deepEqual(validarCanalManual({ canal }), { ok: true, canal, detalle: null, agenciaId: null });
  }
});

test("la atribución que manda la web: código de agencia válido y pista de canal reconocida", () => {
  assert.deepEqual(leerAtribucionDeLead({ agencia: "Eventos-Luna", canal: "ANUNCIO" }), { agencia: "eventos-luna", canal: "anuncio" });
  assert.deepEqual(leerAtribucionDeLead({ agencia: "../x", canal: "sin_clasificar" }), { agencia: null, canal: null });
  assert.deepEqual(leerAtribucionDeLead({ canal: "facebook" }), { agencia: null, canal: null });
  for (const basura of [null, undefined, 5, "x", [], { agencia: 5, canal: {} }]) {
    assert.deepEqual(leerAtribucionDeLead(basura), { agencia: null, canal: null });
  }
});

/* ---------- el canal manual contra la base (con una base simulada) ---------- */

import { readFileSync } from "node:fs";
import path from "node:path";
import { resolverCanalManual, canalDeFormData } from "@/lib/canal-pedido";

const raiz = path.resolve(import.meta.dirname, "..");

/** Una «base» mínima: `agencias` con las filas dadas; todo lo demás, vacío. */
function baseConAgencias(filas: { id: string; codigo: string; activa: boolean }[]) {
  return {
    from() {
      const filtros: Record<string, unknown> = {};
      const q = {
        select: () => q,
        eq: (col: string, val: unknown) => { filtros[col] = val; return q; },
        maybeSingle: async () => ({
          data: filas.find((f) => Object.entries(filtros).every(([c, v]) => (f as Record<string, unknown>)[c] === v)) ?? null,
        }),
      };
      return q;
    },
  } as never;
}

test("canal agencia: una agencia activa se acepta y su código queda como detalle", async () => {
  const db = baseConAgencias([{ id: UUID_OK, codigo: "eventos-luna", activa: true }]);
  assert.deepEqual(await resolverCanalManual(db, { canal: "agencia", agenciaId: UUID_OK }), {
    ok: true, canal: "agencia", detalle: "eventos-luna", agenciaId: UUID_OK,
  });
});

test("canal agencia: una agencia pausada o inexistente no atribuye", async () => {
  const pausada = baseConAgencias([{ id: UUID_OK, codigo: "eventos-luna", activa: false }]);
  const r = await resolverCanalManual(pausada, { canal: "agencia", agenciaId: UUID_OK });
  assert.equal(r.ok, false);
  const vacia = baseConAgencias([]);
  assert.equal((await resolverCanalManual(vacia, { canal: "agencia", agenciaId: UUID_OK })).ok, false);
});

test("los demás canales no tocan la base", async () => {
  const explota = { from() { throw new Error("no debería consultar"); } } as never;
  assert.equal((await resolverCanalManual(explota, { canal: "web" })).ok, true);
  assert.equal((await resolverCanalManual(explota, { canal: "referido", referido: "María" })).ok, true);
  assert.equal((await resolverCanalManual(explota, { canal: "nada" })).ok, false);
});

test("canalDeFormData lee los campos del selector", () => {
  const f = new FormData();
  f.set("canal", "anuncio"); f.set("plataforma", "tiktok"); f.set("campana", "x");
  assert.deepEqual(canalDeFormData(f), { canal: "anuncio", agenciaId: null, plataforma: "tiktok", campana: "x", referido: null });
});

/* ---------- las defensas del servidor, no solo del formulario ---------- */

test("crearPedido exige el canal en el servidor y lo guarda con su auditoría", () => {
  const src = readFileSync(path.join(raiz, "src/lib/acciones.ts"), "utf8");
  const cuerpo = /export async function crearPedido[\s\S]*?\n\}\n/.exec(src)?.[0] ?? "";
  assert.match(cuerpo, /resolverCanalManual\(supabase, canalDeFormData\(formData\)\)/);
  assert.match(cuerpo, /if \(!canal\.ok\) throw new Error\(canal\.error\)/);
  for (const columna of ["canal: canal.canal", "canal_detalle: canal.detalle", "agencia_id: canal.agenciaId", "lead_id", "primer_contacto_en"]) {
    assert.ok(cuerpo.includes(columna), `crearPedido no guarda ${columna}`);
  }
  assert.match(cuerpo, /canal: canal\.canal, canal_detalle/, "la auditoría no registra el canal");
});

test("corregir un canal exige permiso de edición, motivo y deja valor anterior y nuevo", () => {
  const src = readFileSync(path.join(raiz, "src/lib/acciones-canales.ts"), "utf8");
  assert.match(src, /exigirPermiso\(supabase, "editar_fichas"\)/);
  assert.match(src, /validarCorreccion/);
  for (const columna of ["canal_corregido_en", "canal_corregido_por", "canal_corregido_motivo"]) {
    assert.ok(src.includes(columna), `no firma ${columna}`);
  }
  assert.match(src, /canal_anterior/);
  assert.match(src, /canal_nuevo/);
});

test("la ruta de leads comprueba la agencia en la base y no pierde el lead si falta la migración", () => {
  const src = readFileSync(path.join(raiz, "src/app/api/public/leads/route.ts"), "utf8");
  assert.match(src, /\.eq\("activa", true\)/, "atribuye a una agencia sin comprobar que esté activa");
  assert.match(src, /leerAtribucionDeLead/);
  assert.match(src, /falta la migración 20261208090000_canal-de-origen/, "sin respaldo si la columna no existe");
});

test("el alta de pedidos ya no ofrece el menú viejo de «¿Cómo nos conoció?»", () => {
  const src = readFileSync(path.join(raiz, "src/components/panel/CampoCliente.tsx"), "utf8");
  assert.doesNotMatch(src, /<select id="como_nos_conocio"/);
  const pagina = readFileSync(path.join(raiz, "src/app/panel/pedidos/nuevo/page.tsx"), "utf8");
  assert.match(pagina, /<SelectorCanal/);
});

/* ---------- enlaces de campaña ---------- */

import { armarEnlaceDeCampana, slugDeCampana, MEDIO_DE_CANAL } from "@/lib/canales";

test("la campaña se escribe siempre igual", () => {
  assert.equal(slugDeCampana("Bodas Dic"), "bodas-dic");
  assert.equal(slugDeCampana("bodas_dic"), "bodas-dic");
  assert.equal(slugDeCampana("  ¡BODAS-DIC!  "), "bodas-dic");
  assert.equal(slugDeCampana("Quinceañera Ñandú"), "quinceanera-nandu");
  assert.equal(slugDeCampana(null), "");
  assert.equal(slugDeCampana("x".repeat(200)).length, 60);
});

test("un enlace de anuncio termina clasificado como anuncio (ida y vuelta)", () => {
  const r = armarEnlaceDeCampana({
    destino: "https://studio.invifty.com/modelos?evento=boda",
    canal: "anuncio", plataforma: "Instagram", campana: "Bodas Dic", contenido: "Historia Mamás",
  });
  assert.ok(r.ok);
  const u = new URL(r.url);
  assert.equal(u.searchParams.get("evento"), "boda", "conserva lo que el destino ya traía");
  assert.deepEqual(
    [u.searchParams.get("utm_source"), u.searchParams.get("utm_medium"), u.searchParams.get("utm_campaign"), u.searchParams.get("utm_content")],
    ["instagram", "cpc", "bodas-dic", "historia-mamas"]
  );
  const vuelta = canalDeEntrada({ utm: utmDeParametros(u.searchParams), sinSenal: "directo" });
  assert.equal(vuelta.canal, "anuncio");
  assert.equal(vuelta.detalle, "instagram · bodas-dic");
});

test("cada tipo de enlace se clasifica de vuelta como lo que es", () => {
  for (const canal of ["referido", "web"] as const) {
    const r = armarEnlaceDeCampana({ destino: "https://www.invifty.com/", canal, plataforma: "whatsapp", campana: "mayo" });
    assert.ok(r.ok);
    const u = new URL(r.url);
    assert.equal(u.searchParams.get("utm_medium"), MEDIO_DE_CANAL[canal]);
    const vuelta = canalDeEntrada({ utm: utmDeParametros(u.searchParams), sinSenal: "web" });
    assert.equal(vuelta.canal, canal === "referido" ? "referido" : "web");
  }
});

test("el enlace reemplaza utm viejos en vez de duplicarlos", () => {
  const r = armarEnlaceDeCampana({
    destino: "https://studio.invifty.com/modelos?utm_source=viejo&utm_campaign=viejo&ag=eventos-luna",
    canal: "anuncio", plataforma: "tiktok", campana: "nueva",
  });
  assert.ok(r.ok);
  const u = new URL(r.url);
  assert.deepEqual(u.searchParams.getAll("utm_source"), ["tiktok"]);
  assert.deepEqual(u.searchParams.getAll("utm_campaign"), ["nueva"]);
  assert.equal(u.searchParams.get("ag"), "eventos-luna");
});

test("destinos peligrosos o incompletos se rechazan", () => {
  const base = { canal: "anuncio" as const, plataforma: "instagram", campana: "bodas" };
  for (const destino of ["", "no-es-url", "javascript:alert(1)", "ftp://x.com/a", "data:text/html,hola"]) {
    assert.equal(armarEnlaceDeCampana({ ...base, destino }).ok, false, destino);
  }
  const d = "https://studio.invifty.com/modelos";
  assert.equal(armarEnlaceDeCampana({ destino: d, canal: "anuncio", plataforma: "", campana: "bodas" }).ok, false);
  assert.equal(armarEnlaceDeCampana({ destino: d, canal: "anuncio", plataforma: "instagram", campana: "" }).ok, false);
  assert.equal(armarEnlaceDeCampana({ destino: d, canal: "anuncio", plataforma: "instagram", campana: "a" }).ok, false);
  assert.equal(armarEnlaceDeCampana({ destino: d, canal: "agencia" as never, plataforma: "x", campana: "bodas" }).ok, false);
});

/* ---------- clasificar en lote y generador ---------- */

test("clasificar en lote: permiso en el servidor, tope, solo lo que sigue sin clasificar y auditoría por pedido", () => {
  const src = readFileSync(path.join(raiz, "src/lib/acciones-canales.ts"), "utf8");
  const cuerpo = /export async function corregirCanalEnLote[\s\S]*$/.exec(src)?.[0] ?? "";
  assert.match(cuerpo, /exigirPermiso\(supabase, "editar_fichas"\)/);
  assert.match(cuerpo, /MAX_LOTE/);
  assert.match(cuerpo, /\.eq\("canal", "sin_clasificar"\)/, "podría pisar pedidos ya clasificados");
  assert.match(cuerpo, /validarCorreccion/);
  assert.match(cuerpo, /registrarAccion\(supabase, quien, "pedido:corregir_canal"/);
});

test("el histórico se clasifica sin pisar lo corregido a mano ni adivinar lo ambiguo", () => {
  const sql = readFileSync(path.join(raiz, "supabase/migrations/20261208100000_canal-clasificar-historico.sql"), "utf8");
  // Cada UPDATE solo toca lo sin clasificar y no corregido.
  const updates = sql.split(/\nupdate public\.pedidos/).slice(1);
  assert.equal(updates.length, 3);
  for (const u of updates) {
    assert.match(u, /p\.canal = 'sin_clasificar'/);
    assert.match(u, /p\.canal_corregido_en is null/);
  }
  // Lo ambiguo no se adivina: ninguna regla mapea «instagram»/«google» a un canal.
  assert.doesNotMatch(sql, /like 'instagram|like 'google|like 'tiktok/i);
});

test("las pantallas nuevas existen y están en el menú", () => {
  for (const archivo of ["src/app/panel/canales/sin-clasificar/page.tsx", "src/app/panel/canales/enlaces/page.tsx"]) {
    assert.ok(readFileSync(path.join(raiz, archivo), "utf8").length > 100, archivo);
  }
  const menu = readFileSync(path.join(raiz, "src/app/panel/layout.tsx"), "utf8");
  assert.match(menu, /\/panel\/canales\/enlaces/);
  assert.match(menu, /\/panel\/canales\/sin-clasificar/);
});

test("los archivos «use server» solo exportan funciones async (si no, next build falla y tsc no lo ve)", async () => {
  const { readdirSync } = await import("node:fs");
  const dir = path.join(raiz, "src/lib");
  for (const nombre of readdirSync(dir).filter((n) => /^acciones.*\.ts$/.test(n))) {
    const src = readFileSync(path.join(dir, nombre), "utf8");
    if (!/^\s*["']use server["']/.test(src)) continue;
    const malos = src.match(/^export (?!async function|type |interface )[^\n]*/gm) ?? [];
    assert.deepEqual(malos, [], `${nombre} exporta algo que no es una función async: ${malos.join(" | ")}`);
  }
});
