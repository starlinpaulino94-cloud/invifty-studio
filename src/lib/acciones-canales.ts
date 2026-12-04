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
      .select("canal, canal_detalle, agencia_id, cupo_plan")
      .eq("id", pedidoId)
      .single();
    if (!antes) return { ok: false, error: "Pedido no encontrado." };

    // Un pedido que ya gastó un cupo no cambia de agencia a escondidas: el cupo es de la agencia actual.
    if (antes.cupo_plan && (antes.agencia_id ?? null) !== canal.agenciaId) {
      return {
        ok: false,
        error: "Este pedido ya gastó un cupo de su agencia actual. Para cambiarlo de agencia, cancela el pedido (el cupo vuelve si aún no se diseñó) o ajusta los cupos de ambas agencias con un motivo.",
      };
    }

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

/** Tope por vez: un lote de cientos de pedidos a ciegas es una equivocación esperando. */
const MAX_LOTE = 200;

/**
 * Clasifica en lote pedidos que están «sin clasificar» (la pantalla
 * /panel/canales/sin-clasificar). Solo toca los que SIGUEN sin clasificar:
 * lo ya clasificado se corrige uno a uno, con su historia a la vista.
 * Misma regla que la corrección individual: permiso de edición, canal con su
 * dato, motivo obligatorio y una fila de auditoría por pedido.
 */
export async function corregirCanalEnLote(
  ids: string[],
  formData: FormData
): Promise<{ ok: boolean; error?: string; cambiados?: number }> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "editar_fichas");

    const limpios = Array.from(new Set((ids ?? []).filter((i) => typeof i === "string" && /^[0-9a-f-]{36}$/i.test(i))));
    if (limpios.length === 0) return { ok: false, error: "Marca al menos un pedido." };
    if (limpios.length > MAX_LOTE) return { ok: false, error: `Máximo ${MAX_LOTE} pedidos por vez.` };

    const canal = await resolverCanalManual(supabase, canalDeFormData(formData));
    if (!canal.ok) return { ok: false, error: canal.error };
    const correccion = validarCorreccion({ canal: canal.canal, detalle: canal.detalle, motivo: formData.get("motivo") });
    if (!correccion.ok) return { ok: false, error: correccion.error };

    const { data, error } = await supabase
      .from("pedidos")
      .update({
        canal: canal.canal,
        canal_detalle: canal.detalle,
        agencia_id: canal.agenciaId,
        canal_corregido_en: new Date().toISOString(),
        canal_corregido_por: quien.id,
        canal_corregido_motivo: correccion.motivo,
      })
      .in("id", limpios)
      .eq("canal", "sin_clasificar")
      .select("id");
    if (error) {
      registrarError("corregir-canal-lote", error, { pedidos: limpios.length });
      return { ok: false, error: "No se pudo guardar. ¿Corriste la migración de canal de origen?" };
    }

    const cambiados = (data ?? []) as { id: string }[];
    for (const fila of cambiados) {
      await registrarAccion(supabase, quien, "pedido:corregir_canal", "pedido", fila.id, {
        canal_anterior: etiquetaDeCanal("sin_clasificar"),
        canal_nuevo: etiquetaDeCanal(canal.canal, canal.detalle),
        motivo: correccion.motivo,
        en_lote: true,
      });
    }

    revalidatePath("/panel");
    revalidatePath("/panel/canales/sin-clasificar");
    revalidatePath("/panel/agencias");
    return { ok: true, cambiados: cambiados.length };
  } catch (err) {
    registrarError("corregir-canal-lote", err, {});
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo clasificar." };
  }
}
