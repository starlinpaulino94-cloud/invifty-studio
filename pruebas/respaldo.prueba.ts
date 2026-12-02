import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import os from "node:os";
import path from "node:path";

import { esDerivado, pesoLegible, planificarCopiaDeFotos, rutaLocalSegura } from "@/lib/respaldo";

/**
 * LOS RESPALDOS
 * ==============
 * Un respaldo que no sirve es peor que no tenerlo: da la falsa seguridad de
 * que se puede volver. Aquí se prueba lo que decide si una copia vale
 * (el verificador) y la copia incremental de las fotos.
 */

/* ---------- La copia incremental de fotos ---------- */

test("los derivados no se copian: se regeneran", () => {
  assert.equal(esDerivado("p1/derivados/web-foto.webp"), true);
  assert.equal(esDerivado("p1/foto.jpg"), false);
  assert.equal(esDerivado("plantillas/abc/derivados-fotos.png"), false, "solo la carpeta exacta");
});

test("una ruta de la nube no puede escapar de la carpeta de la copia", () => {
  const base = path.join(os.tmpdir(), "copia");
  assert.equal(rutaLocalSegura(base, "p1/foto.jpg"), path.join(base, "p1", "foto.jpg"));
  for (const mala of ["../fuera.jpg", "p1/../../fuera.jpg", "/etc/passwd", "C:\\win\\x", "p1//x", "", "a\0b", "./x", "p1/./x"]) {
    assert.equal(rutaLocalSegura(base, mala), null, `«${mala}» debía rechazarse`);
  }
});

test("solo baja lo que falta o cambió de tamaño", () => {
  const remotos = [
    { ruta: "p1/a.jpg", bytes: 100 },
    { ruta: "p1/b.jpg", bytes: 200 },
    { ruta: "p1/derivados/web-a.jpg.webp", bytes: 10 },
    { ruta: "p2/c.mp4", bytes: 5000 },
  ];
  const locales = new Map([["p1/a.jpg", 100], ["p1/b.jpg", 150]]);
  const plan = planificarCopiaDeFotos(remotos, locales, "/copia");
  assert.deepEqual(plan.descargar.map((a) => a.ruta), ["p1/b.jpg", "p2/c.mp4"]);
  assert.equal(plan.yaCopiados, 1);
  assert.equal(plan.derivados, 1);
});

test("nunca se borra de la copia lo que ya no está en la nube", () => {
  const plan = planificarCopiaDeFotos(
    [{ ruta: "p1/a.jpg", bytes: 100 }],
    new Map([["p1/a.jpg", 100], ["p0/borrada.jpg", 7]]),
    "/copia"
  );
  assert.deepEqual(plan.soloEnCopia, ["p0/borrada.jpg"]);
  assert.equal(plan.descargar.length, 0);
});

test("una ruta insegura de la nube se rechaza y no se baja", () => {
  const plan = planificarCopiaDeFotos([{ ruta: "../x.jpg", bytes: 1 }, { ruta: "p1/ok.jpg", bytes: 1 }], new Map(), "/copia");
  assert.deepEqual(plan.rechazados, ["../x.jpg"]);
  assert.deepEqual(plan.descargar.map((a) => a.ruta), ["p1/ok.jpg"]);
});

test("el peso se dice legible", () => {
  assert.equal(pesoLegible(500), "500 B");
  assert.equal(pesoLegible(2048), "2 KB");
  assert.equal(pesoLegible(1.5 * 1024 ** 2), "1.5 MB");
  assert.equal(pesoLegible(3 * 1024 ** 3), "3.0 GB");
});

/* ---------- El verificador del volcado ---------- */

const VERIFICADOR = path.resolve("scripts/verificar-respaldo.sh");
const TABLAS = ["equipo", "clientes", "pedidos", "pagos", "formularios", "invitaciones", "invitados", "confirmaciones", "hogares"];

/** Un volcado de mentira con la forma de uno de pg_dump (dos volcados seguidos, como el real). */
function volcado(opciones: { sinTabla?: string; sinDatos?: string; cortado?: boolean; pequeno?: boolean } = {}): string {
  const cierre = "--\n-- PostgreSQL database dump complete\n--\n";
  let texto = `-- PostgreSQL database dump\nCOPY auth.users (id, email) FROM stdin;\nx\tuno@ejemplo.test\n\\.\n${cierre}\n`;
  texto += "-- PostgreSQL database dump\nCREATE SCHEMA public;\n";
  for (const t of TABLAS) {
    if (t !== opciones.sinTabla) texto += `CREATE TABLE public.${t} (\n    id uuid NOT NULL,\n    nota text\n);\n`;
    if (t !== opciones.sinDatos) texto += `COPY public.${t} (id, nota) FROM stdin;\n${"fila de ejemplo con texto suficiente\t".repeat(4)}\n\\.\n`;
  }
  if (!opciones.pequeno) texto += `-- relleno\n${"-- ".padEnd(60, "x")}\n`.repeat(40);
  if (!opciones.cortado) texto += cierre;
  return texto;
}

function verificar(texto: string | Buffer, nombre = "respaldo.sql.gz") {
  const dir = mkdtempSync(path.join(os.tmpdir(), "verif-"));
  try {
    const archivo = path.join(dir, nombre);
    writeFileSync(archivo, nombre.endsWith(".gz") && typeof texto === "string" ? gzipSync(texto) : texto);
    return spawnSync("bash", [VERIFICADOR, archivo], { encoding: "utf8" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("un volcado completo pasa", () => {
  const r = verificar(volcado());
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /9 tablas del negocio presentes/);
});

test("también se verifica un .sql sin comprimir", () => {
  assert.equal(verificar(volcado(), "respaldo.sql").status, 0);
});

test("a un volcado al que le falta una tabla del negocio se le dice cuál", () => {
  const r = verificar(volcado({ sinTabla: "pedidos" }));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /pedidos \(estructura\)/);
});

test("a un volcado sin la sección de datos de una tabla se le dice cuál", () => {
  const r = verificar(volcado({ sinDatos: "clientes" }));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /clientes \(datos\)/);
});

test("un volcado cortado a medias se rechaza aunque el primer volcado (los usuarios) cerró bien", () => {
  const r = verificar(volcado({ cortado: true }));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /se cortó a medias/);
});

test("un archivo diminuto o que no es gzip no pasa", () => {
  assert.equal(verificar("-- PostgreSQL database dump\n").status, 1);
  assert.equal(verificar(Buffer.from("esto no es gzip"), "respaldo.sql.gz").status, 1);
});

test("sin archivo, el verificador avisa en vez de callar", () => {
  const r = spawnSync("bash", [VERIFICADOR], { encoding: "utf8" });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /Uso:/);
});
