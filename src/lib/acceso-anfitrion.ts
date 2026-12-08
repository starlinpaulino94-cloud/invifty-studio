import { normalizarTelefono, telefonoValido } from "./telefono";

/**
 * EL ACCESO SENCILLO DEL ANFITRIÓN
 * ================================
 * El cliente que contrató la invitación elige, en su formulario, cómo recibir las
 * confirmaciones de sus invitados:
 *
 *   · WhatsApp → solo pone su número.
 *   · Panel de Invifty → pone un usuario, su teléfono y un PIN de 4 o 6 dígitos, y con
 *     eso entra a `/anfitrion` a ver quién confirmó.
 *
 * Esta parte es PURA (sin base ni red) para poder probarla: reglas del usuario, del PIN,
 * del teléfono y del bloqueo por intentos. El guardado y la verificación del PIN viven
 * en `acceso-anfitrion-servidor.ts`.
 *
 * Un PIN de 4 dígitos es flojo POR DISEÑO (lo pidió el cliente: fácil de recordar). Lo que lo
 * sostiene no es el PIN sino el freno: pocos intentos y bloqueos cada vez más largos
 * (`MAX_INTENTOS`, `minutosDeBloqueo`), el PIN guardado con una clave que no está en la base,
 * y que lo único que abre es la lista de confirmaciones de UN evento.
 */

export type CanalConfirmaciones = "whatsapp" | "panel";

/** Lo que el formulario guarda de la pregunta de confirmaciones (jamás incluye el PIN). */
export interface ConfigConfirmaciones {
  canal: CanalConfirmaciones | null;
  /** Número que recibe los avisos cuando el canal es WhatsApp (solo dígitos, con país). */
  whatsapp: string;
  /** Usuario elegido cuando el canal es el panel. */
  usuario: string;
  telefono: string;
}

/** Una respuesta guardada (o ausente) del formulario, leída sin fiarse de su forma. */
export function leerConfigConfirmaciones(crudo: unknown): ConfigConfirmaciones {
  const c = crudo && typeof crudo === "object" ? (crudo as Record<string, unknown>) : {};
  const texto = (v: unknown) => (typeof v === "string" ? v : "");
  const canal = c.canal === "whatsapp" || c.canal === "panel" ? c.canal : null;
  const whatsapp = normalizarTelefono(texto(c.whatsapp));
  return {
    canal,
    whatsapp: telefonoValido(whatsapp) ? whatsapp : "",
    usuario: normalizarUsuario(texto(c.usuario)),
    telefono: normalizarTelefono(texto(c.telefono)),
  };
}

// ---------- Usuario ----------

export const USUARIO_MIN = 3;
export const USUARIO_MAX = 24;

/** «María.Pérez» → «maria.perez»: sin acentos, en minúsculas y sin espacios en los bordes. */
export function normalizarUsuario(escrito: string): string {
  return (escrito ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ".");
}

/** Qué le pasa al usuario escrito, dicho en claro, o null si sirve. */
export function problemaDeUsuario(escrito: string): string | null {
  const u = normalizarUsuario(escrito);
  if (!u) return "Elige un nombre de usuario.";
  if (u.length < USUARIO_MIN) return `El usuario necesita al menos ${USUARIO_MIN} caracteres.`;
  if (u.length > USUARIO_MAX) return `El usuario puede tener hasta ${USUARIO_MAX} caracteres.`;
  if (!/^[a-z0-9._-]+$/.test(u)) return "El usuario solo puede llevar letras, números, punto, guion y guion bajo.";
  return null;
}

// ---------- Teléfono ----------

/** Qué le pasa al teléfono escrito, o null si sirve. `quien` ajusta el mensaje («tu WhatsApp»). */
export function problemaDeNumero(escrito: string, quien = "tu teléfono"): string | null {
  const crudo = (escrito ?? "").trim();
  if (!crudo) return `Escribe ${quien}.`;
  const digitos = normalizarTelefono(crudo);
  if (!digitos) return `Escribe ${quien} con números, por ejemplo 809-555-0101.`;
  if (digitos.length < 10) return `A ${quien} le faltan números: tiene ${digitos.length} y necesita al menos 10 (por ejemplo 809-555-0101).`;
  if (!telefonoValido(digitos)) return `${quien[0].toUpperCase()}${quien.slice(1)} tiene demasiados números (máximo 15, con el código del país).`;
  return null;
}

// ---------- PIN ----------

/** Los PIN que cualquiera prueba primero. Fácil no es lo mismo que adivinable en tres intentos. */
function esPinObvio(pin: string): boolean {
  if (/^(\d)\1+$/.test(pin)) return true; // 0000, 111111
  const d = [...pin].map(Number);
  const sube = d.every((n, i) => i === 0 || n === (d[i - 1] + 1) % 10);
  const baja = d.every((n, i) => i === 0 || n === (d[i - 1] + 9) % 10);
  return sube || baja; // 1234, 123456, 4321, 654321, 0123
}

