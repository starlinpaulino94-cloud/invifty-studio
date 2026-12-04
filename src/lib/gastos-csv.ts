import { slugDeCampana, type Canal } from "./canales";
import { fechaIso, redondear, validarGasto, type GastoValidado, type Moneda } from "./gastos";

/**
 * IMPORTAR GASTO DESDE EL CSV DE LA PLATAFORMA DE ANUNCIOS
 * =========================================================
 * Meta, TikTok y Google exportan el gasto por campaña y día. Aquí se lee ese
 * CSV, se adivina qué columna es cuál (y se deja corregir), y se valida TODO
 * antes de guardar nada:
 *   · un archivo con una sola fila rota se rechaza entero, con el número de
 *     fila y qué pasó: nunca queda guardado «a medias»;
 *   · las filas del mismo día y campaña (varios conjuntos de anuncios) se suman;
 *   · cada fila lleva una huella (canal, plataforma, campaña, periodo): importar
 *     dos veces el mismo archivo no duplica gasto.
 *
 * Todo puro: la pantalla muestra la vista previa con las mismas funciones que
 * usa el servidor para guardar.
 */

const MAX_BYTES = 2_000_000;
const MAX_FILAS = 20_000;
const MAX_ERRORES_MOSTRADOS = 8;

/** Lee un CSV (comillas, comas dentro de comillas, saltos de línea, BOM, «;» o tabulador). */
export function parsearCsv(entrada: string): string[][] {
  if (typeof entrada !== "string") return [];
  let t = entrada.length > MAX_BYTES ? entrada.slice(0, MAX_BYTES) : entrada;
  if (t.charCodeAt(0) === 0xfeff) t = t.slice(1);

  const primera = t.split(/\r?\n/, 1)[0] ?? "";
  const cuenta = (c: string) => (primera.match(new RegExp(`\\${c}`, "g")) ?? []).length;
  const separador = [",", ";", "\t"].reduce((mejor, c) => (cuenta(c) > cuenta(mejor) ? c : mejor), ",");

  const filas: string[][] = [];
  let fila: string[] = [];
  let celda = "";
  let entreComillas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (entreComillas) {
      if (c === '"') {
        if (t[i + 1] === '"') { celda += '"'; i++; } else entreComillas = false;
      } else celda += c;
    } else if (c === '"') entreComillas = true;
    else if (c === separador) { fila.push(celda); celda = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      fila.push(celda); celda = "";
      if (fila.some((x) => x.trim() !== "")) filas.push(fila);
      fila = [];
      if (filas.length > MAX_FILAS) return filas;
    } else celda += c;
  }
  fila.push(celda);
  if (fila.some((x) => x.trim() !== "")) filas.push(fila);
  return filas.map((f) => f.map((x) => x.trim()));
}

/* ---------- números y fechas ---------- */

/** «1,234.56», «1.234,56», «1234,56», «RD$ 1,234», «$1.234» → número; null si no lo es. */
export function numeroDeTexto(valor: string): number | null {
  let t = (valor ?? "").replace(/[^\d.,\-]/g, "");
  if (!t || !/\d/.test(t)) return null;
  const negativo = t.startsWith("-");
  t = t.replace(/-/g, "");
  const punto = t.lastIndexOf(".");
  const coma = t.lastIndexOf(",");
  if (punto >= 0 && coma >= 0) {
    // El último separador es el decimal.
    t = punto > coma ? t.replace(/,/g, "") : t.replace(/\./g, "").replace(",", ".");
  } else if (coma >= 0) {
    // «1,234» (miles) o «12,5» (decimal): tres dígitos exactos tras una sola coma = miles.
    t = /^\d{1,3}(,\d{3})+$/.test(t) ? t.replace(/,/g, "") : t.replace(",", ".");
  } else if (punto >= 0 && /^\d{1,3}(\.\d{3}){2,}$/.test(t)) {
    t = t.replace(/\./g, "");
  }
  const n = Number(t);
  return Number.isFinite(n) ? (negativo ? -n : n) : null;
}

