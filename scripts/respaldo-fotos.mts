/**
 * COPIA INCREMENTAL DE LAS FOTOS Y VIDEOS DE LOS CLIENTES
 * =========================================================
 * Baja de Supabase Storage (bucket `fotos-pedidos`) lo que todavía no está en
 * una carpeta de tu computadora. Es incremental: la primera vez baja todo;
 * después solo lo nuevo, que es lo que se puede correr seguido sin gastar el
 * cupo de datos de Supabase. No borra nada de la copia (ver src/lib/respaldo.ts).
 *
 * NO es SQL: se ejecuta en la terminal, dentro de la carpeta del proyecto,
 * con un .env.local con las claves del proyecto:
 *
 *   npm run respaldo:fotos:simular                 # ver qué bajaría, sin bajar
 *   npm run respaldo:fotos                         # copiar a ./respaldo-fotos
 *   npm run respaldo:fotos -- /ruta/a/otra/carpeta
 *
 * La carpeta contiene archivos de clientes: guárdala FUERA del repositorio
 * (el .gitignore ya ignora respaldo-fotos/) y en un disco o nube cifrados.
 * Requiere Node 22.6 o superior.
 */

import { createClient } from "@supabase/supabase-js";
import { mkdir, readdir, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { BUCKET } from "../src/lib/fotos.ts";
import {
  planificarCopiaDeFotos, pesoLegible, rutaLocalSegura, type ArchivoRemoto,
} from "../src/lib/respaldo.ts";

const simular = process.argv.includes("--simular");
const carpeta = path.resolve(process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "respaldo-fotos");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const clave = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;
if (!url || !clave) {
  console.error("Falta el archivo .env.local con NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SECRET_KEY.");
  process.exit(1);
}

const supabase = createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } });
const POR_PAGINA = 1000;

/** Todo el bucket, carpeta por carpeta (Storage lista un nivel a la vez). */
async function listarTodo(prefijo = ""): Promise<ArchivoRemoto[]> {
  const encontrados: ArchivoRemoto[] = [];
  for (let desde = 0; ; desde += POR_PAGINA) {
    const { data, error } = await supabase.storage.from(BUCKET).list(prefijo, { limit: POR_PAGINA, offset: desde });
    if (error) throw new Error(`No se pudo listar «${prefijo || "/"}»: ${error.message}`);
    for (const e of data ?? []) {
      const ruta = prefijo ? `${prefijo}/${e.name}` : e.name;
      // Las carpetas vienen sin `id`; los archivos, con él.
      if (e.id === null) encontrados.push(...(await listarTodo(ruta)));
      else encontrados.push({ ruta, bytes: Number((e.metadata as { size?: number } | null)?.size ?? 0) });
    }
    if ((data ?? []).length < POR_PAGINA) break;
  }
  return encontrados;
}

/** Lo que ya está en la copia (ruta → bytes). */
async function listarLocal(base: string, sub = ""): Promise<Map<string, number>> {
  const mapa = new Map<string, number>();
  let entradas;
  try {
    entradas = await readdir(path.join(base, sub), { withFileTypes: true });
  } catch {
    return mapa;
  }
  for (const e of entradas) {
    const ruta = sub ? `${sub}/${e.name}` : e.name;
    if (e.isDirectory()) for (const [k, v] of await listarLocal(base, ruta)) mapa.set(k, v);
    else if (!e.name.endsWith(".parcial")) mapa.set(ruta, (await stat(path.join(base, ruta))).size);
  }
  return mapa;
}

console.log(`Bucket «${BUCKET}» → ${carpeta}`);
console.log(simular ? "SIMULACIÓN: no se baja nada.\n" : "");

const remotos = await listarTodo();
const locales = await listarLocal(carpeta);
const plan = planificarCopiaDeFotos(remotos, locales, carpeta);
const pesoPendiente = plan.descargar.reduce((s, a) => s + a.bytes, 0);

console.log(`En la nube: ${remotos.length} archivos · ya copiados: ${plan.yaCopiados} · derivados omitidos: ${plan.derivados}`);
console.log(`Por bajar: ${plan.descargar.length} archivos (${pesoLegible(pesoPendiente)})`);
if (plan.soloEnCopia.length) console.log(`Solo en la copia (ya no en la nube; se conservan): ${plan.soloEnCopia.length}`);
if (plan.rechazados.length) console.log(`⚠️  Rutas rechazadas por inseguras: ${plan.rechazados.length}`);

if (simular || plan.descargar.length === 0) {
  console.log(plan.descargar.length === 0 ? "\n✅ La copia está al día." : "\nNada se bajó (simulación).");
  process.exit(0);
}

let bajados = 0;
let fallidos = 0;
for (const archivo of plan.descargar) {
  const destino = rutaLocalSegura(carpeta, archivo.ruta)!;
  const { data, error } = await supabase.storage.from(BUCKET).download(archivo.ruta);
  if (error || !data) {
    fallidos++;
    console.error(`  ✗ ${archivo.ruta}: ${error?.message ?? "sin datos"}`);
    continue;
  }
  await mkdir(path.dirname(destino), { recursive: true });
  // Primero a un archivo «.parcial»: una copia cortada a medias nunca se confunde con una buena.
  const parcial = `${destino}.parcial`;
  await writeFile(parcial, Buffer.from(await data.arrayBuffer()), { mode: 0o600 });
  await rename(parcial, destino);
  bajados++;
  if (bajados % 25 === 0) console.log(`  … ${bajados}/${plan.descargar.length}`);
}

console.log(`\n${fallidos ? "⚠️ " : "✅"} Bajados: ${bajados}${fallidos ? ` · con error: ${fallidos} (vuelve a correrlo: retoma donde quedó)` : ""}`);
process.exit(fallidos ? 1 : 0);
