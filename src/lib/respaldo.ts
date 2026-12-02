import path from "node:path";

/**
 * COPIA DE LAS FOTOS — la lógica pura
 * ====================================
 * El respaldo de la base no incluye Storage: las fotos y videos de los
 * clientes son SUS archivos y no hay forma de volver a pedirlos. Esta copia
 * baja solo lo que falta, para que correrla seguido no cueste lo mismo que
 * la primera vez (la salida de datos de Supabase tiene cupo).
 *
 * Reglas:
 *  · Se copia el ORIGINAL. Los derivados (`<pedido>/derivados/…`: la versión
 *    web y la miniatura) se regeneran con `scripts/generar-derivados.mts`.
 *  · Es incremental: un archivo ya copiado, con el mismo tamaño, no se baja.
 *  · NUNCA se borra nada de la copia, aunque ya no exista en Supabase: una
 *    copia que imita los borrados deja de ser una copia. Lo que el cliente
 *    pidió eliminar caduca con la copia (docs/privacidad-y-retencion.md).
 *  · La ruta viene de la nube, no de nosotros: no puede escapar de la carpeta.
 */

export interface ArchivoRemoto {
  /** Ruta dentro del bucket: `<pedido>/foto-1.jpg`. */
  ruta: string;
  bytes: number;
}

/** Los derivados se regeneran: no hace falta guardarlos. */
export function esDerivado(ruta: string): boolean {
  return ruta.split("/").includes("derivados");
}

/**
 * La ruta en disco donde va un archivo, o null si la ruta de la nube intenta
 * salirse de la carpeta (`..`, absoluta, vacía, con bytes nulos).
 */
export function rutaLocalSegura(carpeta: string, ruta: string): string | null {
  if (!ruta || ruta.includes("\0") || ruta.includes("\\") || path.isAbsolute(ruta) || /^[a-zA-Z]:/.test(ruta)) return null;
  const partes = ruta.split("/");
  if (partes.some((p) => p === ".." || p === "." || p === "")) return null;
  const base = path.resolve(carpeta);
  const destino = path.resolve(base, ...partes);
  return destino.startsWith(base + path.sep) ? destino : null;
}

export interface PlanDeCopia {
  /** Lo que hay que bajar: no está, o cambió de tamaño. */
  descargar: ArchivoRemoto[];
  /** Ya copiados y sin cambios. */
  yaCopiados: number;
  /** Derivados que se omiten a propósito. */
  derivados: number;
  /** Rutas de la nube que no se pueden guardar con seguridad. */
  rechazados: string[];
  /** En la copia pero ya no en la nube: se CONSERVAN. */
  soloEnCopia: string[];
}

/**
 * Qué hay que bajar. `locales` son los archivos que ya están en la copia
 * (ruta → bytes).
 */
export function planificarCopiaDeFotos(
  remotos: ArchivoRemoto[],
  locales: Map<string, number>,
  carpeta: string
): PlanDeCopia {
  const plan: PlanDeCopia = { descargar: [], yaCopiados: 0, derivados: 0, rechazados: [], soloEnCopia: [] };
  const vistos = new Set<string>();

  for (const r of remotos) {
    if (esDerivado(r.ruta)) {
      plan.derivados++;
      continue;
    }
    if (rutaLocalSegura(carpeta, r.ruta) === null) {
      plan.rechazados.push(r.ruta);
      continue;
    }
    vistos.add(r.ruta);
    if (locales.get(r.ruta) === r.bytes) plan.yaCopiados++;
    else plan.descargar.push(r);
  }

  plan.soloEnCopia = [...locales.keys()].filter((ruta) => !vistos.has(ruta)).sort();
  return plan;
}

/** Peso legible: 1.5 MB, 320 KB. */
export function pesoLegible(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}
