import { PLANTILLAS } from "@/config/plantillas";
import { slugificar } from "./slug";
import { TIPOS_EVENTO } from "./planes";
import { normalizarTelefono, telefonoValido } from "./telefono";
import type { Plan, TipoEvento } from "./tipos";

/**
 * AGENCIAS Y ELECCIÓN DE PLANTILLA — la parte pura
 * =================================================
 * El espacio de plantillas (/modelos) se comparte con agencias, y cada
 * agencia lo manda a sus clientes. Dos cosas viven aquí, sin red ni base de
 * datos, para poder probarlas con lupa:
 *
 *  1. La AGENCIA: su código (lo que viaja en el enlace, /modelos?ag=<codigo>)
 *     y cómo se valida lo que el equipo escribe al crearla.
 *  2. La ELECCIÓN: lo que llega de la ruta pública cuando un cliente pulsa
 *     «Elegir esta plantilla». Es texto de cualquiera, sin sesión: la aduana
 *     es esta función, y la ruta solo hace de cartero.
 *
 * Filosofía, igual que en los leads: mejor rechazar de más que guardar
 * basura. Una elección sin WhatsApp válido es un pedido al que no se le puede
 * escribir.
 */

/* ============================================================
   LA AGENCIA
   ============================================================ */

/** Debe coincidir con la restricción de la columna `agencias.codigo`. */
export const CODIGO_AGENCIA = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;

const MAX_NOMBRE_AGENCIA = 80;
const MAX_CONTACTO = 120;
const MAX_NOTAS = 500;

/** «Eventos Soleil & Co.» → «eventos-soleil-y-co». Sin sufijo: el código es público a propósito. */
export function codigoDeAgencia(nombre: string): string {
  const base = slugificar(nombre).slice(0, 40).replace(/-+$/g, "");
  return base === "invitacion" ? "" : base;
}

/**
 * Lo que llega en `?ag=` es de cualquiera: se queda solo lo que tiene forma
 * de código. Todo lo demás se ignora (el cliente entra igual, sin agencia).
 */
export function codigoDeEnlace(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const limpio = valor.trim().toLowerCase();
  return CODIGO_AGENCIA.test(limpio) ? limpio : null;
}

export interface AgenciaLimpia {
  nombre: string;
  codigo: string;
  contacto: string | null;
  notas: string | null;
}

export type ResultadoAgencia = { ok: true; agencia: AgenciaLimpia } | { ok: false; error: string };

export function limpiarAgencia(entrada: {
  nombre?: unknown;
  codigo?: unknown;
  contacto?: unknown;
  notas?: unknown;
}): ResultadoAgencia {
  const texto = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

  const nombre = texto(entrada.nombre, MAX_NOMBRE_AGENCIA);
  if (nombre.length < 2) return { ok: false, error: "Escribe el nombre de la agencia (mínimo 2 letras)." };

  // Si el equipo no escribe código, sale del nombre. Si lo escribe, se normaliza igual.
  const pedido = texto(entrada.codigo, 40);
  const codigo = pedido ? codigoDeAgencia(pedido) : codigoDeAgencia(nombre);
  if (!CODIGO_AGENCIA.test(codigo)) {
    return {
      ok: false,
      error: "El código del enlace necesita entre 3 y 40 letras, números o guiones (sin espacios ni tildes).",
    };
  }

  return {
    ok: true,
    agencia: {
      nombre,
      codigo,
      contacto: texto(entrada.contacto, MAX_CONTACTO) || null,
      notas: texto(entrada.notas, MAX_NOTAS) || null,
    },
  };
}

/** La dirección que se le da a la agencia para compartir con sus clientes. */
export function enlaceDeAgencia(urlBase: string, codigo: string): string {
  return `${urlBase.replace(/\/+$/, "")}/modelos?ag=${encodeURIComponent(codigo)}`;
}

/* ============================================================
   LA ELECCIÓN
   ============================================================ */

/**
 * El plan con que nace un pedido que el cliente armó solo. En el espacio de
 * plantillas no se enseñan precios, así que el plan no lo elige el cliente: el
 * equipo lo confirma con él por WhatsApp y lo ajusta en la ficha (y el
 * contrato se vuelve a congelar al cambiarlo). Popular es el producto de
 * referencia.
 */
export const PLAN_AL_ELEGIR: Plan = "popular";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type TipoDePlantilla = "sistema" | "html";

/** ¿Es el id de una plantilla del sistema, de una HTML del equipo, o nada de eso? */
export function tipoDePlantillaElegida(id: unknown): TipoDePlantilla | null {
  if (typeof id !== "string") return null;
  if (PLANTILLAS.some((p) => p.id === id)) return "sistema";
  if (UUID.test(id)) return "html";
  return null;
}

export interface EleccionValidada {
  nombre: string;
  telefono: string;
  tipoEvento: TipoEvento;
  plantilla: string;
  agencia: string | null;
  clave: string;
}

export type ResultadoEleccion = { ok: true; eleccion: EleccionValidada } | { ok: false; error: string };

