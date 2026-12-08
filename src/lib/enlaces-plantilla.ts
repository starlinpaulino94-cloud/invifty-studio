import { TIPOS_EVENTO } from "./planes";
import { codigoDeEnlace } from "./agencias";

/**
 * ENLACES PARA ENVIAR UNA PLANTILLA — la parte pura
 * ==================================================
 * Para que alguien VEA el diseño de una plantilla hay dos caminos:
 *
 *  1. El enlace del CATÁLOGO PÚBLICO (`/modelos/a/<id>`): solo vale si la
 *     plantilla está publicada, y la ve cualquiera que llegue al catálogo.
 *  2. Un enlace PRIVADO (`/modelos/v/<token>`): uno por destinatario, con
 *     nombre, que se puede revocar y que cuenta cuántas veces lo abrieron.
 *     Sirve aunque la plantilla NO esté publicada.
 *
 * Aquí se arman las direcciones, el mensaje para mandarlo por WhatsApp y la
 * validación de lo que el equipo escribe. Sin red ni base de datos.
 */

/** Debe coincidir con la restricción de `plantilla_enlaces.token`: 32 caracteres url-safe. */
export const TOKEN_DE_ENLACE = /^[A-Za-z0-9_-]{32}$/;

export function esTokenDeEnlace(valor: unknown): valor is string {
  return typeof valor === "string" && TOKEN_DE_ENLACE.test(valor);
}

/**
 * Un token a partir de 24 bytes al azar (192 bits): base64 url-safe, sin relleno.
 * Los bytes los pone quien llama con un generador criptográfico: aquí solo se
 * codifican, para poder probar la forma sin depender del azar.
 */
export function tokenDesdeBytes(bytes: Uint8Array): string {
  if (bytes.length !== 24) throw new Error("El token necesita exactamente 24 bytes.");
  let binario = "";
  for (const b of bytes) binario += String.fromCharCode(b);
  return btoa(binario).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const sinBarraFinal = (u: string) => u.replace(/\/+$/, "");

/** `https://invifty.com/modelos/v/<token>` — con `?evento=` / `?plan=` solo si se piden. */
export function urlDeEnlacePrivado(base: string, token: string, opciones: { plan?: string } = {}): string {
  const url = `${sinBarraFinal(base)}/modelos/v/${token}`;
  return opciones.plan ? `${url}?plan=${encodeURIComponent(opciones.plan)}` : url;
}

/** El enlace de la plantilla en el catálogo público, atribuido a una agencia si se indica su código. */
export function urlPublicaDePlantilla(
  base: string,
  id: string,
  opciones: { evento?: string | null; agencia?: string | null } = {}
): string {
  const q = new URLSearchParams();
  if (opciones.evento && opciones.evento in TIPOS_EVENTO) q.set("evento", opciones.evento);
  const ag = codigoDeEnlace(opciones.agencia);
  if (ag) q.set("ag", ag);
  const cola = q.toString();
  return `${sinBarraFinal(base)}/modelos/a/${id}${cola ? `?${cola}` : ""}`;
}

/** El texto que se manda con el enlace. Corto: es un mensaje de chat. */
export function mensajeParaEnviar(nombrePlantilla: string, url: string, paraQuien?: string | null): string {
  const saludo = paraQuien && paraQuien.trim() ? `Hola ${paraQuien.trim()}, ` : "Hola, ";
  return `${saludo}te comparto el diseño «${nombrePlantilla}» para que lo veas:\n${url}`;
}

/** Abre WhatsApp con el mensaje listo; la persona elige el contacto. */
export function enlaceDeWhatsApp(texto: string): string {
  return `https://wa.me/?text=${encodeURIComponent(texto)}`;
}

/* ---------- Lo que escribe el equipo ---------- */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface EnlaceLimpio {
  etiqueta: string;
  agencia_id: string | null;
  evento: string | null;
}

export type ResultadoEnlace = { ok: true; enlace: EnlaceLimpio } | { ok: false; error: string };

export function limpiarEnlace(entrada: { etiqueta?: unknown; agencia_id?: unknown; evento?: unknown }): ResultadoEnlace {
  const etiqueta = typeof entrada.etiqueta === "string" ? entrada.etiqueta.trim().replace(/\s+/g, " ").slice(0, 80) : "";
  if (etiqueta.length < 2) return { ok: false, error: "Escribe para quién es el enlace (mínimo 2 letras): así sabrás quién lo abrió." };

  const agencia = typeof entrada.agencia_id === "string" ? entrada.agencia_id.trim() : "";
  if (agencia && !UUID.test(agencia)) return { ok: false, error: "Esa agencia no es válida." };

  const evento = typeof entrada.evento === "string" ? entrada.evento.trim() : "";
  if (evento && !(evento in TIPOS_EVENTO)) return { ok: false, error: "Ese tipo de evento no existe." };

  return { ok: true, enlace: { etiqueta, agencia_id: agencia || null, evento: evento || null } };
}

/* ---------- Estado y aperturas ---------- */

export interface EnlaceFila {
  id: string;
  token: string;
  etiqueta: string;
  agencia_id: string | null;
  evento: string | null;
  creado_en: string;
  revocado_en: string | null;
  vistas: number;
  primera_vista_en: string | null;
  ultima_vista_en: string | null;
}

export function estaVigente(e: Pick<EnlaceFila, "revocado_en">): boolean {
  return !e.revocado_en;
}

/** «Sin abrir», «Abierto 1 vez», «Abierto 3 veces». */
export function textoDeAperturas(vistas: number): string {
  if (!Number.isFinite(vistas) || vistas <= 0) return "Sin abrir";
  return vistas === 1 ? "Abierto 1 vez" : `Abierto ${vistas} veces`;
}

/** Los vigentes primero (el más reciente arriba) y los revocados al final. */
export function ordenarEnlaces(enlaces: EnlaceFila[]): EnlaceFila[] {
  return [...enlaces].sort((a, b) => {
    const va = estaVigente(a);
    const vb = estaVigente(b);
    if (va !== vb) return va ? -1 : 1;
    return b.creado_en.localeCompare(a.creado_en);
  });
}
