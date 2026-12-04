import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import { esRastreador, huellaDeEspacio, diaUtc, validarVista } from "@/lib/visitas-espacio";
import { codigoDeEnlace } from "@/lib/agencias";
import { registrarEventoEspacio } from "@/lib/registrar-visita";
import { resolverPrimerContacto } from "@/lib/primer-contacto";
import { serializarToque } from "@/lib/canales";

/**
 * VISITAS DEL ESPACIO DE PLANTILLAS
 * ==================================
 * Cuenta personas, no rastreadores; no guarda nada que identifique a alguien;
 * y nunca estorba a quien está eligiendo su plantilla.
 */

const raiz = path.resolve(import.meta.dirname, "..");

const CHROME_ANDROID =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";
const SAFARI_IOS =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const CHROME_ESCRITORIO =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

/* ---------- bots ---------- */

test("los navegadores de verdad cuentan", () => {
  for (const ua of [CHROME_ANDROID, SAFARI_IOS, CHROME_ESCRITORIO]) assert.equal(esRastreador(ua), false, ua);
});

test("rastreadores, previsualizadores de enlaces y monitores NO cuentan", () => {
  const bots = [
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
    "WhatsApp/2.23.20.0 A",
    "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
    "Twitterbot/1.0",
    "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)",
    "TelegramBot (like TwitterBot)",
    "meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)",
    "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.0; +https://openai.com/gptbot)",
    "vercel-screenshot/1.0",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 HeadlessChrome/126.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0) Chrome-Lighthouse",
    "UptimeRobot/2.0; http://www.uptimerobot.com/",
    "curl/8.5.0",
    "python-requests/2.31.0",
    "node-fetch/1.0",
    "Go-http-client/2.0",
  ];
  for (const ua of bots) assert.equal(esRastreador(ua), true, ua);
});

test("sin navegador identificable no es una persona", () => {
  for (const ua of [null, undefined, "", "   ", "x"]) assert.equal(esRastreador(ua as never), true);
});

/* ---------- huella ---------- */

test("la huella es estable en el día, cambia al día siguiente y no contiene datos personales", () => {
  const a = huellaDeEspacio("sal", "2026-12-04", "1.2.3.4", CHROME_ANDROID);
  assert.equal(a, huellaDeEspacio("sal", "2026-12-04", "1.2.3.4", CHROME_ANDROID));
  assert.notEqual(a, huellaDeEspacio("sal", "2026-12-05", "1.2.3.4", CHROME_ANDROID), "no se puede seguir a nadie de un día a otro");
  assert.notEqual(a, huellaDeEspacio("otra-sal", "2026-12-04", "1.2.3.4", CHROME_ANDROID), "sin la sal no se reproduce");
  assert.notEqual(a, huellaDeEspacio("sal", "2026-12-04", "5.6.7.8", CHROME_ANDROID));
  assert.match(a, /^[0-9a-f]{32}$/);
  assert.ok(!a.includes("1.2.3.4"));
});

test("el día de la huella es el día UTC", () => {
  assert.equal(diaUtc(new Date("2026-12-04T23:59:59Z")), "2026-12-04");
  assert.equal(diaUtc(new Date("2026-12-05T00:00:00Z")), "2026-12-05");
});

/* ---------- lo que manda el navegador ---------- */

test("una vista válida; el id de plantilla solo vale si existe", () => {
  const espacio = validarVista({ evento: "vista_espacio", tipo_evento: "boda", agencia: "Eventos-Luna" }, codigoDeEnlace);
  assert.ok(espacio.ok);
  assert.deepEqual(espacio.vista, { evento: "vista_espacio", plantilla: null, tipoEvento: "boda", agencia: "eventos-luna" });

  const plantilla = validarVista({ evento: "vista_plantilla", plantilla: "botanica", tipo_evento: "xv_anos" }, codigoDeEnlace);
  assert.ok(plantilla.ok);
  assert.equal(plantilla.vista.plantilla, "botanica");

  const html = validarVista({ evento: "vista_plantilla", plantilla: "3f8e1c0a-1b2c-4d5e-8f90-123456789abc" }, codigoDeEnlace);
  assert.ok(html.ok);
});

test("vistas inventadas se descartan", () => {
  for (const malo of [
    null, "x", 5, [], {},
    { evento: "eleccion" },                         // la elección la registra el servidor, no el navegador
    { evento: "otra" },
    { evento: "vista_plantilla" },                  // sin plantilla
    { evento: "vista_plantilla", plantilla: "inventada" },
    { evento: "vista_plantilla", plantilla: "x".repeat(500) },
  ]) {
    assert.equal(validarVista(malo, codigoDeEnlace).ok, false, JSON.stringify(malo));
  }
  // Datos raros sueltos no rompen: se vuelven null.
  const r = validarVista({ evento: "vista_espacio", tipo_evento: "fiesta-rara", agencia: "../x" }, codigoDeEnlace);
  assert.ok(r.ok);
  assert.equal(r.vista.tipoEvento, null);
  assert.equal(r.vista.agencia, null);
});

/* ---------- registrar: nunca estorba ---------- */

const contacto = {
  toque: null,
  canal: { canal: "agencia" as const, detalle: "eventos-luna", agenciaId: "ag-1", utm: { source: "ig" } },
  agencia: { id: "ag-1", codigo: "eventos-luna" },
  agenciaNombre: "Luna",
};

