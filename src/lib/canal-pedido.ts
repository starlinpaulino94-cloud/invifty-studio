import type { SupabaseClient } from "@supabase/supabase-js";
import { validarCanalManual, type CanalManualEntrada, type CanalResuelto } from "./canales";

/**
 * EL CANAL QUE ELIGE EL EQUIPO, CONTRA LA BASE
 * =============================================
 * `validarCanalManual` (puro) comprueba la FORMA de lo que llega del
 * selector. Esto lo termina: una agencia solo vale si existe y está activa
 * (una pausada no atribuye), y su código queda como detalle. Lo usan el
 * alta de pedidos y la corrección de canal, para que las dos apliquen
 * exactamente la misma regla.
 */

export type ResultadoCanalDePedido =
  | { ok: true; canal: CanalResuelto["canal"]; detalle: string | null; agenciaId: string | null }
  | { ok: false; error: string };

export async function resolverCanalManual(
  supabase: SupabaseClient,
  entrada: CanalManualEntrada
): Promise<ResultadoCanalDePedido> {
  const v = validarCanalManual(entrada);
  if (!v.ok) return v;
  if (v.canal !== "agencia" || !v.agenciaId) return v;

  const { data: ag } = await supabase
    .from("agencias")
    .select("id, codigo")
    .eq("id", v.agenciaId)
    .eq("activa", true)
    .maybeSingle();
  if (!ag) return { ok: false, error: "Esa agencia no existe o está pausada." };
  return { ok: true, canal: "agencia", detalle: ag.codigo as string, agenciaId: ag.id as string };
}

/** Los campos del selector (FormData) → la entrada que valida el módulo puro. */
export function canalDeFormData(formData: FormData): CanalManualEntrada {
  return {
    canal: formData.get("canal"),
    agenciaId: formData.get("agencia_id"),
    plataforma: formData.get("plataforma"),
    campana: formData.get("campana"),
    referido: formData.get("referido"),
  };
}
