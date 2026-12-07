"use server";

import { revalidatePath } from "next/cache";
import { crearClienteServidor } from "./supabase/servidor";
import { exigirPermiso, registrarAccion, registrarCambioEstado } from "./auditoria";
import { decidirNuevoVencimiento } from "./vencimientos";
import { registrarError } from "./registro";
import type { EstadoPedido } from "./tipos";

/**
 * CAMBIAR LA FECHA DE VENCIMIENTO DE UNA INVITACIÓN
 * ==================================================
 * Una renovación, una cortesía o una corrección: el equipo mueve la fecha a mano. Exige permiso de
 * edición y un motivo, y deja en la auditoría la fecha de antes y la de ahora.
 *
 * Además de la fecha:
 *  - se borra `aviso_vencimiento_en`, para que el repaso diario vuelva a avisar cuando se acerque la nueva;
 *  - si estaba «vencida» y la nueva fecha no ha pasado, el pedido vuelve a «activa» (con su fila de
 *    historial de estados); si estaba viva y la fecha nueva ya pasó, queda «vencida» al momento.
 *
 * Nunca lanza hacia la pantalla: devuelve { ok, error }.
 */
export async function cambiarVencimiento(
  pedidoId: string,
  formData: FormData
): Promise<{ ok: boolean; error?: string; nuevoEstado?: string }> {
  try {
    if (!/^[0-9a-f-]{36}$/i.test(pedidoId)) return { ok: false, error: "Pedido no encontrado." };
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "editar_fichas");

    const { data: pedido } = await supabase
      .from("pedidos")
      .select("id, estado, fecha_entrega, fecha_vencimiento")
      .eq("id", pedidoId)
      .maybeSingle();
    if (!pedido) return { ok: false, error: "Pedido no encontrado." };

    const decision = decidirNuevoVencimiento({
      fecha: formData.get("fecha"),
      motivo: formData.get("motivo"),
      estado: pedido.estado as EstadoPedido,
      fechaEntrega: (pedido.fecha_entrega as string | null) ?? null,
      fechaActual: (pedido.fecha_vencimiento as string | null) ?? null,
    });
    if (!decision.ok) return { ok: false, error: decision.error };

    const cambios: Record<string, unknown> = { fecha_vencimiento: decision.fecha, aviso_vencimiento_en: null };
    if (decision.estadoNuevo) cambios.estado = decision.estadoNuevo;

    const { error } = await supabase.from("pedidos").update(cambios).eq("id", pedidoId);
    if (error) {
      registrarError("cambiar-vencimiento", error, { pedido: pedidoId });
      return { ok: false, error: "No se pudo guardar la fecha." };
    }

    await registrarAccion(supabase, quien, "pedido:cambiar_vencimiento", "pedido", pedidoId, {
      anterior: (pedido.fecha_vencimiento as string | null) ?? "sin fecha",
      nuevo: decision.fecha,
      motivo: decision.motivo,
      ...(decision.estadoNuevo ? { estado_anterior: pedido.estado as string } : {}),
    });
    if (decision.estadoNuevo) {
      await registrarCambioEstado(supabase, quien, "pedido", pedidoId, pedido.estado as string, decision.estadoNuevo, `Vencimiento movido: ${decision.motivo}`);
    }

    revalidatePath("/panel");
    revalidatePath("/panel/vencimientos");
    revalidatePath(`/panel/pedidos/${pedidoId}`);
    return { ok: true, nuevoEstado: decision.estadoNuevo ?? undefined };
  } catch (err) {
    registrarError("cambiar-vencimiento", err, { pedido: pedidoId });
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo cambiar el vencimiento." };
  }
}
