import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import { etiquetaDeAccion, resumirDetalles, ETIQUETAS_ACCION } from "@/lib/historial-auditoria";
import { saldosAlCorte, saldosPorPlan, type Movimiento } from "@/lib/cupos";

const raiz = path.resolve(import.meta.dirname, "..");
const fuente = (ruta: string) => readFileSync(path.join(raiz, ruta), "utf8");
const sinComentarios = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

/** Corta un archivo "use server" en [nombre, cuerpo] de cada función exportada. */
function funcionesExportadas(ruta: string): [string, string][] {
  const s = sinComentarios(fuente(ruta));
  const partes = s.split(/export async function /).slice(1);
  return partes.map((p) => [p.slice(0, p.indexOf("(")), p]);
}

test("toda acción que cambia algo sensible de una agencia deja rastro en la auditoría", () => {
  // Las que solo leen, cierran sesión o dejan su rastro por otra vía documentada.
  const sinRastroPropio = new Set(["cerrarSesionAgencia"]);
  const archivos = ["src/lib/acciones-cupos.ts", "src/lib/acciones-agencia.ts", "src/lib/acciones-venta-agencia.ts", "src/lib/acciones-canales.ts", "src/lib/acciones-agencias.ts"];
  const rastro = /registrarAccion\(|from\("auditoria"\)\.insert|crearPaqueteConCupos\(/;
  const sin: string[] = [];
  for (const a of archivos) {
    for (const [nombre, cuerpo] of funcionesExportadas(a)) {
      if (sinRastroPropio.has(nombre)) continue;
      if (!rastro.test(cuerpo)) sin.push(`${a}: ${nombre}`);
    }
  }
  assert.deepEqual(sin, [], "estas acciones no dejan rastro en la auditoría");
});

test("el modo soporte y la activación de la agencia también se auditan", () => {
  assert.match(fuente("src/app/agencia/ver/[id]/[[...ruta]]/page.tsx"), /registrarAccion\(supabase, quien, "agencia:entrar_como"/);
  assert.match(fuente("src/lib/acciones-agencia.ts"), /accion: "agencia_cuenta:activar"/);
});

test("los cambios guardan el valor ANTERIOR además del nuevo (modelo, precio de venta y canal)", () => {
  const cupos = fuente("src/lib/acciones-cupos.ts");
  assert.match(cupos, /modelo_anterior/);
  assert.match(cupos, /limite_anterior/);
  assert.match(cupos, /anterior: pedido\.precio_venta_agencia == null/);
  assert.match(fuente("src/lib/acciones-canales.ts"), /canal_anterior/);
  assert.match(fuente("src/lib/acciones-venta-agencia.ts"), /precio: r\.precio, anterior, origen: "agencia"/);
});

test("cada acción de agencia que se audita tiene su frase en el historial", () => {
  const archivos = ["src/lib/acciones-cupos.ts", "src/lib/acciones-agencia.ts", "src/lib/acciones-venta-agencia.ts", "src/lib/acciones-canales.ts", "src/lib/acciones-agencias.ts", "src/lib/cupos-servidor.ts"];
  const acciones = new Set<string>();
  for (const a of archivos) {
    for (const m of fuente(a).matchAll(/registrarAccion\([^,]+,\s*[^,]+,\s*"([a-z_]+:[a-z_]+)"/g)) acciones.add(m[1]);
    for (const m of fuente(a).matchAll(/accion: "([a-z_]+:[a-z_]+)"/g)) acciones.add(m[1]);
  }
  acciones.add("cupo:ajuste"); acciones.add("cupo:cortesia"); // `cupo:${motivo}`
  acciones.add("agencia:entrar_como");
  const sin = [...acciones].filter((a) => !(a in ETIQUETAS_ACCION));
  assert.deepEqual(sin, [], "acciones sin frase en lib/historial-auditoria.ts");
});

test("el historial se lee en español: antes → después y sin ids técnicos", () => {
  assert.equal(etiquetaDeAccion("cupo:consumir"), "Se gastó un cupo");
  assert.equal(etiquetaDeAccion("accion:rara"), "accion:rara");
  const r = resumirDetalles({ modelo_anterior: "cupos", modelo: "mixto", credito_anterior: false, credito: true, comision_pct: 10, agencia: "a1b2c3d4-0000-4000-8000-000000000001" });
  assert.deepEqual(r, ["Modelo: cupos → mixto", "Crédito: no → sí", "Comisión %: 10"]);
  assert.deepEqual(resumirDetalles({ anterior: 2500, precio: 3000, origen: "agencia" }), ["Precio: 2500 → 3000", "Quién: agencia"]);
  assert.deepEqual(resumirDetalles(null), []);
});

test("cualquier saldo del pasado se reconstruye desde el libro: a una fecha, incluyendo el día entero", () => {
  const libro = [
    { plan: "popular" as const, delta: 10, creadoEn: "2026-12-01T09:00:00Z" },
    { plan: "popular" as const, delta: -1, creadoEn: "2026-12-05T23:59:59Z" },
    { plan: "popular" as const, delta: -1, creadoEn: "2026-12-06T00:00:00Z" },
    { plan: "premium" as const, delta: 3, creadoEn: "2026-12-10T12:00:00Z" },
  ];
  assert.equal(saldosAlCorte(libro, "2026-11-30").popular, 0);
  assert.equal(saldosAlCorte(libro, "2026-12-01").popular, 10);
  assert.equal(saldosAlCorte(libro, "2026-12-05").popular, 9, "el día de corte entra entero");
  assert.equal(saldosAlCorte(libro, "2026-12-06").popular, 8);
  assert.equal(saldosAlCorte(libro, "2026-12-09").premium, 0);
  // Al día de hoy coincide con el saldo actual.
  const movs: Movimiento[] = libro.map((m) => ({ plan: m.plan, delta: m.delta, motivo: "ajuste" }));
  assert.deepEqual(saldosAlCorte(libro, "2030-01-01"), saldosPorPlan(movs));
});

test("la pantalla de historial existe y se llega desde la ficha y desde el pedido", () => {
  assert.match(fuente("src/app/panel/agencias/[id]/page.tsx"), /\/panel\/agencias\/\$\{id\}\/historial/);
  assert.match(fuente("src/app/panel/pedidos/[id]/page.tsx"), /Cambios de canal, cupo, precio y vencimiento/);
  assert.match(fuente("src/app/panel/agencias/[id]/historial/page.tsx"), /saldosAlCorte\(movs, corte\)/);
});
