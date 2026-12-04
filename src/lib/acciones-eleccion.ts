"use server";

import { revalidatePath } from "next/cache";
import { crearClienteServidor } from "./supabase/servidor";
import { exigirPermiso, registrarAccion, registrarCambioEstado } from "./auditoria";
import { balancePagos } from "./pagos";
import { reglaEnvioFormulario } from "./agencias";
import { registrarError } from "./registro";
import { asegurarCupo } from "./cupos-servidor";

/**
 * ENVIAR EL FORMULARIO DE UN PEDIDO ELEGIDO EN EL ESPACIO DE PLANTILLAS
 * ======================================================================
 * El cliente que elige plantilla no recibe el formulario: queda «pendiente
 * de pago». Cuando el equipo confirma el pago, pulsa «Enviar formulario»:
 * aquí nace el formulario (con su token) y el pedido pasa a «formulario
 * enviado». Sin pago confirmado solo se puede con un motivo, que queda en
 * la auditoría.
 *
 * Si el pedido viene de una agencia con cupos, aquí se gasta su cupo. Sin cupo
 * el pedido queda pendiente de aprobación: el equipo lo autoriza escribiendo
 * un motivo (`autorizacionCupo`), que queda en el libro y en la auditoría.
 *
 * Nunca lanza hacia la pantalla: devuelve { ok, error }.
 */
export async function enviarFormularioDePedido(
  pedidoId: string,
  motivo?: string,
  autorizacionCupo?: string
): Promise<{ ok: boolean; error?: string; pendienteDeCupo?: boolean }> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "cambiar_estado");

    const { data: pedido } = await supabase
      .from("pedidos")
      .select("id, estado, formularios(token), pagos(monto, tipo, anulado_en)")
      .eq("id", pedidoId)
      .single();
    if (!pedido) return { ok: false, error: "Pedido no encontrado." };

    // Ya tiene formulario: no se crea otro (doble clic o dos personas del equipo).
    const yaTiene = ((pedido.formularios as { token: string }[] | null) ?? []).length > 0;
    if (yaTiene) return { ok: true };

    const abonado = balancePagos(
      ((pedido.pagos as { monto: number; tipo: "pago" | "reembolso" | "ajuste"; anulado_en: string | null }[] | null) ?? [])
    );
    const regla = reglaEnvioFormulario(abonado, motivo);
    if (!regla.ok) return { ok: false, error: regla.error };

    // Pedido de una agencia: este es el momento de gastar su cupo (pago confirmado + formulario).
    // Primero el cupo: si falla el formulario, reintentar no gasta dos (idempotente).
    const cupo = await asegurarCupo(supabase, quien, pedidoId, { autorizacion: autorizacionCupo ?? null });
    if (!cupo.ok) return { ok: false, error: cupo.error, pendienteDeCupo: cupo.pendiente };

    const token = crypto.randomUUID().replace(/-/g, "");
    const { error } = await supabase.from("formularios").insert({ pedido_id: pedidoId, token });
    if (error) return { ok: false, error: "No se pudo crear el formulario. Inténtalo de nuevo." };

    if (pedido.estado === "nuevo") {
      await supabase.from("pedidos").update({ estado: "formulario_enviado" }).eq("id", pedidoId);
      await registrarCambioEstado(
        supabase, quien, "pedido", pedidoId, "nuevo", "formulario_enviado",
        regla.conPago ? "pago confirmado: formulario enviado" : "formulario enviado sin pago, con autorización"
      );
    }
    await registrarAccion(supabase, quien, "pedido:enviar_formulario", "pedido", pedidoId, {
      con_pago: regla.conPago,
      motivo: regla.motivo,
    });

    revalidatePath("/panel");
    revalidatePath(`/panel/pedidos/${pedidoId}`);
    return { ok: true };
  } catch (err) {
    registrarError("enviar-formulario", err, { pedido: pedidoId });
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo enviar el formulario." };
  }
}
