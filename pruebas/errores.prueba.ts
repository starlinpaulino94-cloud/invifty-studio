import test from "node:test";
import assert from "node:assert/strict";

import {
  debeAvisar, esRuidoConocido, familiaDeNavegador, huellaDeError, limpiarMensaje, limpiarPila,
  rutaGenerica, saludDelRepaso,
} from "@/lib/errores";

/**
 * EL MONITOREO DE ERRORES
 * ========================
 * Lo que decide qué se guarda de un error. La regla que más importa: nunca
 * entra un dato de nadie. Un token en una ruta o un correo en un mensaje
 * acabarían en la base, en el panel y en el correo del equipo.
 */

/* ---------- La ruta ---------- */

test("los enlaces con secretos se guardan sin ellos", () => {
  assert.equal(rutaGenerica("/f/aB3dE5gH7jK9mN1pQ3sT5vW7"), "/f/[id]");
  assert.equal(rutaGenerica("/pagar/ab12cd34ef56gh78ij90"), "/pagar/[id]");
  assert.equal(rutaGenerica("/lista/abc/qr"), "/lista/[id]/qr", "el segundo segmento de /lista es siempre un token, aunque sea corto");
  assert.equal(rutaGenerica("/revision/xyz?utm=1#parte"), "/revision/[id]");
});

test("el slug de una invitación no se guarda: lleva nombres", () => {
  assert.equal(rutaGenerica("/i/boda-camila-y-lucas-2027"), "/i/[id]");
  assert.equal(rutaGenerica("/regalos/boda-camila"), "/regalos/[id]");
  assert.equal(rutaGenerica("/galeria/camila-lucas"), "/galeria/[id]");
});

test("los ids del panel y las URLs enteras se reducen a la ruta", () => {
  assert.equal(rutaGenerica("/panel/pedidos/3f2c1b4a-9d8e-4f6a-8b7c-1234567890ab"), "/panel/pedidos/[id]");
  assert.equal(rutaGenerica("https://studio.invifty.com/panel/leads?x=1"), "/panel/leads");
  assert.equal(rutaGenerica("panel"), "/panel");
  assert.equal(rutaGenerica(""), "/");
  assert.equal(rutaGenerica(undefined as unknown as string), "/");
});

test("una ruta absurdamente larga no se guarda entera", () => {
  const larga = "/panel/" + "a/".repeat(50);
  assert.ok(rutaGenerica(larga).split("/").length <= 9);
});

/* ---------- El mensaje ---------- */

test("del mensaje se quitan correos, teléfonos, claves y parámetros de las URLs", () => {
  const sucio = "No se pudo notificar a maria.perez@correo.com (18095550101); clave sb_secret_abcdefghijklmnop, ver https://x.supabase.co/storage/v1/object/sign/foto.jpg?token=eyJhbGciOiJIUzI1NiJ9.abcdefghijklmnopqrstuvwxyz.012345678901";
  const limpio = limpiarMensaje(sucio);
  assert.ok(!limpio.includes("maria.perez"), limpio);
  assert.ok(!limpio.includes("18095550101"), limpio);
  assert.ok(!limpio.includes("sb_secret_abcdefghijklmnop"), limpio);
  assert.ok(!limpio.includes("token="), limpio);
  assert.ok(!limpio.includes("eyJ"), limpio);
  assert.match(limpio, /\[CORREO\]/);
  assert.match(limpio, /\[NÚMERO\]/);
});

test("el mensaje se acorta y no revienta con lo que no es texto", () => {
  assert.equal(limpiarMensaje("x".repeat(1000)).length, 300);
  assert.equal(limpiarMensaje(undefined), "");
  assert.equal(limpiarMensaje({ a: 1 }), "[object Object]");
});

test("la pila conserva el archivo y la posición, no las direcciones completas", () => {
  const pila = "TypeError: x is undefined\n    at f (https://studio.invifty.com/_next/static/chunks/app-abc123.js:1:2345)\n    at https://studio.invifty.com/_next/static/chunks/main.js?v=9:3:4";
  const limpia = limpiarPila(pila);
  assert.ok(!limpia.includes("https://"), limpia);
  assert.match(limpia, /app-abc123\.js:1:2345/);
  assert.equal(limpiarPila(undefined), "");
  assert.ok(limpiarPila("l\n".repeat(50)).split("\n").length <= 8);
});

/* ---------- Ruido ---------- */

test("el ruido del navegador no se guarda; un error real sí", () => {
  for (const ruido of [
    "ResizeObserver loop completed with undelivered notifications.",
    "Script error.",
    "Failed to fetch",
    "Load failed",
    "NetworkError when attempting to fetch resource.",
    "Non-Error promise rejection captured with value: undefined",
    "",
  ]) assert.equal(esRuidoConocido(ruido), true, `«${ruido}» es ruido`);
  assert.equal(esRuidoConocido("algo", "chrome-extension://abc/contenido.js"), true);
  assert.equal(esRuidoConocido("moz-extension error", "moz-extension://x/y.js"), true);

  for (const real of ["Cannot read properties of undefined (reading 'map')", "Hydration failed because the server rendered HTML didn't match", "ChunkLoadError: Loading chunk 123 failed"]) {
    assert.equal(esRuidoConocido(real), false, `«${real}» es real`);
  }
});

/* ---------- El navegador ---------- */

