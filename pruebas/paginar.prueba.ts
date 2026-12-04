import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import { todasLasFilas, enTrozos } from "@/lib/paginar";

const raiz = path.resolve(import.meta.dirname, "..");
const fuente = (ruta: string) => readFileSync(path.join(raiz, ruta), "utf8");

/** Una «tabla» de n filas que, como Supabase, nunca devuelve más de `techo` por petición. */
function tabla(n: number, techo = 1000, fallaEn?: number) {
  const peticiones: [number, number][] = [];
  const construir = () => ({
    range: async (desde: number, hasta: number) => {
      peticiones.push([desde, hasta]);
      if (fallaEn !== undefined && peticiones.length === fallaEn) return { data: null, error: { message: "boom" } };
      const fin = Math.min(hasta, desde + techo - 1, n - 1);
      const data = desde > fin ? [] : Array.from({ length: fin - desde + 1 }, (_, i) => ({ i: desde + i }));
      return { data, error: null };
    },
  });
  return { construir, peticiones };
}

test("lee todas las filas aunque la API recorte cada respuesta a 1000", async () => {
  const t = tabla(3456);
  const r = await todasLasFilas<{ i: number }>(t.construir);
  assert.equal(r.data.length, 3456);
  assert.equal(r.cortado, false);
  assert.deepEqual(r.data.map((f) => f.i), Array.from({ length: 3456 }, (_, i) => i), "sin repetir ni saltar filas");
});

test("una tabla vacía o de una sola página pide una sola vez", async () => {
  const vacia = tabla(0);
  assert.deepEqual((await todasLasFilas(vacia.construir)).data, []);
  assert.equal(vacia.peticiones.length, 1);
  const corta = tabla(10);
  assert.equal((await todasLasFilas(corta.construir)).data.length, 10);
  assert.equal(corta.peticiones.length, 1);
});

test("una tabla justo de 1000 filas termina con una segunda petición vacía, sin perder ni duplicar", async () => {
  const t = tabla(1000);
  const r = await todasLasFilas<{ i: number }>(t.construir);
  assert.equal(r.data.length, 1000);
  assert.equal(t.peticiones.length, 2);
});

test("el tope corta y lo AVISA (no pasa por completo)", async () => {
  const t = tabla(50_000);
  const r = await todasLasFilas<{ i: number }>(t.construir, 3000);
  assert.equal(r.data.length, 3000);
  assert.equal(r.cortado, true);
});

test("un error a mitad de camino se devuelve (con lo leído hasta ahí) y no se traga", async () => {
  const t = tabla(5000, 1000, 3);
  const r = await todasLasFilas<{ i: number }>(t.construir);
  assert.equal(r.error?.message, "boom");
  assert.equal(r.data.length, 2000);
});

test("enTrozos consulta de a 100 ids y junta los resultados en orden", async () => {
  const ids = Array.from({ length: 250 }, (_, i) => `id${i}`);
  const tamanos: number[] = [];
  const r = await enTrozos(ids, async (trozo) => { tamanos.push(trozo.length); return trozo; });
  assert.deepEqual(tamanos, [100, 100, 50]);
  assert.deepEqual(r, ids);
  assert.deepEqual(await enTrozos([], async () => ["x"]), []);
});

test("las lecturas que SUMAN dinero o cupos usan todasLasFilas y no un .limit() que Supabase recorta", () => {
  const sumas = [
    "src/lib/cupos-servidor.ts",
    "src/lib/acciones-cupos.ts",
    "src/lib/acciones-venta-agencia.ts",
    "src/lib/cargar-portal-agencia.ts",
    "src/lib/cargar-reporte.ts",
    "src/lib/repaso-canales.ts",
    "src/app/panel/canales/cuadre/page.tsx",
    "src/app/panel/metricas/page.tsx",
    "src/app/panel/agencias/page.tsx",
    "src/app/panel/page.tsx",
    "src/app/api/panel/exportar/route.ts",
  ];
  for (const f of sumas) {
    const s = fuente(f);
    assert.match(s, /todasLasFilas/, `${f} debería leer de mil en mil`);
    assert.doesNotMatch(s, /\.limit\((5000|10000|20000|2000)\)/, `${f} aún usa un .limit() grande que se recorta en silencio`);
  }
});

test("seguridad: elegir no atribuye a una agencia a quien ya era cliente (no se filtra su nombre)", () => {
  const s = fuente("src/app/api/public/elegir/route.ts");
  assert.match(s, /atribucionPendiente/);
  assert.match(s, /agencia: null, utm: toque\?\.utm/);
});

test("seguridad: el rol sin fila en el equipo NO es admin, y las invitaciones en borrador piden ser del equipo", () => {
  const a = fuente("src/lib/auditoria.ts");
  assert.match(a, /no pertenece al equipo/);
  assert.doesNotMatch(a, /\} else if \(rolValido\(data\?\.rol\)\)/);
  assert.match(fuente("src/app/i/[slug]/page.tsx"), /esDelEquipo\(supabase, user\.id\)/);
});

test("seguridad: el portal, la activación y la recuperación no se enmarcan ni se cachean", () => {
  const c = fuente("next.config.ts");
  for (const ruta of ["/agencia/:path*", "/activar/:path*", "/recuperar/:path*"]) assert.ok(c.includes(`source: "${ruta}"`), ruta);
});

test("seguridad: una venta del portal sin ningún movimiento en el libro no pasa por el crédito", () => {
  assert.match(fuente("src/lib/acciones-venta-agencia.ts"), /libro\.length === 0 \|\| d\.accion !== "consumir"/);
});
