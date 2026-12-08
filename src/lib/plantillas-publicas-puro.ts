import { ORDEN_PLANES } from "./planes";
import type { Plan } from "./tipos";

/**
 * QUÉ PLAN USA LA MUESTRA EN VIVO DE UNA PLANTILLA
 * ================================================
 * Una plantilla HTML oculta las secciones que el plan no incluye (el itinerario
 * y la mesa de regalos empiezan en Premium). Si la muestra se dibujara con el plan
 * más bajo, el visitante vería MENOS de lo que la tarjeta anuncia. Por eso, sin
 * `?plan=`, la muestra se dibuja con el plan más completo: enseña TODAS las
 * secciones que tiene la plantilla. Con `?plan=` se sigue respetando.
 *
 * Vive aparte de plantillas-publicas.ts porque eso toca la base (solo servidor) y esto lo usa también el navegador.
 */
export const PLAN_DE_MUESTRA_COMPLETA: Plan = ORDEN_PLANES[ORDEN_PLANES.length - 1];

export function planDeMuestraHtml(plan: string | undefined): Plan {
  return (ORDEN_PLANES as string[]).includes(plan ?? "") ? (plan as Plan) : PLAN_DE_MUESTRA_COMPLETA;
}
