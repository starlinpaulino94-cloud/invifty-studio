import { createHash } from "node:crypto";
import { tipoDePlantillaElegida } from "./agencias";
import { TIPOS_EVENTO } from "./planes";

/**
 * VISITAS DEL ESPACIO DE PLANTILLAS
 * ==================================
 * Cuántas personas ven /modelos, cuántas ven una plantilla y cuántas eligen,
 * por canal y por agencia. Todo lo que decide qué cuenta y qué no vive aquí,
 * en funciones puras que se prueban sin base ni red.
 *
 * PRIVACIDAD: no se guarda IP, ni cookie de seguimiento, ni teléfono. Solo
 * una huella: un hash con sal secreta del servidor y el DÍA dentro. Cambia
 * cada día, así que no sirve para seguir a nadie de un día al siguiente, y
 * sin la sal no se puede recorrer el espacio de IPs para adivinar quién fue.
 */

export const EVENTOS_ESPACIO = ["vista_espacio", "vista_plantilla", "eleccion"] as const;
export type EventoEspacio = (typeof EVENTOS_ESPACIO)[number];

/** Día UTC (AAAA-MM-DD) de una fecha: la unidad de la huella. */
export function diaUtc(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

/** Huella anónima de un dispositivo para UN día. */
export function huellaDeEspacio(sal: string, dia: string, ip: string, navegador: string): string {
  return createHash("sha256").update(`espacio:${sal}:${dia}:${ip}:${navegador}`).digest("hex").slice(0, 32);
}

/**
 * Rastreadores, previsualizadores de enlaces y monitores: piden el HTML pero
 * no son personas. Cuentan visitas falsas (la vista previa de WhatsApp al
 * compartir un enlace sería la «primera visita» de todos los enlaces) y
 * inflan el número que se le enseña al equipo y a las agencias.
 */
const RASTREADORES =
  /bot\b|bot[\/;)\s-]|crawl|spider|slurp|facebookexternalhit|facebot|meta-externalagent|whatsapp|telegram|twitter|slack|discord|linkedin|pinterest|skype|embedly|quora|applebot|bingpreview|google-?(?:read|inspection|site|structured|extended)|lighthouse|pagespeed|gtmetrix|pingdom|uptime|statuscake|datadog|newrelic|monitor|vercel|headless|phantomjs|puppeteer|playwright|selenium|curl\/|wget|python-requests|python-urllib|aiohttp|httpclient|okhttp|node-fetch|undici|axios|go-http-client|java\/|libwww|scrapy|preview|ahrefs|semrush|mj12|dotbot|petalbot|yandex|baidu|duckduckgo|archive\.org|feedfetcher|mediapartners|adsbot/i;

/** Sin navegador identificable tampoco es una persona. */
export function esRastreador(navegador: string | null | undefined): boolean {
  if (!navegador || navegador.trim().length < 12) return true;
  return RASTREADORES.test(navegador);
}

export interface VistaValidada {
  evento: "vista_espacio" | "vista_plantilla";
  plantilla: string | null;
  tipoEvento: string | null;
  /** Código de agencia que viaja en el enlace (aún sin comprobar). */
  agencia: string | null;
}

export type ResultadoVista = { ok: true; vista: VistaValidada } | { ok: false };

/**
 * Lo que manda el navegador al abrir una página del espacio. Estricto: el id
 * de plantilla solo vale si es uno que existe (del sistema o una HTML), para
 * que nadie infle la tabla con ids inventados.
 */
export function validarVista(body: unknown, codigoDeAgencia: (v: unknown) => string | null): ResultadoVista {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { ok: false };
  const b = body as Record<string, unknown>;

  if (b.evento !== "vista_espacio" && b.evento !== "vista_plantilla") return { ok: false };

  let plantilla: string | null = null;
  if (b.evento === "vista_plantilla") {
    const id = typeof b.plantilla === "string" ? b.plantilla.trim().slice(0, 60) : "";
    if (tipoDePlantillaElegida(id) === null) return { ok: false };
    plantilla = id;
  }

  const tipo = typeof b.tipo_evento === "string" ? b.tipo_evento.trim().slice(0, 40) : "";
  return {
    ok: true,
    vista: {
      evento: b.evento,
      plantilla,
      tipoEvento: tipo in TIPOS_EVENTO ? tipo : null,
      agencia: codigoDeAgencia(b.agencia),
    },
  };
}
