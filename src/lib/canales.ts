import { codigoDeEnlace } from "./agencias";

/**
 * CANALES — DE DÓNDE VIENE CADA CLIENTE
 * ======================================
 * Una sola fuente de verdad para clasificar la entrada de un cliente. Todo
 * es PURO (sin red, sin base, sin reloj propio): la ruta pública, el alta
 * manual y el repaso de datos viejos llaman a las mismas funciones, y las
 * pruebas las ejercen con entradas hostiles.
 *
 * Las reglas (decididas el 2026-12-04, tarjeta 0.2 del tablero):
 *  1. Seis canales: agencia · anuncio · web · referido · directo · sin_clasificar.
 *  2. PRIMER CONTACTO GANA: el canal es el del primer enlace que abrió el
 *     cliente, y vale 30 días. Un segundo enlace no lo pisa.
 *  3. «Anuncio» es UN canal; la plataforma (Instagram, Facebook, TikTok…)
 *     es detalle, y sale del UTM.
 *  4. Una agencia pausada o inexistente NO atribuye: el cliente entra igual,
 *     por el canal que corresponda sin ella. Quien llama comprueba la base y
 *     nos pasa solo una agencia que existe y está activa.
 *  5. Un UTM sin medio de pago (un enlace en la bio, un correo…) no cambia
 *     el canal: solo deja su origen como detalle.
 *  6. Sin ninguna señal: «directo» si entró por el espacio de plantillas,
 *     «web» si llegó por el formulario de contacto de la web.
 *  7. `origen` (quién creó el pedido) NO es `canal` (de dónde vino).
 *  8. Corregir un canal a mano exige un motivo y queda firmado.
 */

export const CANALES = ["agencia", "anuncio", "web", "referido", "directo", "sin_clasificar"] as const;
export type Canal = (typeof CANALES)[number];

export const NOMBRE_CANAL: Record<Canal, string> = {
  agencia: "Agencia",
  anuncio: "Anuncio",
  web: "Página web",
  referido: "Referido",
  directo: "Directo",
  sin_clasificar: "Sin clasificar",
};

/** Cuántos días vale el primer contacto. */
export const VENTANA_DIAS = 30;
const DIA_MS = 24 * 60 * 60 * 1000;

/** Nombre de la cookie propia del primer contacto. */
export const COOKIE_PRIMER_CONTACTO = "ivf_pc";

export const MAX_DETALLE = 120;
const MAX_UTM = 120;
const MAX_MOTIVO = 300;
export const LLAVES_UTM = ["source", "medium", "campaign", "content", "term"] as const;

export function esCanal(v: unknown): v is Canal {
  return typeof v === "string" && (CANALES as readonly string[]).includes(v);
}

/* ---------------------------------------------------------------------- */
/* UTM                                                                    */
/* ---------------------------------------------------------------------- */

/** Texto corto, en minúsculas y sin espacios sobrantes: «Bodas  Dic» y «bodas dic» son lo mismo. */
function normalizarTexto(v: unknown, max: number): string {
  return typeof v === "string" ? v.replace(/\s+/g, " ").trim().toLowerCase().slice(0, max) : "";
}

/**
 * Solo las cinco llaves estándar, como texto corto en minúsculas. Lo demás
 * se descarta sin drama: es atribución, no contenido. Nunca lanza.
 */
export function limpiarUtm(entrada: unknown): Record<string, string> {
  const utm: Record<string, string> = {};
  if (!entrada || typeof entrada !== "object" || Array.isArray(entrada)) return utm;
  const origen = entrada as Record<string, unknown>;
  for (const llave of LLAVES_UTM) {
    const valor = normalizarTexto(origen[llave], MAX_UTM);
    if (valor) utm[llave] = valor;
  }
  return utm;
}

/** Los parámetros `utm_*` de una URL → UTM limpio. */
export function utmDeParametros(params: { get(nombre: string): string | null }): Record<string, string> {
  const crudo: Record<string, string | null> = {};
  for (const llave of LLAVES_UTM) crudo[llave] = params.get(`utm_${llave}`);
  return limpiarUtm(crudo);
}

