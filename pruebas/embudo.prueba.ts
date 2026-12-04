import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import { normalizarFila, volverMonotona, tasa, conversiones, porCanal, porAgencia, sumar, ETAPAS, type FilaEmbudo } from "@/lib/embudo";

const raiz = path.resolve(import.meta.dirname, "..");

const fila = (c: Partial<FilaEmbudo> = {}): FilaEmbudo => ({
  canal: "anuncio", agenciaId: null, visitas: 0, plantillas: 0, elecciones: 0, pedidos: 0, pagados: 0, formularios: 0, entregados: 0, ...c,
});

test("la base manda bigint como texto o número: todo queda en enteros seguros", () => {
  const f = normalizarFila({ canal: "agencia", agencia_id: "ag-1", visitas: "12", plantillas: 7, elecciones: "3", pedidos: 2.9, pagados: -4, formularios: null, entregados: "x" });
  assert.deepEqual(f, { canal: "agencia", agenciaId: "ag-1", visitas: 12, plantillas: 7, elecciones: 3, pedidos: 2, pagados: 0, formularios: 0, entregados: 0 });
});

test("filas raras no lanzan y caen en «sin clasificar»", () => {
  for (const basura of [null, undefined, 5, "x", [], { canal: "inventado" }]) {
    assert.doesNotThrow(() => normalizarFila(basura));
    assert.equal(normalizarFila(basura).canal, "sin_clasificar");
  }
});

test("las etapas son monótonas: nunca más pagados que pedidos ni más elecciones que plantillas", () => {
  const { fila: f, ajustes } = volverMonotona(fila({ visitas: 10, plantillas: 12, elecciones: 15, pedidos: 4, pagados: 6, formularios: 5, entregados: 9 }));
  assert.ok(f.plantillas <= f.visitas);
  assert.ok(f.elecciones <= f.plantillas);
  assert.ok(f.pagados <= f.pedidos);
  assert.ok(f.formularios <= f.pedidos);
  assert.ok(f.entregados <= Math.min(f.pagados, f.formularios));
  assert.ok(ajustes.length > 0, "dice qué tuvo que ajustar");
});

test("un embudo coherente no se toca", () => {
  const original = fila({ visitas: 100, plantillas: 40, elecciones: 10, pedidos: 8, pagados: 6, formularios: 5, entregados: 3 });
  const { fila: f, ajustes } = volverMonotona(original);
  assert.deepEqual(f, original);
  assert.deepEqual(ajustes, []);
});

test("las tasas no dividen entre cero ni pasan de 100", () => {
  assert.equal(tasa(5, 0), null);
  assert.equal(tasa(0, 0), null);
  assert.equal(tasa(1, 3), 33.3);
  assert.equal(tasa(7, 7), 100);
  assert.equal(tasa(9, 3), 100);
  const c = conversiones(fila());
  assert.deepEqual(Object.values(c), [null, null, null, null, null]);
});

test("las conversiones de un embudo real", () => {
  const c = conversiones(fila({ visitas: 200, plantillas: 80, elecciones: 20, pedidos: 10, pagados: 5, formularios: 8, entregados: 4 }));
  assert.equal(c.verPlantilla, 40);
  assert.equal(c.elegir, 25);
  assert.equal(c.pagar, 50);
  assert.equal(c.completarFormulario, 80);
  assert.equal(c.entregar, 80);
});

test("por canal suma las agencias y ordena por pedidos", () => {
  const filas = [
    fila({ canal: "agencia", agenciaId: "a", visitas: 10, plantillas: 5, elecciones: 2, pedidos: 2, pagados: 1 }),
    fila({ canal: "agencia", agenciaId: "b", visitas: 20, plantillas: 8, elecciones: 3, pedidos: 3, pagados: 3 }),
    fila({ canal: "web", pedidos: 9, pagados: 4 }),
    fila({ canal: "anuncio", visitas: 50, plantillas: 10, elecciones: 1, pedidos: 1 }),
  ];
  const r = porCanal(filas);
  assert.deepEqual(r.map((x) => x.canal), ["web", "agencia", "anuncio"]);
  const ag = r.find((x) => x.canal === "agencia")!;
  assert.deepEqual([ag.visitas, ag.plantillas, ag.elecciones, ag.pedidos, ag.pagados], [30, 13, 5, 5, 4]);
});

test("por agencia ignora lo que no tiene agencia y ordena por pedidos", () => {
  const filas = [
    fila({ canal: "agencia", agenciaId: "a", pedidos: 1 }),
    fila({ canal: "agencia", agenciaId: "b", pedidos: 5 }),
    fila({ canal: "web", pedidos: 99 }),
  ];
  assert.deepEqual(porAgencia(filas).map((x) => x.agenciaId), ["b", "a"]);
});

test("sumar cubre todas las etapas", () => {
  const t = sumar([fila(Object.fromEntries(ETAPAS.map((e) => [e.id, 1]))), fila(Object.fromEntries(ETAPAS.map((e) => [e.id, 2])))], "web");
  for (const e of ETAPAS) assert.equal(t[e.id], 3, e.id);
});

test("el repaso diario purga las visitas con su latido, sin tocar pedidos", () => {
  const src = readFileSync(path.join(raiz, "src/app/api/cron/vencimientos/route.ts"), "utf8");
  assert.match(src, /rpc\("purgar_visitas_espacio"/);
  assert.match(src, /nombre: "purga_visitas_espacio"/);
  assert.doesNotMatch(src, /from\("visitas_espacio"\)\.delete/, "la purga debe pasar por la función, que resume antes de borrar");
});

test("la función de purga solo toca visitas_espacio y resume lo que borra", () => {
  const sql = readFileSync(path.join(raiz, "supabase/migrations/20261209090000_visitas-espacio-y-embudo.sql"), "utf8");
  const funcion = /create or replace function public\.purgar_visitas_espacio[\s\S]*?\$\$;/.exec(sql)?.[0] ?? "";
  assert.match(funcion, /delete from public\.visitas_espacio/);
  assert.match(funcion, /returning dia, canal, agencia_id, evento/, "lo que borra debe ser exactamente lo que resume");
  assert.doesNotMatch(funcion, /pedidos|pagos|clientes/, "la purga no debe tocar pedidos ni pagos");
});

test("el embudo solo lo ve el equipo: la función corre con los permisos de quien llama", () => {
  const sql = readFileSync(path.join(raiz, "supabase/migrations/20261209090000_visitas-espacio-y-embudo.sql"), "utf8");
  assert.match(sql, /security invoker/);
  assert.match(sql, /revoke all on function public\.embudo_canales[^;]*from public, anon/);
  assert.match(sql, /on public\.visitas_espacio\s+for select to authenticated using \(public\.es_del_equipo\(\)\)/);
});
