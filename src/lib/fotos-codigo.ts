/**
 * LAS FOTOS DE UN HTML QUE LAS CARGA DESDE UN BLOQUE APARTE
 * ===========================================================
 * Algunos HTML exportados no ponen `src` en sus `<img>`: marcan cada foto con
 * `data-img="N"` y, al final del archivo, llaman a
 *
 *     __xvFotos({ 2: "{{MEDIO_6CFC…}}", 3: "{{MEDIO_3962…}}", … });
 *
 * que reparte las fotos por su número. Como las imágenes no están en un
 * `src`, el analizador de plantillas no las ve como campos editables y no
 * había dónde cambiarlas sin tocar el código.
 *
 * Este módulo es PURO: lee ese bloque, lista las fotos con su texto
 * alternativo y devuelve el HTML con una foto cambiada. Quien lo llama sube
 * el archivo y pasa el valor nuevo (un `data:` o un marcador `{{MEDIO_…}}`).
 */

export interface FotoDelCodigo {
  /** El número del `data-img` (la clave del bloque). */
  clave: string;
  /** Lo que hay hoy: marcador `{{MEDIO_…}}`, `data:…`, o una dirección. */
  valor: string;
  tipo: "medio" | "datos" | "direccion";
  /** Para un marcador, su id (sirve para buscar la vista previa). */
  medioId?: string;
  /** El texto alternativo del `<img>`, para saber de qué foto se trata. */
  alt: string;
}

/** Un valor que se puede escribir dentro de comillas dobles sin escapar nada. */
const VALOR_SEGURO = /^[^"\\\r\n]+$/;

const LLAMADA = /__xvFotos\(\s*\{/g;
const ENTRADA = /\s*(?:(\d+)|"([^"]+)")\s*:\s*"([^"\\\r\n]*)"\s*,?/y;

interface EntradaEnBloque {
  clave: string;
  valor: string;
  /** Dónde empieza y termina el valor, SIN las comillas. */
  desde: number;
  hasta: number;
}

/** Las entradas `clave: "valor"` del primer `__xvFotos({ … })` del código. */
function entradasDelBloque(html: string): EntradaEnBloque[] {
  LLAMADA.lastIndex = 0;
  const abre = LLAMADA.exec(html);
  if (!abre) return [];

  const entradas: EntradaEnBloque[] = [];
  let pos = abre.index + abre[0].length;
  for (;;) {
    ENTRADA.lastIndex = pos;
    const m = ENTRADA.exec(html);
    if (!m) break;
    const valor = m[3];
    const finEntrada = ENTRADA.lastIndex;
    // El valor termina justo antes de su comilla de cierre (y de la coma, si hay).
    const hasta = html.lastIndexOf('"', finEntrada - 1);
    entradas.push({ clave: m[1] ?? m[2], valor, desde: hasta - valor.length, hasta });
    pos = finEntrada;
  }
  return entradas;
}

/** `data-img` → alt, de las etiquetas `<img>` del código. */
function altsPorClave(html: string): Map<string, string> {
  const alts = new Map<string, string>();
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const etiqueta = m[0];
    const clave = /\bdata-img\s*=\s*"([^"]*)"/i.exec(etiqueta)?.[1];
    if (clave === undefined || alts.has(clave)) continue;
    alts.set(clave, /\balt\s*=\s*"([^"]*)"/i.exec(etiqueta)?.[1]?.trim() ?? "");
  }
  return alts;
}

function clasificar(valor: string): Pick<FotoDelCodigo, "tipo" | "medioId"> {
  const medio = /^\{\{\s*MEDIO_([0-9A-F]{16})\s*\}\}$/.exec(valor.trim());
  if (medio) return { tipo: "medio", medioId: medio[1] };
  if (/^data:/i.test(valor.trim())) return { tipo: "datos" };
  return { tipo: "direccion" };
}

/** Las fotos del bloque, en el orden en que están, sin repetir clave. */
export function fotosDelCodigo(html: string): FotoDelCodigo[] {
  if (!html) return [];
  const alts = altsPorClave(html);
  const vistas = new Set<string>();
  const fotos: FotoDelCodigo[] = [];
  for (const e of entradasDelBloque(html)) {
    if (vistas.has(e.clave)) continue;
    vistas.add(e.clave);
    fotos.push({ clave: e.clave, valor: e.valor, ...clasificar(e.valor), alt: alts.get(e.clave) ?? "" });
  }
  return fotos;
}

/**
 * El HTML con la foto `clave` apuntando a `valor` (un `data:` o un marcador).
 * Devuelve null si la clave no está en el bloque o el valor no se puede
 * escribir de forma segura entre comillas.
 */
export function conFotoCambiada(html: string, clave: string, valor: string): string | null {
  if (!VALOR_SEGURO.test(valor)) return null;
  const entrada = entradasDelBloque(html).find((e) => e.clave === clave);
  if (!entrada) return null;
  return html.slice(0, entrada.desde) + valor + html.slice(entrada.hasta);
}

/* ============================================================
   LA MÚSICA DEL DISEÑO
   ============================================================
   El mismo patrón, para la canción: `__xvMusica("{{MEDIO_…}}")` al final del
   archivo. Una sola pista; se cambia igual que una foto. */

const LLAMADA_MUSICA = /__xvMusica\(\s*"([^"\\\r\n]*)"\s*\)/;

export interface MusicaDelCodigo {
  valor: string;
  tipo: "medio" | "datos" | "direccion";
  medioId?: string;
}

/** La canción del bloque `__xvMusica("…")`, o null si el código no lo tiene. */
export function musicaDelCodigo(html: string): MusicaDelCodigo | null {
  if (!html) return null;
  const m = LLAMADA_MUSICA.exec(html);
  if (!m) return null;
  return { valor: m[1], ...clasificar(m[1]) };
}

/** El HTML con la canción apuntando a `valor`; null si no hay bloque o el valor no es seguro. */
export function conMusicaCambiada(html: string, valor: string): string | null {
  if (!VALOR_SEGURO.test(valor)) return null;
  const m = LLAMADA_MUSICA.exec(html);
  if (!m) return null;
  const desde = m.index + m[0].indexOf('"') + 1;
  return html.slice(0, desde) + valor + html.slice(desde + m[1].length);
}
