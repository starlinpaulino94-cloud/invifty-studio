import type { SupabaseClient } from "@supabase/supabase-js";
import { registrarError } from "./registro";

/**
 * Anota un cambio del precio de venta de una agencia: quién, cuándo y de cuánto a
 * cuánto (tabla `precios_venta_historial`, solo se agrega). Lo comparten la
 * edición de la agencia y la del equipo. Nunca rompe a quien llama.
 */
export async function registrarCambioPrecioVenta(
  supabase: SupabaseClient,
  e: {
    pedidoId: string; agenciaId: string | null; anterior: number | null; nuevo: number | null;
    origen: "agencia" | "equipo"; usuarioId: string | null; usuarioEmail: string | null;
  }
): Promise<void> {
  const { error } = await supabase.from("precios_venta_historial").insert({
    pedido_id: e.pedidoId, agencia_id: e.agenciaId, precio_anterior: e.anterior, precio_nuevo: e.nuevo,
    origen: e.origen, cambiado_por: e.usuarioId, cambiado_por_email: e.usuarioEmail,
  });
  if (error) registrarError("precio-venta", error, { paso: "historial", pedido: e.pedidoId });
}
