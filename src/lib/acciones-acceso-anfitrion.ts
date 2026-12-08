"use server";

import { revalidatePath } from "next/cache";
import { crearClienteServidor } from "./supabase/servidor";
import { crearClienteAdmin } from "./supabase/admin";
import { exigirPermiso, registrarAccion } from "./auditoria";
import { registrarError } from "./registro";

/**
 * El equipo desbloquea a un cliente que se quedó sin intentos con su PIN (ver lib/acceso-anfitrion.ts).
 * Pide el mismo permiso que las cuentas del portal (`gestionar_cuentas`), comprobado AQUÍ.
 * Nunca lanza: devuelve `{ ok, error }`. El PIN no se ve ni se cambia desde aquí: si lo olvidó,
 * el cliente puede entrar con el enlace secreto de su panel, que el equipo ya tiene en la ficha.
 */
export async function desbloquearAccesoAnfitrion(pedidoId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(pedidoId))) {
      return { ok: false, error: "Pedido no válido." };
    }
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "gestionar_cuentas");

    const { data, error } = await crearClienteAdmin().rpc("desbloquear_acceso_anfitrion", { p_pedido: pedidoId });
    if (error) {
      if (error.code === "42883" || /desbloquear_acceso_anfitrion/.test(error.message)) {
        return { ok: false, error: "Falta correr la migración 20261222090000_acceso-anfitrion en Supabase (SQL Editor)." };
      }
      return { ok: false, error: `No se pudo desbloquear: ${error.message.slice(0, 160)}` };
    }
    if (!data) return { ok: false, error: "Este pedido no tiene un acceso creado." };

    await registrarAccion(supabase, quien, "acceso_anfitrion.desbloquear", "pedido", pedidoId);
    revalidatePath(`/panel/pedidos/${pedidoId}`);
    return { ok: true };
  } catch (e) {
    registrarError("acceso-anfitrion", e, { paso: "desbloquear" });
    return { ok: false, error: (e as Error).message.slice(0, 200) };
  }
}
