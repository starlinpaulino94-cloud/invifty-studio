import type { Plan } from "@/lib/tipos";

/**
 * PRECIOS MAYORISTAS SUGERIDOS PARA AGENCIAS — edítalos AQUÍ
 * ===========================================================
 * Son SOLO una sugerencia al registrar un paquete: el equipo puede escribir
 * otro precio por paquete y el que se guarda es el del paquete (queda
 * congelado en cada cupo consumido). Cambiar esto no toca nada ya vendido.
 *
 * Salen del mensaje de precios especiales del propietario (2026-12-04):
 * Esencial 750 · Popular 1,500 · Premium 2,400 · Personalizado desde 3,900.
 * ⚠️ SUPUESTO por confirmar (tarjeta 0.1): «Personalizado» = plan «luxury».
 */
export const PRECIO_MAYORISTA_SUGERIDO: Record<Plan, number> = {
  esencial: 750,
  popular: 1500,
  premium: 2400,
  luxury: 3900,
};

/**
 * Tamaño mínimo de paquete que anunciaba el mensaje («a partir de 10
 * invitaciones mensuales»). Es un AVISO, no un bloqueo: la regla del mínimo
 * mensual sigue sin decidir (tarjeta 0.1), así que el sistema no la impone.
 */
export const PAQUETE_MINIMO_SUGERIDO = 10;
