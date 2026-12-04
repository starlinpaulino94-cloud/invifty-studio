import { ACUERDO_REQUERIDO, AVISO_CLIENTE, AVISO_CLIENTE_ACTIVO, CLAUSULAS_ACUERDO, VERSION_ACUERDO } from "@/config/acuerdo-agencias";

/**
 * EL ACUERDO DE USO: cuándo se exige y qué texto se muestra
 * ==========================================================
 * Funciones puras (reciben la configuración como parámetro con los valores reales por
 * defecto) para poder probar la regla sin tocar la bandera real.
 */

export interface ConfigAcuerdo { requerido: boolean; version: string }
export const CONFIG_ACUERDO: ConfigAcuerdo = { requerido: ACUERDO_REQUERIDO, version: VERSION_ACUERDO };

/**
 * ¿Esta agencia debe aceptar antes de usar el portal? Solo si la bandera está
 * encendida y todavía no aceptó la versión VIGENTE (una versión nueva pide aceptar de nuevo).
 */
export function debeAceptarAcuerdo(cuenta: { acuerdo_version?: string | null } | null | undefined, config: ConfigAcuerdo = CONFIG_ACUERDO): boolean {
  if (!config.requerido) return false;
  return (cuenta?.acuerdo_version ?? null) !== config.version;
}

/** Campos {…} sin completar: un texto legal con llaves abiertas no está listo para usarse. */
export function llavesSinCompletar(texto: string): string[] {
  return [...texto.matchAll(/\{([^}]*)\}/g)].map((m) => m[1]).filter((c) => c !== "agencia");
}

export function acuerdoParaAgencia(nombreAgencia: string): { version: string; clausulas: { titulo: string; texto: string }[] } {
  return {
    version: VERSION_ACUERDO,
    clausulas: CLAUSULAS_ACUERDO.map((c) => ({ titulo: c.titulo, texto: c.texto.replaceAll("{agencia}", nombreAgencia) })),
  };
}

/** El aviso al cliente final, o null si está apagado. */
export function avisoParaCliente(nombreAgencia: string | null, activo: boolean = AVISO_CLIENTE_ACTIVO): string | null {
  if (!activo || !nombreAgencia) return null;
  return AVISO_CLIENTE.replaceAll("{agencia}", nombreAgencia);
}

export const MENSAJE_ACUERDO_PENDIENTE = "Antes de continuar, acepta el acuerdo de uso en tu portal.";