/** Qué le pasa al PIN (4 o 6 dígitos, no obvio), o null si sirve. */
export function problemaDePin(pin: string): string | null {
  if (!/^\d+$/.test(pin ?? "")) return "El PIN lleva solo números.";
  if (pin.length !== 4 && pin.length !== 6) return "El PIN tiene que ser de 4 o de 6 números.";
  if (esPinObvio(pin)) return "Ese PIN es demasiado fácil de adivinar (como 1234 o 0000). Elige otro.";
  return null;
}

// ---------- Bloqueo por intentos ----------

/** Intentos fallidos seguidos antes de bloquear el acceso. */
export const MAX_INTENTOS = 5;

/**
 * Cuánto dura el bloqueo según cuántos bloqueos seguidos lleva (0 = el primero):
 * 15 min, 30, 60… hasta un día. Un PIN de 4 dígitos solo aguanta si probar cuesta tiempo.
 * El mismo cálculo vive en la función SQL `intentar_acceso_anfitrion` (migración
 * 20261222090000): si se cambia aquí, se cambia allá.
 */
export function minutosDeBloqueo(bloqueosSeguidos: number): number {
  const n = Math.max(0, Math.floor(bloqueosSeguidos));
  return Math.min(15 * 2 ** n, 24 * 60);
}

/** Texto de cuánto falta, para el aviso de un acceso bloqueado. */
export function esperaEnPalabras(minutos: number): string {
  if (minutos < 60) return `${Math.max(1, Math.ceil(minutos))} minutos`;
  const h = Math.ceil(minutos / 60);
  return h === 1 ? "1 hora" : `${h} horas`;
}

// ---------- Todo el acceso junto ----------

/** Lo que el cliente escribió para crear su acceso, ya revisado. */
export function revisarAcceso(entrada: {
  usuario: string;
  telefono: string;
  pin: string;
}): { ok: true; usuario: string; telefono: string; pin: string } | { ok: false; error: string; campo: "usuario" | "telefono" | "pin" } {
  const eUsuario = problemaDeUsuario(entrada.usuario);
  if (eUsuario) return { ok: false, error: eUsuario, campo: "usuario" };
  const eTelefono = problemaDeNumero(entrada.telefono, "tu teléfono");
  if (eTelefono) return { ok: false, error: eTelefono, campo: "telefono" };
  const ePin = problemaDePin(entrada.pin);
  if (ePin) return { ok: false, error: ePin, campo: "pin" };
  return {
    ok: true,
    usuario: normalizarUsuario(entrada.usuario),
    telefono: normalizarTelefono(entrada.telefono),
    pin: entrada.pin,
  };
}

/**
 * El número al que irán los avisos de WhatsApp de la invitación, según lo que el cliente eligió.
 *   · eligió el panel → ninguno (los invitados confirman y queda guardado, sin abrir WhatsApp);
 *   · eligió WhatsApp → el número que escribió;
 *   · no eligió (un formulario de antes de esta opción) → el WhatsApp del pedido, como siempre.
 */
export function whatsappParaLaInvitacion(config: ConfigConfirmaciones, whatsappDelPedido: string | null | undefined): string {
  if (config.canal === "panel") return "";
  if (config.canal === "whatsapp" && config.whatsapp) return config.whatsapp;
  return whatsappDelPedido ?? "";
}

/**
 * Lo que se guarda de la pregunta de confirmaciones: solo las claves conocidas, y NUNCA un PIN.
 * El navegador nunca manda el PIN dentro de las respuestas (va a su propia ruta), pero esta
 * limpieza lo garantiza aunque alguien llame a la API a mano: un PIN en `respuestas` quedaría
 * a la vista de todo el equipo y de los respaldos.
 */
export function sanearRespuestasConfirmaciones(respuestas: unknown): Record<string, unknown> {
  const base = respuestas && typeof respuestas === "object" && !Array.isArray(respuestas) ? { ...(respuestas as Record<string, unknown>) } : {};
  const crudo = base["config_rsvp"];
  if (crudo && typeof crudo === "object" && !Array.isArray(crudo)) {
    const c = crudo as Record<string, unknown>;
    const limpio: Record<string, unknown> = {};
    for (const clave of ["fecha_limite", "acompanantes", "canal", "whatsapp", "usuario", "telefono"]) {
      if (typeof c[clave] === "string") limpio[clave] = (c[clave] as string).slice(0, 60);
    }
    base["config_rsvp"] = limpio;
  } else if ("config_rsvp" in base) {
    base["config_rsvp"] = {}; // una forma que no es la nuestra no se guarda tal cual
  }
  return base;
}

/**
 * ¿Puede darse por terminada la pregunta de confirmaciones? Dice qué falta, o null si está bien.
 * `tieneAcceso`: ya hay un usuario + PIN guardados para este pedido.
 */
export function problemaDeConfirmaciones(config: ConfigConfirmaciones, tieneAcceso: boolean): string | null {
  if (!config.canal) return "Elige por dónde quieres recibir las confirmaciones.";
  if (config.canal === "whatsapp") return config.whatsapp ? null : "Escribe el número de WhatsApp donde quieres recibirlas.";
  return tieneAcceso ? null : "Crea tu usuario y tu PIN, y pulsa «Guardar mi acceso».";
}
