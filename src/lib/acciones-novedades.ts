"use server";

import { revalidatePath } from "next/cache";
import { crearClienteServidor } from "./supabase/servidor";
import { registrarError } from "./registro";

/**
 * Marca como vistas las novedades pendientes. Cualquiera del equipo puede:
 * la RLS de la tabla ya limita el acceso al equipo, y marcar algo como visto
 * no cambia ningún dato de negocio. Nunca lanza.
 */
export async function marcarNovedadesVistas(): Promise<{ ok: boolean; error?: string }> {
  try {
    const supabase = await crearClienteServidor();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { ok: false, error: "Tu sesión terminó. Entra de nuevo." };

    const { error } = await supabase
      .from("novedades")
      .update({ vista_en: new Date().toISOString(), vista_por: user.id })
      .is("vista_en", null);
    if (error) return { ok: false, error: `No se pudo marcar: ${error.message.slice(0, 160)}` };

    revalidatePath("/panel", "layout");
    return { ok: true };
  } catch (e) {
    registrarError("novedades", e, { paso: "marcar-vistas" });
    return { ok: false, error: (e as Error).message.slice(0, 200) };
  }
}
