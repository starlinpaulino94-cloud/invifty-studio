"use server";

import { revalidatePath } from "next/cache";
import { crearClienteServidor } from "./supabase/servidor";
import { exigirPermiso, registrarAccion } from "./auditoria";

/**
 * Dar un error por resuelto, o reabrirlo. Lo comprueba el servidor con el
 * permiso de mantenimiento (esconder el botón no es seguridad), y queda en la
 * auditoría. Si un error «resuelto» vuelve a ocurrir, el monitor lo reabre
 * solo y vuelve a avisar: dar por resuelto algo que no lo estaba no lo esconde.
 */

export type ResultadoError = { ok: true } | { ok: false; error: string };

async function cambiar(id: string, resuelto: boolean): Promise<ResultadoError> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "mantenimiento");
    if (!/^[0-9a-f-]{36}$/i.test(String(id))) return { ok: false, error: "Error no válido." };

    const { data, error } = await supabase
      .from("errores_app")
      .update(
        resuelto
          ? { resuelto_en: new Date().toISOString(), resuelto_por: quien.email }
          : { resuelto_en: null, resuelto_por: null }
      )
      .eq("id", id)
      .select("id");
    if (error) return { ok: false, error: error.message.slice(0, 200) };
    if (!data?.length) return { ok: false, error: "Ese error ya no existe." };

    await registrarAccion(supabase, quien, resuelto ? "error:resolver" : "error:reabrir", "error", id, {});
    revalidatePath("/panel/errores");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message.slice(0, 200) : "No se pudo." };
  }
}

export async function resolverError(id: string): Promise<ResultadoError> {
  return cambiar(id, true);
}

export async function reabrirError(id: string): Promise<ResultadoError> {
  return cambiar(id, false);
}
