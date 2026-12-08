"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { crearClienteServidor } from "./supabase/servidor";
import { exigirPermiso, registrarAccion } from "./auditoria";
import { registrarError } from "./registro";
import { estadoDePlantilla } from "./plantillas-biblioteca";
import { limpiarEnlace, ordenarEnlaces, tokenDesdeBytes, type EnlaceFila } from "./enlaces-plantilla";

/**
 * Los enlaces privados de una plantilla (ver lib/enlaces-plantilla.ts).
 * Crear y revocar piden el permiso `marcar_demos` —el mismo del catálogo
 * público y de las demos—, comprobado AQUÍ en el servidor. Leer los enlaces
 * solo exige ser del equipo (RLS). Nunca lanzan: devuelven `{ ok, error }`.
 */

type Resultado<T> = ({ ok: true } & T) | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLUMNAS = "id, token, etiqueta, agencia_id, evento, creado_en, revocado_en, vistas, primera_vista_en, ultima_vista_en";

function errorDeBase(e: { code?: string; message?: string } | null | undefined, plano: string): string {
  if (e?.code === "42P01" || /plantilla_enlaces/.test(e?.message ?? "")) {
    return "Falta correr la migración 20261220090000_enlaces-plantilla en Supabase (SQL Editor).";
  }
  return `${plano}: ${(e?.message ?? "sin respuesta").slice(0, 160)}`;
}

/** Los enlaces de una plantilla, con los vigentes primero. Vacío si la migración aún no corrió. */
export async function listarEnlacesDePlantilla(
  plantillaId: string
): Promise<Resultado<{ enlaces: EnlaceFila[] }>> {
  try {
    const supabase = await crearClienteServidor();
    await exigirPermiso(supabase, "editar_invitaciones");
    if (!UUID.test(String(plantillaId))) return { ok: false, error: "Plantilla no válida." };

    const { data, error } = await supabase
      .from("plantilla_enlaces")
      .select(COLUMNAS)
      .eq("plantilla_id", plantillaId)
      .order("creado_en", { ascending: false })
      .limit(200);
    if (error) return { ok: false, error: errorDeBase(error, "No se pudieron leer los enlaces") };
    return { ok: true, enlaces: ordenarEnlaces((data ?? []) as EnlaceFila[]) };
  } catch (e) {
    registrarError("enlaces-plantilla", e, { paso: "listar" });
    return { ok: false, error: (e as Error).message.slice(0, 200) };
  }
}

export async function crearEnlacePlantilla(
  plantillaId: string,
  entrada: { etiqueta?: unknown; agencia_id?: unknown; evento?: unknown }
): Promise<Resultado<{ enlace: EnlaceFila }>> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "marcar_demos");
    if (!UUID.test(String(plantillaId))) return { ok: false, error: "Plantilla no válida." };

    const limpia = limpiarEnlace(entrada);
    if (!limpia.ok) return { ok: false, error: limpia.error };

    // Un enlace a una plantilla sin convertir mostraría una página vacía.
    const { data: fila } = await supabase
      .from("plantillas_html")
      .select("codigo_html, campos, valores")
      .eq("id", plantillaId)
      .maybeSingle();
    if (!fila) return { ok: false, error: "No se encontró esa plantilla." };
    if (estadoDePlantilla(fila) !== "lista") {
      return { ok: false, error: "Convierte la plantilla en editable y guárdala antes de mandarla: si no, se vería vacía." };
    }

    // El token es el permiso de ver. Si por una casualidad de 1 en 2^192 chocara, se reintenta.
    for (let intento = 0; intento < 3; intento++) {
      const token = tokenDesdeBytes(randomBytes(24));
      const { data, error } = await supabase
        .from("plantilla_enlaces")
        .insert({
          plantilla_id: plantillaId,
          token,
          ...limpia.enlace,
          creado_por: quien.id,
          creado_por_email: quien.email,
        })
        .select(COLUMNAS)
        .single();
      if (error?.code === "23505") continue;
      if (error || !data) return { ok: false, error: errorDeBase(error, "No se pudo crear el enlace") };

      // A la auditoría van solo ids: a quién se mandó vive en la etiqueta del enlace.
      await registrarAccion(supabase, quien, "plantilla_enlace:crear", "plantilla_html", plantillaId, {
        enlace: data.id, agencia: limpia.enlace.agencia_id,
      });
      revalidatePath(`/panel/plantillas/${plantillaId}`);
      return { ok: true, enlace: data as EnlaceFila };
    }
    return { ok: false, error: "No se pudo generar un enlace único. Inténtalo otra vez." };
  } catch (e) {
    registrarError("enlaces-plantilla", e, { paso: "crear", plantilla: plantillaId });
    return { ok: false, error: (e as Error).message.slice(0, 200) };
  }
}

/** Revoca un enlace: deja de funcionar en el acto (quien lo abra verá «no encontrado»). */
export async function revocarEnlacePlantilla(enlaceId: string): Promise<Resultado<object>> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "marcar_demos");
    if (!UUID.test(String(enlaceId))) return { ok: false, error: "Enlace no válido." };

    const { data, error } = await supabase
      .from("plantilla_enlaces")
      .update({ revocado_en: new Date().toISOString() })
      .eq("id", enlaceId)
      .is("revocado_en", null)
      .select("id, plantilla_id")
      .maybeSingle();
    if (error) return { ok: false, error: errorDeBase(error, "No se pudo revocar") };
    // Sin esta comprobación, un id equivocado o ya revocado «revocaba» cero filas y decía que sí.
    if (!data) return { ok: false, error: "Ese enlace no existe o ya estaba revocado." };

    await registrarAccion(supabase, quien, "plantilla_enlace:revocar", "plantilla_html", data.plantilla_id as string, {
      enlace: enlaceId,
    });
    revalidatePath(`/panel/plantillas/${data.plantilla_id}`);
    return { ok: true };
  } catch (e) {
    registrarError("enlaces-plantilla", e, { paso: "revocar", enlace: enlaceId });
    return { ok: false, error: (e as Error).message.slice(0, 200) };
  }
}