export type FormatoFecha = "DMY" | "MDY";

/** ¿El archivo escribe 03/04/2026 como día/mes (lo normal en RD) o mes/día? Se decide mirando TODAS las fechas. */
export function detectarFormatoFechas(valores: string[]): FormatoFecha {
  let dmy = false;
  let mdy = false;
  for (const v of valores) {
    const m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-]\d{2,4}$/.exec(v.trim());
    if (!m) continue;
    if (Number(m[1]) > 12) dmy = true;
    if (Number(m[2]) > 12) mdy = true;
  }
  return mdy && !dmy ? "MDY" : "DMY";
}

/** «2026-12-01», «2026/12/01», «01/12/2026», «2026-12-01T00:00:00» → AAAA-MM-DD; null si no es fecha. */
export function fechaDeTexto(valor: string, formato: FormatoFecha = "DMY"): string | null {
  const t = (valor ?? "").trim();
  let m = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})(?:[T\s].*)?$/.exec(t);
  let a: string, mes: string, d: string;
  if (m) [, a, mes, d] = m as unknown as string[];
  else {
    m = /^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/.exec(t);
    if (!m) return null;
    const [, p, s, y] = m as unknown as string[];
    a = y!;
    [d, mes] = formato === "DMY" ? [p!, s!] : [s!, p!];
  }
  const iso = `${a}-${String(mes).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return fechaIso(iso) === null ? null : iso;
}

/* ---------- mapeo de columnas ---------- */

export interface MapeoCsv {
  campana: number;
  desde: number;
  /** -1 = el archivo es diario: «hasta» es el mismo día. */
  hasta: number;
  monto: number;
}

const PISTAS: Record<keyof MapeoCsv, RegExp> = {
  campana: /campa[nñ]a|campaign/i,
  desde: /^(day|date|d[ií]a|fecha|reporting starts|inicio|desde|start|comienzo)/i,
  hasta: /(reporting ends|^fin$|^hasta|^end|finaliza)/i,
  monto: /(amount spent|spend|cost|gasto|importe|monto|costo|total spent)/i,
};

/** Adivina qué columna es cuál por su nombre. -1 = no se encontró. */
export function adivinarMapeo(cabeceras: string[]): MapeoCsv {
  const buscar = (re: RegExp, excluir: number[] = []) => cabeceras.findIndex((c, i) => !excluir.includes(i) && re.test(c));
  const campana = buscar(PISTAS.campana);
  const hasta = buscar(PISTAS.hasta);
  const desde = buscar(PISTAS.desde, [hasta]);
  const monto = buscar(PISTAS.monto, [campana, desde, hasta]);
  return { campana, desde, hasta, monto };
}

/* ---------- validar y armar ---------- */

export interface OpcionesImportacion {
  canal: Canal;
  plataforma: string;
  moneda: Moneda;
  tasaCambio: number | null;
  agenciaId: string | null;
}

export interface FilaImportable extends GastoValidado {
  huella: string;
}

export type ResultadoImportacion =
  | { ok: true; filas: FilaImportable[]; omitidasSinGasto: number; totalDop: number }
  | { ok: false; errores: string[]; totalErrores: number };

/**
 * La clave de «mismo periodo + misma campaña»: lo que decide si un gasto ya
 * estaba. Es un texto legible (no un hash) para poder usarla igual en el
 * navegador, donde se enseña la vista previa, y en el servidor, donde se guarda.
 * NO incluye el monto: un archivo corregido no debe duplicar lo ya cargado.
 */
export function huellaDeImportacion(g: Pick<GastoValidado, "canal" | "agenciaId" | "plataforma" | "campana" | "desde" | "hasta" | "moneda">): string {
  return ["csv", g.canal, g.agenciaId ?? "", g.plataforma ?? "", g.campana ?? "", g.desde, g.hasta, g.moneda].join("|");
}

export function filasDeImportacion(tabla: string[][], mapeo: MapeoCsv, opciones: OpcionesImportacion): ResultadoImportacion {
  const errores: string[] = [];
  const error = (n: number, msg: string) => errores.push(`Fila ${n}: ${msg}`);

  if (tabla.length < 2) {
    return { ok: false, errores: ["El archivo no tiene filas de datos (solo la cabecera o está vacío)."], totalErrores: 1 };
  }
  if (tabla.length - 1 > MAX_FILAS) {
    return { ok: false, errores: [`El archivo tiene más de ${MAX_FILAS} filas. Divídelo por periodos.`], totalErrores: 1 };
  }
  for (const [nombre, col] of [["campaña", mapeo.campana], ["fecha", mapeo.desde], ["gasto", mapeo.monto]] as const) {
    if (!Number.isInteger(col) || col < 0 || col >= tabla[0]!.length) {
      return { ok: false, errores: [`Falta indicar qué columna es la de ${nombre}.`], totalErrores: 1 };
    }
  }

  const datos = tabla.slice(1);
  const formato = detectarFormatoFechas(datos.flatMap((f) => [f[mapeo.desde] ?? "", mapeo.hasta >= 0 ? f[mapeo.hasta] ?? "" : ""]));

  const acumulado = new Map<string, FilaImportable>();
  let omitidasSinGasto = 0;

  datos.forEach((fila, i) => {
    const n = i + 2; // fila del archivo (la 1 es la cabecera)
    const primera = (fila[0] ?? "").toLowerCase();
    // Filas de total que exportan las plataformas: no son gasto de una campaña.
    if (/^(total|totales|sum)\b/.test(primera) || /^(total|totales)\b/.test((fila[mapeo.campana] ?? "").toLowerCase())) return;

    const montoCrudo = fila[mapeo.monto] ?? "";
    if (montoCrudo.trim() === "") return error(n, "el gasto está vacío.");
    const monto = numeroDeTexto(montoCrudo);
    if (monto === null) return error(n, `el gasto «${montoCrudo}» no es un número.`);
    if (monto < 0) return error(n, "el gasto es negativo.");
    if (monto === 0) { omitidasSinGasto++; return; }

    const desde = fechaDeTexto(fila[mapeo.desde] ?? "", formato);
    if (!desde) return error(n, `la fecha «${fila[mapeo.desde] ?? ""}» no es válida.`);
    let hasta = desde;
    if (mapeo.hasta >= 0) {
      const h = fechaDeTexto(fila[mapeo.hasta] ?? "", formato);
      if (!h) return error(n, `la fecha final «${fila[mapeo.hasta] ?? ""}» no es válida.`);
      hasta = h;
    }

    const campana = slugDeCampana(fila[mapeo.campana] ?? "");
    if (!campana) return error(n, "la campaña está vacía.");

    const v = validarGasto({
      canal: opciones.canal, agenciaId: opciones.agenciaId, plataforma: opciones.plataforma, campana,
      desde, hasta, monto, moneda: opciones.moneda, tasaCambio: opciones.tasaCambio, nota: "Importado de CSV",
    });
    if (!v.ok) return error(n, v.error);

    const huella = huellaDeImportacion(v.gasto);
    const previa = acumulado.get(huella);
    if (previa) {
      // Varias filas del mismo día y campaña (conjuntos de anuncios): se suman.
      previa.monto = redondear(previa.monto + v.gasto.monto);
      previa.montoDop = redondear(previa.montoDop + v.gasto.montoDop);
    } else acumulado.set(huella, { ...v.gasto, huella });
  });

  if (errores.length > 0) {
    return { ok: false, errores: errores.slice(0, MAX_ERRORES_MOSTRADOS), totalErrores: errores.length };
  }
  if (acumulado.size === 0) {
    return { ok: false, errores: ["Ninguna fila tiene gasto mayor que cero."], totalErrores: 1 };
  }
  const filas = [...acumulado.values()];
  return { ok: true, filas, omitidasSinGasto, totalDop: redondear(filas.reduce((s, f) => s + f.montoDop, 0)) };
}
