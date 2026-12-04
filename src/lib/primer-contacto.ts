import type { SupabaseClient } from "@supabase/supabase-js";
import {
  canalDeEntrada, resolverConflicto, tieneSenal,
  type AgenciaComprobada, type CanalResuelto, type Toque,
} from "./canales";

/**
 * EL PRIMER CONTACTO DE QUIEN LLEGA A UNA RUTA PÚBLICA
 * =====================================================
 * Elegir plantilla y registrar una visita necesitan responder lo mismo:
 * «¿de qué canal viene esta persona?». La respuesta sale de su primer
 * contacto (la cookie vigente, o lo que trae la solicitud si el navegador no
 * la guardó) y se COMPRUEBA en la base: una agencia pausada o inexistente no
 * atribuye. Una sola función para las dos, para que nunca se contradigan.
 */

export interface PrimerContacto {
  toque: Toque | null;
  canal: CanalResuelto;
  agencia: AgenciaComprobada | null;
  agenciaNombre: string | null;
}

export async function resolverPrimerContacto(
  admin: SupabaseClient,
  entrada: {
    cookie: string | null | undefined;
    /** Lo que trae la solicitud (respaldo si no hay cookie). */
    agencia: string | null;
    utm: Record<string, string>;
    ahoraMs: number;
  }
): Promise<PrimerContacto> {
  const delEnlace: Toque | null = tieneSenal({ ag: entrada.agencia, utm: entrada.utm })
    ? { ag: entrada.agencia, utm: entrada.utm, t: entrada.ahoraMs }
    : null;
  const { toque } = resolverConflicto(entrada.cookie, delEnlace, entrada.ahoraMs);

  let agencia: AgenciaComprobada | null = null;
  let agenciaNombre: string | null = null;
  if (toque?.ag) {
    const { data: ag } = await admin
      .from("agencias")
      .select("id, nombre, codigo")
      .eq("codigo", toque.ag)
      .eq("activa", true)
      .maybeSingle();
    if (ag) {
      agencia = { id: ag.id as string, codigo: ag.codigo as string };
      agenciaNombre = ag.nombre as string;
    }
  }

  return { toque, canal: canalDeEntrada({ agencia, utm: toque?.utm, sinSenal: "directo" }), agencia, agenciaNombre };
}
