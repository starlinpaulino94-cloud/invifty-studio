import type { SupabaseClient } from "@supabase/supabase-js";
import { contratoDePedido, type ContratoCapacidades } from "./capacidades";
import { sanearCortesias } from "./secciones";
import type { Cortesia } from "./tipos";

/**
 * LO QUE UN PEDIDO TIENE DERECHO A LLEVAR
 * ========================================
 * El contrato congelado más las cortesías. Se lee de la base en un solo
 * sitio, y tolera que la migración de las cortesías aún no esté corrida:
 * sin la columna, el pedido simplemente no tiene cortesías (y el sistema
 * sigue funcionando con lo que el plan incluye).
 */
export async function cargarContratoDePedido(
  supabase: SupabaseClient,
  pedidoId: string
): Promise<{ contrato: ContratoCapacidades; cortesias: Cortesia[]; plan: string } | null> {
  let { data, error } = await supabase
    .from("pedidos")
    .select("plan, capacidades_contratadas, cortesias")
    .eq("id", pedidoId)
    .single();

  if (error && /cortesias|column|schema/i.test(error.message)) {
    ({ data, error } = await supabase
      .from("pedidos")
      .select("plan, capacidades_contratadas")
      .eq("id", pedidoId)
      .single());
  }
  if (error || !data) return null;

  return {
    contrato: contratoDePedido(data),
    cortesias: sanearCortesias((data as { cortesias?: unknown }).cortesias),
    plan: data.plan,
  };
}
