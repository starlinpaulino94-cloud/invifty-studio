import { construirFormulario, type Bloque, type ContextoFormulario } from "@/config/formularios";
import type { TipoEvento } from "./tipos";

/**
 * LO QUE LE FALTA RESPONDER AL CLIENTE TRAS UNA CORTESÍA
 * =======================================================
 * El formulario ya completado no se vuelve a pedir entero: solo las
 * preguntas de las secciones que se habilitaron DESPUÉS de que lo completó.
 *
 * El criterio es la fecha, no si hay respuestas: así, si el cliente contesta
 * la mitad y vuelve mañana, las preguntas que le faltan siguen ahí.
 * Un formulario que nunca se completó no tiene «ampliación»: se pregunta
 * completo, y las cortesías ya vienen incluidas.
 */
export function bloquesNuevosPorCortesia(
  tipoEvento: TipoEvento,
  contexto: ContextoFormulario,
  fechaCompletado: string | null | undefined
): Bloque[] {
  const desde = fechaCompletado ? Date.parse(fechaCompletado) : NaN;
  if (!Number.isFinite(desde)) return [];

  const nuevas = new Set(
    contexto.cortesias.filter((c) => Date.parse(c.en) > desde).map((c) => c.seccion)
  );
  if (!nuevas.size) return [];

  return construirFormulario(tipoEvento, contexto).filter(
    (b) => b.requiere && "seccion" in b.requiere && nuevas.has(b.requiere.seccion)
  );
}
