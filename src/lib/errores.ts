import { createHash } from "node:crypto";
import { redactar } from "./registro";

/**
 * LA LÓGICA PURA DEL MONITOREO DE ERRORES
 * ========================================
 * Hasta ahora un error del servidor quedaba en el log de Vercel (si alguien
 * lo miraba) y uno del navegador no quedaba en ningún sitio: un invitado
 * con la invitación rota en su teléfono simplemente se iba. Esto decide qué
 * se guarda de un error, cómo se agrupa con los demás iguales y cuándo
 * merece un aviso.
 *
 * REGLA DE ORO (la misma de lib/registro.ts): del error se guarda QUÉ se
 * rompió y DÓNDE, nunca QUIÉN lo estaba usando. Los enlaces de Studio llevan
 * secretos en la ruta (/f/<token>, /pagar/<token>…) y las invitaciones
 * llevan nombres en el slug: por eso la ruta se guarda en su forma genérica
 * (/f/[id]), jamás tal cual.
 */

/* ---------- La ruta, sin secretos ni nombres ---------- */

/** Rutas donde el segundo segmento es un token o un slug, no una página. */
const RUTAS_CON_PARAMETRO = new Set([
  "f", "i", "d", "lista", "revision", "pagar", "regalos", "galeria", "activar", "recuperar", "modelos",
]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PARECE_TOKEN = /^[A-Za-z0-9_-]{20,}$/;

/**
 * La ruta de una página sin lo que identifica a alguien: sin query, sin
 * hash, y con los tokens, ids y slugs reemplazados por [id].
 *   /f/ab12…token  →  /f/[id]
 *   /i/boda-camila-lucas?h=zzz  →  /i/[id]
 *   /panel/pedidos/<uuid>  →  /panel/pedidos/[id]
 */
export function rutaGenerica(ruta: string): string {
  let limpia = String(ruta ?? "");
  // Si llega una URL entera, solo interesa la ruta.
  limpia = limpia.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]+/i, "");
  limpia = limpia.split("?")[0]!.split("#")[0]!;
  if (!limpia.startsWith("/")) limpia = `/${limpia}`;
  const partes = limpia.split("/").filter(Boolean).slice(0, 8);
  if (!partes.length) return "/";

  const primera = partes[0]!.toLowerCase();
  const generica = partes.map((segmento, i) => {
    if (i === 0) return segmento.slice(0, 40);
    if (RUTAS_CON_PARAMETRO.has(primera) && i === 1) return "[id]";
    if (UUID.test(segmento) || PARECE_TOKEN.test(segmento)) return "[id]";
    return segmento.slice(0, 40);
  });
  return `/${generica.join("/")}`;
}

/* ---------- El mensaje, sin datos personales ---------- */

