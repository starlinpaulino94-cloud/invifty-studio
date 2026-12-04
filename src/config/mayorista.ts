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

/**
 * Cuánto puede valer, como máximo, el precio al que una agencia dice haber
 * vendido: este número de veces el precio de lista de su plan. Es un tope de
 * cordura contra un «dedazo» (250000 en vez de 2500), no una regla comercial.
 * ⚠️ Los límites de precio de venta (tarjeta 0.6) siguen sin decidir; ajústalo aquí.
 */
export const LIMITE_PRECIO_VENTA_VECES_LISTA = 100;
