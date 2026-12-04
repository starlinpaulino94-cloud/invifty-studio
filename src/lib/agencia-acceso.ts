import { DIAS_ACTIVACION, HORAS_RECUPERACION } from "./cuentas";

/**
 * ACCESO DE LA AGENCIA — textos y reglas puras
 * =============================================
 * Mismo trato que el portal de clientes (lib/cuentas.ts): el equipo crea el
 * acceso, la agencia lo activa con SU contraseña desde un enlace de un solo
 * uso que vence. Una contraseña jamás viaja por WhatsApp.
 */

export const ESTADOS_ACCESO_AGENCIA = ["pendiente", "activa", "suspendida"] as const;
export type EstadoAccesoAgencia = (typeof ESTADOS_ACCESO_AGENCIA)[number];

export function etiquetaAccesoAgencia(estado: string): string {
  return estado === "pendiente" ? "activación pendiente" : estado === "activa" ? "activa" : "suspendida";
}

export function mensajeActivacionAgencia(nombreAgencia: string, url: string): string {
  return (
    `¡Hola! 🤝 Ya tienes tu portal de agencia en Invifty para ${nombreAgencia}.\n\n` +
    `Desde ahí verás tus invitaciones vendidas, cuántos cupos te quedan de cada plan y tus ganancias.\n\n` +
    `Actívalo aquí (el enlace vence en ${DIAS_ACTIVACION} días) y elige tu contraseña:\n\n` +
    `🔐 ${url}\n\n` +
    `Si el enlace vence, escríbenos y te mandamos uno nuevo. ¡Nunca te pediremos tu contraseña!`
  );
}

export function mensajeRecuperacionAgencia(nombreAgencia: string, url: string): string {
  return (
    `Hola 🤝 Aquí está el enlace para elegir una contraseña nueva del portal de agencia de ${nombreAgencia} ` +
    `(vence en ${HORAS_RECUPERACION} horas y se usa una sola vez):\n\n🔐 ${url}\n\n` +
    `Si tú no lo pediste, avísanos. ¡Nunca te pediremos tu contraseña!`
  );
}

/** Correo válido para ser el usuario del portal. */
export function correoValido(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const c = v.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c) && c.length <= 200 ? c : null;
}