test("registrar guarda canal, agencia y huella; no guarda IP ni navegador", async () => {
  let fila: Record<string, unknown> | null = null;
  const admin = { from: () => ({ insert: async (f: Record<string, unknown>) => ((fila = f), { error: null }) }) } as never;
  await registrarEventoEspacio(admin, {
    evento: "vista_plantilla", plantilla: "botanica", tipoEvento: "boda", contacto, ip: "9.9.9.9", navegador: CHROME_ANDROID,
    ahora: new Date("2026-12-04T10:00:00Z"),
  });
  assert.ok(fila);
  const f = fila as Record<string, unknown>;
  assert.equal(f.canal, "agencia");
  assert.equal(f.agencia_id, "ag-1");
  assert.equal(f.dia, "2026-12-04");
  assert.match(String(f.huella), /^[0-9a-f]{32}$/);
  assert.ok(!JSON.stringify(f).includes("9.9.9.9"), "guardó la IP");
  assert.ok(!JSON.stringify(f).includes("Android"), "guardó el navegador");
});

test("registrar NUNCA lanza: tabla sin migrar, base caída o respuesta rara", async () => {
  const casos = [
    { from: () => ({ insert: async () => ({ error: { code: "42P01", message: "relation does not exist" } }) }) },
    { from: () => ({ insert: async () => ({ error: { code: "23505", message: "duplicate" } }) }) },
    { from: () => { throw new Error("la base se cayó"); } },
    { from: () => ({ insert: async () => { throw new Error("red"); } }) },
  ];
  for (const admin of casos) {
    await assert.doesNotReject(() =>
      registrarEventoEspacio(admin as never, { evento: "eleccion", plantilla: null, tipoEvento: null, contacto, ip: "1.1.1.1", navegador: CHROME_ESCRITORIO })
    );
  }
});

/* ---------- el primer contacto compartido ---------- */

function baseConAgencias(filas: { id: string; codigo: string; nombre: string; activa: boolean }[]) {
  return {
    from() {
      const filtros: Record<string, unknown> = {};
      const q = {
        select: () => q,
        eq: (c: string, v: unknown) => ((filtros[c] = v), q),
        maybeSingle: async () => ({ data: filas.find((f) => Object.entries(filtros).every(([c, v]) => (f as Record<string, unknown>)[c] === v)) ?? null }),
      };
      return q;
    },
  } as never;
}
const AHORA = Date.UTC(2026, 11, 4, 12);
const luna = { id: "ag-1", codigo: "eventos-luna", nombre: "Luna", activa: true };

test("el primer contacto: agencia activa atribuye; pausada o inexistente no; la cookie manda sobre la solicitud", async () => {
  const sinCookie = await resolverPrimerContacto(baseConAgencias([luna]), { cookie: null, agencia: "eventos-luna", utm: {}, ahoraMs: AHORA });
  assert.equal(sinCookie.canal.canal, "agencia");

  const pausada = await resolverPrimerContacto(baseConAgencias([{ ...luna, activa: false }]), { cookie: null, agencia: "eventos-luna", utm: {}, ahoraMs: AHORA });
  assert.equal(pausada.canal.canal, "directo");
  assert.equal(pausada.canal.agenciaId, null);

  const otra = await resolverPrimerContacto(baseConAgencias([luna]), { cookie: null, agencia: "no-existe", utm: {}, ahoraMs: AHORA });
  assert.equal(otra.canal.canal, "directo");

  // Cookie vigente de anuncio + la solicitud trae una agencia: gana el PRIMER contacto.
  const cookie = serializarToque({ ag: null, utm: { source: "instagram", medium: "cpc" }, t: AHORA - 86_400_000 });
  const gana = await resolverPrimerContacto(baseConAgencias([luna]), { cookie, agencia: "eventos-luna", utm: {}, ahoraMs: AHORA });
  assert.equal(gana.canal.canal, "anuncio");
});

/* ---------- las defensas de la ruta ---------- */

test("la ruta de vistas filtra bots, frena, ignora al equipo y siempre responde ok", () => {
  const src = readFileSync(path.join(raiz, "src/app/api/public/vista/route.ts"), "utf8");
  assert.match(src, /esRastreador\(navegador\)/);
  assert.match(src, /limitar\(`vista:/);
  assert.match(src, /haySesion\(\)/);
  assert.match(src, /validarVista/);
  assert.doesNotMatch(src, /status: (4|5)\d\d/, "una visita jamás devuelve error al visitante");
});

test("elegir registra la elección sin esperar a que importe y filtra bots", () => {
  const src = readFileSync(path.join(raiz, "src/app/api/public/elegir/route.ts"), "utf8");
  assert.match(src, /evento: "eleccion"/);
  assert.match(src, /esRastreador/);
});

test("las páginas del espacio registran la vista desde el navegador, no al renderizar", () => {
  const pagina = readFileSync(path.join(raiz, "src/app/modelos/page.tsx"), "utf8");
  assert.match(pagina, /<RegistrarVista evento="vista_espacio"/);
  const barra = readFileSync(path.join(raiz, "src/components/modelos/BarraDeModelo.tsx"), "utf8");
  assert.match(barra, /<RegistrarVista evento="vista_plantilla"/);
  const comp = readFileSync(path.join(raiz, "src/components/modelos/RegistrarVista.tsx"), "utf8");
  assert.match(comp, /useEffect/);
  assert.match(comp, /\/api\/public\/vista/);
});

test("la tabla de visitas no guarda IP ni datos personales", () => {
  const sql = readFileSync(path.join(raiz, "supabase/migrations/20261209090000_visitas-espacio-y-embudo.sql"), "utf8");
  // Solo las columnas: los comentarios pueden decir «sin IP» sin que eso sea una columna.
  const tabla = (/create table if not exists public\.visitas_espacio \([\s\S]*?\n\);/.exec(sql)?.[0] ?? "")
    .split("\n").map((l) => l.replace(/--.*$/, "")).join("\n");
  assert.ok(tabla.length > 0);
  assert.doesNotMatch(tabla, /\bip\b|telefono|email|nombre|user_agent|navegador/i);
});
