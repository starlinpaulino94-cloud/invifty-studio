"use server";

import { revalidatePath } from "next/cache";
import { crearClienteServidor } from "./supabase/servidor";
import { exigirPermiso, registrarAccion } from "./auditoria";
import { canalDeFormData, resolverCanalManual } from "./canal-pedido";
import { etiquetaDeCanal, validarCorreccion } from "./canales";
import { registrarError } from "./registro";

/**
 * CORREGIR EL CANAL DE UN PEDIDO
 * ===============================
 * El canal se decide solo, pero a veces el cliente cuenta otra cosa por
 * WhatsApp («me lo recomendó una amiga») o llegó por un enlace equivocado.
 * Corregirlo exige permiso de edición, un motivo de verdad y deja firma en
 * el pedido (cuándo, quién, por qué) más el valor anterior y el nuevo en la
 * auditoría: un reporte que se puede cambiar sin rastro no sirve para
 * decidir dónde invertir.
 *
 * Nunca lanza hacia la pantalla: devuelve { ok, error }.
 */
export async function corregirCanal(
  pedidoId: string,
  formData: FormData
): Promise<{ ok: boolean; error?: string }> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "editar_fichas");

    const canal = await resolverCanalManual(supabase, canalDeFormData(formData));
    if (!canal.ok) return { ok: false, error: canal.error };

    const correccion = validarCorreccion({ canal: canal.canal, detalle: canal.detalle, motivo: formData.get("motivo") });
    if (!correccion.ok) return { ok: false, error: correccion.error };

    const { data: antes } = await supabase
      .from("pedidos")
      .select("canal, canal_detalle, agencia_id")
      .eq("id", pedidoId)
      .single();
    if (!antes) return { ok: false, error: "Pedido no encontrado." };

    const mismoCanal =
      antes.canal === canal.canal &&
      (antes.canal_detalle ?? null) === canal.detalle &&
      (antes.agencia_id ?? null) === canal.agenciaId;
    if (mismoCanal) return { ok: false, error: "El pedido ya tiene ese canal." };

    const { error } = await supabase
      .from("pedidos")
      .update({
        canal: canal.canal,
        canal_detalle: canal.detalle,
        agencia_id: canal.agenciaId,
        canal_corregido_en: new Date().toISOString(),
        canal_corregido_por: quien.id,
        canal_corregido_motivo: correccion.motivo,
      })
      .eq("id", pedidoId);
    if (error) {
      registrarError("corregir-canal", error, { pedido: pedidoId });
      return { ok: false, error: "No se pudo guardar. ¿Corriste la migración de canal de origen?" };
    }

    await registrarAccion(supabase, quien, "pedido:corregir_canal", "pedido", pedidoId, {
      canal_anterior: etiquetaDeCanal(antes.canal, antes.canal_detalle),
      canal_nuevo: etiquetaDeCanal(canal.canal, canal.detalle),
      motivo: correccion.motivo,
    });

    revalidatePath("/panel");
    revalidatePath(`/panel/pedidos/${pedidoId}`);
    revalidatePath("/panel/agencias");
    return { ok: true };
  } catch (err) {
    registrarError("corregir-canal", err, { pedido: pedidoId });
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo corregir el canal." };
  }
}