export function validarEleccion(body: unknown): ResultadoEleccion {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Datos inválidos." };
  }
  const b = body as Record<string, unknown>;
  const texto = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

  const nombre = texto(b.nombre, 100);
  if (nombre.length < 2) return { ok: false, error: "Escribe tu nombre." };

  const telefono = normalizarTelefono(texto(b.telefono, 30));
  if (!telefonoValido(telefono)) {
    return { ok: false, error: "El WhatsApp no parece válido. Revísalo: es como te escribiremos." };
  }

  const tipo = texto(b.tipo_evento, 40);
  if (!(tipo in TIPOS_EVENTO)) return { ok: false, error: "Elige el tipo de evento." };

  const plantilla = texto(b.plantilla, 60);
  if (tipoDePlantillaElegida(plantilla) === null) return { ok: false, error: "Esa plantilla no existe." };

  // Sin consentimiento no hay pedido: es un dato personal que se nos confía para contactarlo.
  if (b.consentimiento !== true) return { ok: false, error: "Falta aceptar que te contactemos." };

  // La genera el navegador (un UUID por intento): convierte el doble clic en un solo pedido.
  const clave = texto(b.clave_idempotencia, 64);
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(clave)) return { ok: false, error: "Falta la clave de envío." };

  return {
    ok: true,
    eleccion: {
      nombre,
      telefono,
      tipoEvento: tipo as TipoEvento,
      plantilla,
      agencia: codigoDeEnlace(b.agencia),
      clave,
    },
  };
}

/**
 * Las notas que quedan en el pedido para quien lo atienda: de dónde vino y
 * qué eligió. Sin datos del cliente: eso ya está en su ficha.
 */
export function notaDeEleccion(opciones: {
  plantilla: string;
  nombrePlantilla: string;
  agencia: string | null;
}): string {
  return (
    `Llegó solo desde el espacio de plantillas` +
    (opciones.agencia ? ` (agencia: ${opciones.agencia})` : "") +
    `. Eligió «${opciones.nombrePlantilla}» (${opciones.plantilla}). ` +
    `El plan y el precio no se le mostraron: confirmarlos con el cliente.`
  );
}

/* ============================================================
   ENVIAR EL FORMULARIO (solo con el pago confirmado)
   ============================================================ */

export type ReglaEnvioFormulario =
  | { ok: true; conPago: boolean; motivo: string | null }
  | { ok: false; error: string };

/**
 * Al elegir plantilla el cliente ya NO recibe el formulario: el equipo se lo
 * envía cuando el pago está confirmado (decisión del 2026-12-04). Con pago
 * (abonado > 0) se envía sin más. Sin pago, solo con una autorización
 * explícita: un motivo de verdad, que queda en la auditoría.
 */
export function reglaEnvioFormulario(abonado: number, motivo: unknown): ReglaEnvioFormulario {
  if (Number.isFinite(abonado) && abonado > 0) return { ok: true, conPago: true, motivo: null };
  const m = typeof motivo === "string" ? motivo.replace(/\s+/g, " ").trim().slice(0, 300) : "";
  if (m.length < 5) {
    return {
      ok: false,
      error: "Todavía no hay un pago confirmado. Registra el pago, o escribe el motivo para enviarlo sin pago.",
    };
  }
  return { ok: true, conPago: false, motivo: m };
}

/* ============================================================
   EL RESUMEN POR AGENCIA
   ============================================================ */

export interface PedidoDeAgencia {
  agencia_id: string | null;
  estado: string;
  creado_en: string;
}

export interface ResumenAgencia {
  /** Cuántos clientes eligieron plantilla por su enlace, en total. */
  pedidos: number;
  /** Cuántos en los últimos 30 días. */
  ultimos30: number;
  /** Cuántos ya llenaron el formulario (o pasaron de esa etapa). */
  conFormulario: number;
  /** Cuándo llegó el último, en ISO. */
  ultimo: string | null;
}

const DIA_MS = 86_400_000;
const SIN_FORMULARIO = ["nuevo", "formulario_enviado"];

/**
 * Cuenta, por agencia, lo que trajo. Pura: el reloj entra como parámetro
 * para poder probarla sin depender de la fecha de hoy. Un pedido sin agencia
 * no cuenta para nadie.
 */
export function resumirPorAgencia(pedidos: PedidoDeAgencia[], ahoraMs: number): Map<string, ResumenAgencia> {
  const resumen = new Map<string, ResumenAgencia>();
  for (const p of pedidos) {
    if (!p.agencia_id) continue;
    const r = resumen.get(p.agencia_id) ?? { pedidos: 0, ultimos30: 0, conFormulario: 0, ultimo: null };
    r.pedidos++;
    const creado = Date.parse(p.creado_en);
    if (Number.isFinite(creado) && ahoraMs - creado <= 30 * DIA_MS) r.ultimos30++;
    if (!SIN_FORMULARIO.includes(p.estado)) r.conFormulario++;
    if (!r.ultimo || p.creado_en > r.ultimo) r.ultimo = p.creado_en;
    resumen.set(p.agencia_id, r);
  }
  return resumen;
}

/** El reloj, aparte para que las páginas de servidor no lo llamen en el render (y las pruebas puedan pasar el suyo). */
export function ahoraEnMs(): number {
  return Date.now();
}