const CORREO = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const NUMERO_LARGO = /\+?\d[\d\s().-]{7,}\d/g;
const URL_CON_QUERY = /(https?:\/\/[^\s?#"')]+)[?#][^\s"')]*/g;

export function limpiarTexto(texto: unknown, maximo: number): string {
  const crudo = typeof texto === "string" ? texto : texto == null ? "" : String(texto);
  return redactar(crudo)
    .replace(URL_CON_QUERY, "$1")
    .replace(CORREO, "[CORREO]")
    .replace(NUMERO_LARGO, "[NÚMERO]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maximo);
}

/** El mensaje corto que se muestra y con el que se agrupa. */
export function limpiarMensaje(texto: unknown): string {
  return limpiarTexto(texto, 300);
}

/**
 * La pila del error, útil para saber en qué archivo se rompió: sin las
 * direcciones completas (solo el nombre del archivo y la posición) y sin
 * nada con pinta de dato personal. Máximo 8 líneas.
 */
export function limpiarPila(pila: unknown): string {
  if (typeof pila !== "string") return "";
  return pila
    .split("\n")
    .slice(0, 8)
    .map((linea) => limpiarTexto(linea.replace(/https?:\/\/[^\s)]+\/([^/\s)?#]+)/g, "$1"), 160))
    .filter(Boolean)
    .join("\n")
    .slice(0, 800);
}

/* ---------- Lo que no merece ni guardarse ---------- */

const RUIDO_MENSAJE: RegExp[] = [
  /resizeobserver loop/i,
  /^script error\.?$/i,
  /non-error promise rejection/i,
  /\bAbortError\b/i,
  // Sin red en el teléfono: no es un fallo nuestro (y una caída real del
  // servidor se ve en el log del servidor y en /api/salud).
  /^failed to fetch$/i,
  /^load failed$/i,
  /networkerror when attempting to fetch/i,
  /^network request failed$/i,
  // Cosas que inyectan las apps y extensiones del teléfono.
  /webkit\.messageHandlers/i,
  /\bwindow\.webkit\b/i,
  /instantSearchSDKJSBridgeClearHighlight/i,
];

const ARCHIVOS_AJENOS = /^(chrome|moz|safari|safari-web)-extension:\/\//i;

/**
 * ¿Es de esos errores del navegador que no son nuestros? Una extensión que
 * se rompe o un teléfono sin señal llenarían el monitor de ruido y sepultarían
 * lo real.
 */
export function esRuidoConocido(mensaje: string, archivo?: string): boolean {
  if (!mensaje.trim()) return true;
  if (archivo && ARCHIVOS_AJENOS.test(archivo)) return true;
  return RUIDO_MENSAJE.some((r) => r.test(mensaje));
}

/* ---------- El navegador, en grande ---------- */

/** «iPhone Safari», «Android Chrome»…: lo justo para reproducir un fallo de teléfono. */
export function familiaDeNavegador(ua: unknown): string {
  const t = typeof ua === "string" ? ua : "";
  const sistema = /iPhone|iPad|iPod/.test(t) ? "iOS" : /Android/.test(t) ? "Android" : /Windows/.test(t) ? "Windows" : /Mac OS X|Macintosh/.test(t) ? "Mac" : /Linux/.test(t) ? "Linux" : "";
  let nav = "";
  if (/FBAN|FBAV|FB_IAB/.test(t)) nav = "Facebook";
  else if (/Instagram/.test(t)) nav = "Instagram";
  else if (/WhatsApp/i.test(t)) nav = "WhatsApp";
  else if (/EdgA?\//.test(t)) nav = "Edge";
  else if (/SamsungBrowser/.test(t)) nav = "Samsung";
  else if (/CriOS|Chrome\//.test(t)) nav = "Chrome";
  else if (/FxiOS|Firefox\//.test(t)) nav = "Firefox";
  else if (/Safari\//.test(t)) nav = "Safari";
  return [sistema, nav].filter(Boolean).join(" ") || "Desconocido";
}

/* ---------- Agrupar los iguales ---------- */

/**
 * La huella de un error: dos errores con la misma huella son el mismo
 * problema y se cuentan juntos. Los números y los ids cambian de una
 * ocurrencia a otra («fila 12», «pedido 3f2…») y no cuentan para agrupar.
 */
export function huellaDeError(datos: { origen: string; ambito: string; ruta: string; mensaje: string }): string {
  const mensajeNormal = datos.mensaje
    .toLowerCase()
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, "·")
    .replace(/\d+/g, "N")
    .replace(/\s+/g, " ");
  return createHash("sha1")
    .update([datos.origen, datos.ambito, datos.ruta, mensajeNormal].join("|"))
    .digest("hex")
    .slice(0, 32);
}

/* ---------- Cuándo avisar ---------- */

/** A qué cantidad de repeticiones se vuelve a avisar de un error que no se arregla. */
const ESCALONES = [10, 100, 1000, 10000];
const MIN_ENTRE_AVISOS_MS = 60 * 60 * 1000;
/** Tope de correos por hora en total: un error en cascada no inunda el correo. */
export const MAX_AVISOS_POR_HORA = 5;

export interface EstadoDeAviso {
  veces: number;
  avisadoEn: string | null;
  avisadoVeces: number;
  resueltoEn: string | null;
}

/**
 * ¿Hay que mandar correo por este error?
 *  · Uno NUEVO (nunca avisado): sí.
 *  · Uno que vuelve tras darse por resuelto: sí (es una regresión).
 *  · Uno viejo que se multiplica: al llegar a 10, 100, 1000… y no más de una
 *    vez por hora.
 * Es solo la regla; el tope de correos por hora lo aplica quien guarda.
 */
export function debeAvisar(e: EstadoDeAviso, ahora: number = Date.now()): boolean {
  if (!e.avisadoEn) return true;
  const ultimo = Date.parse(e.avisadoEn);
  if (!Number.isFinite(ultimo)) return true;
  if (ahora - ultimo < MIN_ENTRE_AVISOS_MS) return false;
  const siguiente = ESCALONES.find((n) => n > e.avisadoVeces);
  return siguiente !== undefined && e.veces >= siguiente;
}

/* ---------- El repaso diario que deja de correr ---------- */

export const HORAS_SIN_REPASO_ATRASADO = 36;

export type SaludDelRepaso = "al_dia" | "atrasado" | "sin_datos";

/** El latido del cron: si lleva más de ~1.5 días sin latir, algo falla. */
export function saludDelRepaso(ultimoLatido: string | null | undefined, ahora: number = Date.now()): SaludDelRepaso {
  if (!ultimoLatido) return "sin_datos";
  const t = Date.parse(ultimoLatido);
  if (!Number.isFinite(t)) return "sin_datos";
  return ahora - t > HORAS_SIN_REPASO_ATRASADO * 3_600_000 ? "atrasado" : "al_dia";
}

/* ---------- Quién puede reportar ---------- */

/**
 * ¿La petición viene de una página nuestra? El reporte del navegador es una
 * ruta pública: sin esto, cualquier otro sitio (o un script) podría mandar
 * errores inventados. Se acepta `Origin` igual al host de la petición (vale
 * también para el dominio propio de un cliente), y se rechaza lo demás.
 * Una petición sin `Origin` (un script, curl) no es de un navegador en una
 * página nuestra: se rechaza.
 */
export function esMismoOrigen(origin: string | null, host: string | null): boolean {
  if (!origin || !host) return false;
  try {
    return new URL(origin).host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}

/* ---------- Tiempo, para el panel ---------- */

/** «hace 5 min», «hace 3 h», «hace 2 días». */
export function haceTiempo(fecha: string, ahora: number = Date.now()): string {
  const t = Date.parse(fecha);
  if (!Number.isFinite(t)) return "—";
  const s = Math.max(0, Math.round((ahora - t) / 1000));
  if (s < 90) return "hace un momento";
  const m = Math.round(s / 60);
  if (m < 90) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 36) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return `hace ${d} ${d === 1 ? "día" : "días"}`;
}

/** Cuántos tienen actividad dentro de las últimas `horas`. */
export function conActividadReciente(filas: { ultima_vez: string }[], horas: number, ahora: number = Date.now()): number {
  return filas.filter((f) => ahora - Date.parse(f.ultima_vez) < horas * 3_600_000).length;
}

/** La fecha de hace `dias` días, en ISO (para filtrar en la base). */
export function isoDesdeHace(dias: number, ahora: number = Date.now()): string {
  return new Date(ahora - dias * 86_400_000).toISOString();
}
