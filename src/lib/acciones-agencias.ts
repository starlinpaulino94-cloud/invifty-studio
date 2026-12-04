"use server";

import { revalidatePath } from "next/cache";
import { crearClienteServidor } from "./supabase/servidor";
import { exigirPermiso, registrarAccion } from "./auditoria";
import { limpiarAgencia } from "./agencias";
import { registrarError } from "./registro";

/**
 * Las acciones de agencias. Con el mismo permiso que las demos públicas
 * (`marcar_demos`): es el mismo escaparate. Nunca lanzan: devuelven
 * `{ ok, error }` para que el panel lo diga en pantalla.
 */

type Resultado<T> = ({ ok: true } & T) | { ok: false; error: string };

export async function crearAgencia(entrada: {
  nombre: string;
  codigo?: string;
  contacto?: string;
  notas?: string;
}): Promise<Resultado<{ id: string; codigo: string }>> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "marcar_demos");

    const limpia = limpiarAgencia(entrada);
    if (!limpia.ok) return { ok: false, error: limpia.error };
    const { nombre, codigo, contacto, notas } = limpia.agencia;

    const { data, error } = await supabase
      .from("agencias")
      .insert({ nombre, codigo, contacto, notas })
      .select("id")
      .single();
    if (error || !data) {
      if (error?.code === "23505") {
        return { ok: false, error: `Ya hay una agencia con el código «${codigo}». Escribe otro.` };
      }
      if (error?.code === "42P01") {
        return { ok: false, error: "Falta correr la migración 20261207090000_agencias-y-eleccion en Supabase." };
      }
      return { ok: false, error: `No se pudo crear: ${(error?.message ?? "sin respuesta").slice(0, 160)}` };
    }

    await registrarAccion(supabase, quien, "agencia:crear", "agencia", data.id, { nombre, codigo });
    revalidatePath("/panel/agencias");
    return { ok: true, id: data.id, codigo };
  } catch (e) {
    registrarError("agencias", e, { paso: "crear" });
    return { ok: false, error: (e as Error).message.slice(0, 200) };
  }
}

export async function cambiarEstadoAgencia(id: string, activa: boolean): Promise<Resultado<object>> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "marcar_demos");

    const { error } = await supabase.from("agencias").update({ activa: activa === true }).eq("id", id);
    if (error) return { ok: false, error: `No se pudo cambiar: ${error.message.slice(0, 160)}` };

    await registrarAccion(supabase, quien, activa ? "agencia:activar" : "agencia:desactivar", "agencia", id);
    revalidatePath("/panel/agencias");
    return { ok: true };
  } catch (e) {
    registrarError("agencias", e, { paso: "estado" });
    return { ok: false, error: (e as Error).message.slice(0, 200) };
  }
}