const soloLetras = (v: string | undefined) => (v ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

/** Medios de pago que reconocemos: lo que marcan Meta, Google, TikTok y las guías de UTM. */
const MEDIOS_DE_PAGO = new Set([
  "cpc", "ppc", "paid", "paidsocial", "paidsearch", "socialpaid", "cpm", "cpv", "display",
  "banner", "ads", "ad", "anuncio", "anuncios", "pago", "retargeting", "remarketing",
]);
const MEDIOS_REFERIDO = new Set(["referido", "referidos", "referral", "referrals"]);

const PLATAFORMAS: Record<string, string> = {
  fb: "facebook", facebook: "facebook", meta: "facebook",
  ig: "instagram", instagram: "instagram",
  tiktok: "tiktok", tt: "tiktok",
  google: "google", googleads: "google",
  youtube: "youtube", yt: "youtube",
  whatsapp: "whatsapp", wa: "whatsapp",
};

export function plataformaDeUtm(utm: Record<string, string>): string | null {
  const s = soloLetras(utm.source);
  if (!s) return null;
  return PLATAFORMAS[s] ?? (utm.source ?? null);
}

const esAnuncio = (utm: Record<string, string>) => MEDIOS_DE_PAGO.has(soloLetras(utm.medium));
const esReferido = (utm: Record<string, string>) =>
  MEDIOS_REFERIDO.has(soloLetras(utm.medium)) || MEDIOS_REFERIDO.has(soloLetras(utm.source));

/* ---------------------------------------------------------------------- */
/* Clasificar una entrada                                                 */
/* ---------------------------------------------------------------------- */

export interface AgenciaComprobada {
  id: string;
  codigo: string;
}

export interface EntradaDeCanal {
  /** La agencia ya comprobada en la base: existe Y está activa. Si no, null. */
  agencia?: AgenciaComprobada | null;
  utm?: unknown;
  /** Quién refirió, si el equipo o la web lo saben. */
  referido?: unknown;
  /** Lo que se supone cuando no hay señal alguna (regla 6). */
  sinSenal: "directo" | "web";
  /** Canal elegido por una persona del equipo: manda sobre todo lo demás. */
  manual?: { canal: Canal; detalle?: string | null; agencia?: AgenciaComprobada | null } | null;
}

export interface CanalResuelto {
  canal: Canal;
  detalle: string | null;
  agenciaId: string | null;
  utm: Record<string, string>;
}

const recortar = (v: unknown, max = MAX_DETALLE): string | null => {
  if (typeof v !== "string") return null;
  const t = v.replace(/\s+/g, " ").trim().slice(0, max);
  return t || null;
};

export function canalDeEntrada(entrada: EntradaDeCanal): CanalResuelto {
  const utm = limpiarUtm(entrada.utm);

  // 1. Una persona del equipo decidió: no se discute.
  if (entrada.manual && esCanal(entrada.manual.canal)) {
    const m = entrada.manual;
    const ag = m.canal === "agencia" ? (m.agencia ?? null) : null;
    return {
      canal: m.canal,
      detalle: m.canal === "agencia" ? recortar(ag?.codigo ?? m.detalle) : recortar(m.detalle),
      agenciaId: ag?.id ?? null,
      utm,
    };
  }

  // 2. Agencia (solo si ya se comprobó que existe y está activa).
  if (entrada.agencia) {
    return { canal: "agencia", detalle: entrada.agencia.codigo, agenciaId: entrada.agencia.id, utm };
  }

  // 3. Anuncio: el medio del UTM lo dice.
  if (esAnuncio(utm)) {
    const plataforma = plataformaDeUtm(utm);
    const detalle = [plataforma, utm.campaign].filter(Boolean).join(" · ");
    return { canal: "anuncio", detalle: recortar(detalle), agenciaId: null, utm };
  }

  // 4. Referido: por el UTM o porque quien registra sabe quién lo refirió.
  if (esReferido(utm) || recortar(entrada.referido)) {
    return { canal: "referido", detalle: recortar(entrada.referido) ?? recortar(utm.campaign), agenciaId: null, utm };
  }

  // 5-6. Sin pago ni agencia ni referido: el canal es el que se supone,
  //      y un UTM orgánico solo deja su origen como detalle.
  return { canal: entrada.sinSenal, detalle: recortar(utm.source), agenciaId: null, utm };
}

/** «Agencia · eventos-luna», «Anuncio · instagram · bodas26»… para pantallas y reportes. */
export function etiquetaDeCanal(canal: string | null | undefined, detalle?: string | null): string {
  const c: Canal = esCanal(canal) ? canal : "sin_clasificar";
  const d = recortar(detalle);
  return d ? `${NOMBRE_CANAL[c]} · ${d}` : NOMBRE_CANAL[c];
}

/* ---------------------------------------------------------------------- */
/* Primer contacto (la cookie)                                            */
/* ---------------------------------------------------------------------- */

export interface Toque {
  /** Código de la agencia que viajaba en el enlace (aún sin comprobar). */
  ag: string | null;
  utm: Record<string, string>;
  /** Cuándo fue, en milisegundos. */
  t: number;
}

export const tieneSenal = (x: { ag: string | null; utm: Record<string, string> } | null | undefined): boolean =>
  !!x && (x.ag !== null || Object.keys(x.utm).length > 0);

/** Lo que dice un enlace: `?ag=` y los `utm_*`. */
export function toqueDeParametros(
  params: { get(nombre: string): string | null },
  ahoraMs: number
): Toque | null {
  const t: Toque = { ag: codigoDeEnlace(params.get("ag")), utm: utmDeParametros(params), t: ahoraMs };
  return tieneSenal(t) ? t : null;
}

export function serializarToque(t: Toque): string {
  return JSON.stringify({ v: 1, ag: t.ag, utm: t.utm, t: t.t });
}

/**
 * Lee la cookie. Cualquier cosa que no sea exactamente lo que escribimos
 * (JSON roto, código inválido, fecha del futuro, vencida) es «no hay
 * cookie». Nunca lanza: el cliente controla este valor.
 */
export function leerToque(valor: string | null | undefined, ahoraMs: number): Toque | null {
  if (!valor || valor.length > 1000) return null;
  let crudo: unknown;
  try {
    crudo = JSON.parse(valor);
  } catch {
    return null;
  }
  if (!crudo || typeof crudo !== "object" || Array.isArray(crudo)) return null;
  const o = crudo as Record<string, unknown>;
  if (o.v !== 1 || typeof o.t !== "number" || !Number.isFinite(o.t)) return null;

  // Del futuro (más de un día de tolerancia por relojes) o vencida: no vale.
  if (o.t > ahoraMs + DIA_MS) return null;
  if (ahoraMs - o.t > VENTANA_DIAS * DIA_MS) return null;

  const toque: Toque = {
    ag: typeof o.ag === "string" ? codigoDeEnlace(o.ag) : null,
    utm: limpiarUtm(o.utm),
    t: o.t,
  };
  return tieneSenal(toque) ? toque : null;
}

/**
 * Primer contacto gana. Si hay una cookie vigente con señal, se queda; si
 * no, manda el enlace actual (si trae algo). `escribir` dice si hay que
 * (re)escribir la cookie.
 */
export function resolverConflicto(
  cookie: string | null | undefined,
  entrada: Toque | null,
  ahoraMs: number
): { toque: Toque | null; escribir: boolean } {
  const vigente = leerToque(cookie, ahoraMs);
  if (vigente) return { toque: vigente, escribir: false };
  if (entrada && tieneSenal(entrada)) return { toque: entrada, escribir: true };
  return { toque: null, escribir: false };
}

/* ---------------------------------------------------------------------- */
/* Corregir un canal a mano                                               */
/* ---------------------------------------------------------------------- */

export type ResultadoCorreccion =
  | { ok: true; canal: Canal; detalle: string | null; motivo: string }
  | { ok: false; error: string };

/** Corregir un canal exige canal válido y un motivo de verdad (regla 8). */
export function validarCorreccion(entrada: { canal?: unknown; detalle?: unknown; motivo?: unknown }): ResultadoCorreccion {
  if (!esCanal(entrada.canal)) return { ok: false, error: "Elige un canal válido." };
  const motivo = typeof entrada.motivo === "string" ? entrada.motivo.replace(/\s+/g, " ").trim().slice(0, MAX_MOTIVO) : "";
  if (motivo.length < 5) return { ok: false, error: "Escribe el motivo de la corrección (mínimo 5 letras)." };
  const detalle = recortar(typeof entrada.detalle === "string" ? entrada.detalle : null);
  return { ok: true, canal: entrada.canal, detalle, motivo };
}

/* ---------------------------------------------------------------------- */
/* Elegir el canal a mano (alta de pedido y corrección)                   */
/* ---------------------------------------------------------------------- */

/** Lo que una persona puede elegir: «sin clasificar» es lo que NO se sabe, no una respuesta. */
export const CANALES_ELEGIBLES: readonly Canal[] = ["agencia", "anuncio", "web", "referido", "directo"];

export const PLATAFORMAS_ANUNCIO = ["instagram", "facebook", "tiktok", "google", "youtube", "otra"] as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface CanalManualEntrada {
  canal?: unknown;
  agenciaId?: unknown;
  plataforma?: unknown;
  campana?: unknown;
  referido?: unknown;
}

export type ResultadoCanalManual =
  | { ok: true; canal: Canal; detalle: string | null; agenciaId: string | null }
  | { ok: false; error: string };

/**
 * Valida lo que el equipo eligió en el selector de canal. Cada canal pide su
 * dato: la agencia, la plataforma del anuncio, quién refirió. Para «agencia»
 * solo comprueba la forma del id; que la agencia exista y esté activa lo
 * comprueba quien llama contra la base (y entonces fija el detalle).
 */
export function validarCanalManual(e: CanalManualEntrada): ResultadoCanalManual {
  if (typeof e.canal !== "string" || !(CANALES_ELEGIBLES as readonly string[]).includes(e.canal)) {
    return { ok: false, error: "Elige de dónde vino el cliente." };
  }
  const canal = e.canal as Canal;

  if (canal === "agencia") {
    if (typeof e.agenciaId !== "string" || !UUID.test(e.agenciaId)) {
      return { ok: false, error: "Elige la agencia de la que vino el cliente." };
    }
    return { ok: true, canal, detalle: null, agenciaId: e.agenciaId };
  }

  if (canal === "anuncio") {
    const plataforma = normalizarTexto(e.plataforma, 40);
    if (!(PLATAFORMAS_ANUNCIO as readonly string[]).includes(plataforma)) {
      return { ok: false, error: "Elige la plataforma del anuncio." };
    }
    const campana = normalizarTexto(e.campana, 60);
    return { ok: true, canal, detalle: recortar([plataforma, campana].filter(Boolean).join(" · ")), agenciaId: null };
  }

  if (canal === "referido") {
    const quien = recortar(e.referido, 80);
    if (!quien || quien.length < 2) return { ok: false, error: "Escribe quién refirió al cliente." };
    return { ok: true, canal, detalle: quien, agenciaId: null };
  }

  return { ok: true, canal, detalle: null, agenciaId: null };
}

/* ---------------------------------------------------------------------- */
/* Lo que la web manda con un lead                                        */
/* ---------------------------------------------------------------------- */

/**
 * `agencia` (código) y `canal` (una pista) que Invifty Web puede mandar con
 * el formulario de contacto. Ninguno es de fiar por sí solo: el código se
 * comprueba en la base y la pista solo decide cuando no hay otra señal.
 */
export function leerAtribucionDeLead(body: unknown): { agencia: string | null; canal: Canal | null } {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { agencia: null, canal: null };
  const b = body as Record<string, unknown>;
  const canal = typeof b.canal === "string" ? b.canal.trim().toLowerCase() : "";
  return {
    agencia: codigoDeEnlace(b.agencia),
    canal: esCanal(canal) && canal !== "sin_clasificar" ? canal : null,
  };
}

/* ---------------------------------------------------------------------- */
/* Enlaces de campaña (UTM)                                               */
/* ---------------------------------------------------------------------- */

/** «Bodas Dic», «bodas_dic» y «BODAS-DIC» son la MISMA campaña: se escriben siempre igual. */
export function slugDeCampana(v: unknown): string {
  if (typeof v !== "string") return "";
  return v
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** El medio del UTM de cada canal: el que `canalDeEntrada` reconoce de vuelta. */
export const MEDIO_DE_CANAL: Record<"anuncio" | "referido" | "web", string> = {
  anuncio: "cpc",
  referido: "referral",
  web: "organico",
};

export interface EnlaceDeCampana {
  /** URL completa de destino (la vitrina, una plantilla, la web…). */
  destino: string;
  canal: "anuncio" | "referido" | "web";
  /** Dónde se publicará: instagram, facebook, tiktok, google, whatsapp… */
  plataforma: string;
  campana: string;
  /** Qué anuncio o pieza concreta (opcional): v1, historia-mamas… */
  contenido?: string;
}

export type ResultadoEnlace = { ok: true; url: string } | { ok: false; error: string };

/**
 * Arma el enlace con sus UTM, siempre escritos igual para no partir los
 * reportes en «bodas-dic» y «Bodas_Dic». Solo http(s); conserva lo que el
 * destino ya trae (p. ej. `?evento=boda&ag=…`) y reemplaza utm_* previos.
 */
export function armarEnlaceDeCampana(e: EnlaceDeCampana): ResultadoEnlace {
  let url: URL;
  try {
    url = new URL(e.destino);
  } catch {
    return { ok: false, error: "El destino no es una dirección válida." };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return { ok: false, error: "El destino debe empezar con https://" };
  }
  if (!(e.canal in MEDIO_DE_CANAL)) return { ok: false, error: "Elige el tipo de enlace." };

  const plataforma = slugDeCampana(e.plataforma);
  if (!plataforma) return { ok: false, error: "Escribe dónde se va a publicar (instagram, facebook…)." };
  const campana = slugDeCampana(e.campana);
  if (campana.length < 2) return { ok: false, error: "Escribe el nombre de la campaña." };
  const contenido = slugDeCampana(e.contenido);

  for (const llave of LLAVES_UTM) url.searchParams.delete(`utm_${llave}`);
  url.searchParams.set("utm_source", plataforma);
  url.searchParams.set("utm_medium", MEDIO_DE_CANAL[e.canal]);
  url.searchParams.set("utm_campaign", campana);
  if (contenido) url.searchParams.set("utm_content", contenido);
  return { ok: true, url: url.toString() };
}