test("del navegador se guarda la familia, no la cadena completa", () => {
  assert.equal(familiaDeNavegador("Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1"), "iOS Safari");
  assert.equal(familiaDeNavegador("Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 Chrome/124.0 Mobile Safari/537.36"), "Android Chrome");
  assert.equal(familiaDeNavegador("Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 320.0"), "iOS Instagram");
  assert.equal(familiaDeNavegador("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36 Edg/124.0"), "Windows Edge");
  assert.equal(familiaDeNavegador(undefined), "Desconocido");
  assert.ok(!familiaDeNavegador("Mozilla/5.0 (iPhone; CPU iPhone OS 17_4)").includes("17_4"));
});

/* ---------- La huella ---------- */

test("el mismo problema con números o ids distintos es el mismo error", () => {
  const base = { origen: "servidor", ambito: "rsvp", ruta: "/api/x" };
  const a = huellaDeError({ ...base, mensaje: "Error: fila 12 duplicada en 3f2c1b4a-9d8e-4f6a-8b7c-1234567890ab" });
  const b = huellaDeError({ ...base, mensaje: "Error: fila 987 duplicada en aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee" });
  assert.equal(a, b);
  assert.equal(a.length, 32);
});

test("problemas distintos, o el mismo en otra parte, no se mezclan", () => {
  const base = { origen: "servidor", ambito: "rsvp", ruta: "/api/x", mensaje: "falló" };
  assert.notEqual(huellaDeError(base), huellaDeError({ ...base, ambito: "lista" }));
  assert.notEqual(huellaDeError(base), huellaDeError({ ...base, ruta: "/api/y" }));
  assert.notEqual(huellaDeError(base), huellaDeError({ ...base, origen: "navegador" }));
  assert.notEqual(huellaDeError(base), huellaDeError({ ...base, mensaje: "otra cosa" }));
});

/* ---------- Cuándo avisar ---------- */

const HORA = 3_600_000;
const AHORA = Date.parse("2026-12-05T12:00:00Z");
const hace = (ms: number) => new Date(AHORA - ms).toISOString();

test("un error nuevo avisa", () => {
  assert.equal(debeAvisar({ veces: 1, avisadoEn: null, avisadoVeces: 0, resueltoEn: null }, AHORA), true);
});

test("el mismo error repitiéndose no llena el correo", () => {
  assert.equal(debeAvisar({ veces: 5, avisadoEn: hace(2 * HORA), avisadoVeces: 1, resueltoEn: null }, AHORA), false);
});

test("al multiplicarse (10, 100, 1000…) vuelve a avisar, pero no más de una vez por hora", () => {
  assert.equal(debeAvisar({ veces: 10, avisadoEn: hace(2 * HORA), avisadoVeces: 1, resueltoEn: null }, AHORA), true);
  assert.equal(debeAvisar({ veces: 10, avisadoEn: hace(10 * 60_000), avisadoVeces: 1, resueltoEn: null }, AHORA), false, "avisó hace 10 minutos");
  assert.equal(debeAvisar({ veces: 99, avisadoEn: hace(5 * HORA), avisadoVeces: 10, resueltoEn: null }, AHORA), false, "aún no llega a 100");
  assert.equal(debeAvisar({ veces: 100, avisadoEn: hace(5 * HORA), avisadoVeces: 10, resueltoEn: null }, AHORA), true);
});

/* ---------- El repaso diario ---------- */

test("el repaso diario se da por caído si lleva más de un día y medio sin latir", () => {
  assert.equal(saludDelRepaso(null, AHORA), "sin_datos");
  assert.equal(saludDelRepaso("basura", AHORA), "sin_datos");
  assert.equal(saludDelRepaso(hace(30 * HORA), AHORA), "al_dia");
  assert.equal(saludDelRepaso(hace(37 * HORA), AHORA), "atrasado");
});

/* ---------- Quién puede reportar ---------- */

import { esMismoOrigen } from "@/lib/errores";

test("solo se acepta el reporte de una página nuestra", () => {
  assert.equal(esMismoOrigen("https://studio.invifty.com", "studio.invifty.com"), true);
  assert.equal(esMismoOrigen("https://camila-y-lucas.com", "camila-y-lucas.com"), true, "el dominio propio de un cliente");
  assert.equal(esMismoOrigen("https://otro-sitio.com", "studio.invifty.com"), false);
  assert.equal(esMismoOrigen(null, "studio.invifty.com"), false, "un script sin Origin");
  assert.equal(esMismoOrigen("https://studio.invifty.com", null), false);
  assert.equal(esMismoOrigen("no es una url", "studio.invifty.com"), false);
  assert.equal(esMismoOrigen("https://studio.invifty.com.malo.com", "studio.invifty.com"), false);
});

/* ---------- Tiempo, para el panel ---------- */

import { conActividadReciente, haceTiempo, isoDesdeHace } from "@/lib/errores";

test("el tiempo se dice como se habla", () => {
  assert.equal(haceTiempo(hace(10_000), AHORA), "hace un momento");
  assert.equal(haceTiempo(hace(5 * 60_000), AHORA), "hace 5 min");
  assert.equal(haceTiempo(hace(3 * HORA), AHORA), "hace 3 h");
  assert.equal(haceTiempo(hace(24 * 2 * HORA), AHORA), "hace 2 días");
  assert.equal(haceTiempo(hace(24 * 40 * HORA), AHORA), "hace 40 días");
  assert.equal(haceTiempo("basura", AHORA), "—");
});

test("se cuentan solo los de actividad reciente; y la fecha de corte se calcula bien", () => {
  const filas = [{ ultima_vez: hace(2 * HORA) }, { ultima_vez: hace(30 * HORA) }, { ultima_vez: hace(HORA) }];
  assert.equal(conActividadReciente(filas, 24, AHORA), 2);
  assert.equal(isoDesdeHace(7, AHORA), new Date(AHORA - 7 * 86_400_000).toISOString());
});
