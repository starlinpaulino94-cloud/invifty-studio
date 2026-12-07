"use server";

import { revalidatePath } from "next/cache";
import { crearClienteServidor } from "./supabase/servidor";
import { exigirPermiso, registrarAccion, type Firmante } from "./auditoria";
import { registrarError } from "./registro";
import { hoyEnRD } from "./fechas";
import {
  efectosDeEstado, esEstadoDemo, exigeMotivo, fechaValida, limpiarAnotacion, limpiarDemo, LIMITES,
  ROTULO_ESTADO, type EstadoDemo, type TipoDeAnotacion,
} from "./demos-agencia";

/**
 * Las acciones del cuaderno de demos a agencias (/panel/demos-agencia).
 * Con el mismo permiso que las agencias y las demos públicas
 * (`marcar_demos`), comprobado AQUÍ en el servidor. Nunca lanzan: devuelven
 * `{ ok, error }` para que el panel lo diga en pantalla.
 *
 * Cada cambio deja una línea en la bitácora de la demo (quién y cuándo) y,
 * con datos técnicos solamente, en la auditoría general.
 */

type Resultado<T> = ({ ok: true } & T) | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function errorDeBase(e: { code?: string; message?: string } | null | undefined, plano: string): string {
  if (e?.code === "42P01") return "Falta correr la migración 20261219090000_demos-agencia en Supabase (SQL Editor).";
  if (e?.code === "23503") return "Esa agencia, plantilla o invitación ya no existe.";
  return `${plano}: ${(e?.message ?? "sin respuesta").slice(0, 160)}`;
}

type Cliente = Awaited<ReturnType<typeof crearClienteServidor>>;

async function anotar(
  supabase: Cliente,
  quien: Firmante,
  demoId: string,
  fila: { tipo: TipoDeAnotacion; estado_anterior?: string | null; estado_nuevo?: string | null; texto?: string | null }
) {
  const { error } = await supabase.from("demos_agencia_bitacora").insert({
    demo_id: demoId,
    tipo: fila.tipo,
    estado_anterior: fila.estado_anterior ?? null,
    estado_nuevo: fila.estado_nuevo ?? null,
    texto: fila.texto ?? null,
    por_id: quien.id,
    por_email: quien.email,
  });
  // Una bitácora que falla no tumba la operación (ya está hecha), pero se anota en el log.
  if (error) registrarError("demos-agencia", error, { paso: "bitacora", demo: demoId });
}

export async function crearDemoAgencia(entrada: Record<string, unknown>): Promise<Resultado<{ id: string }>> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "marcar_demos");

    const limpia = limpiarDemo(entrada, hoyEnRD());
    if (!limpia.ok) return { ok: false, error: limpia.error };
    const d = limpia.demo;

    // Si ya dice que se envió, nace «enviada»; si no, «preparando».
    const estado: EstadoDemo = d.enviada_en ? "enviada" : "preparando";
    const { data, error } = await supabase
      .from("demos_agencia")
      .insert({ ...d, estado, creado_por: quien.id, creado_por_email: quien.email })
      .select("id")
      .single();
    if (error || !data) return { ok: false, error: errorDeBase(error, "No se pudo crear") };

    await anotar(supabase, quien, data.id, { tipo: "creada", estado_nuevo: estado });
    await registrarAccion(supabase, quien, "demo_agencia:crear", "demo_agencia", data.id, {
      estado, agencia: d.agencia_id, plantilla: d.plantilla_html_id, invitacion: d.invitacion_id,
    });
    revalidatePath("/panel/demos-agencia");
    return { ok: true, id: data.id };
  } catch (e) {
    registrarError("demos-agencia", e, { paso: "crear" });
    return { ok: false, error: (e as Error).message.slice(0, 200) };
  }
}

/** Corrige los datos de la demo (no su estado: eso deja huella aparte). */
export async function actualizarDemoAgencia(id: string, entrada: Record<string, unknown>): Promise<Resultado<object>> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "marcar_demos");
    if (!UUID.test(String(id))) return { ok: false, error: "Demo no válida." };

    const limpia = limpiarDemo(entrada, hoyEnRD());
    if (!limpia.ok) return { ok: false, error: limpia.error };

    const { data, error } = await supabase
      .from("demos_agencia")
      .update({ ...limpia.demo, actualizado_en: new Date().toISOString() })
      .eq("id", id)
      .select("id")
      .maybeSingle();
    if (error) return { ok: false, error: errorDeBase(error, "No se pudo guardar") };
    // Sin esta comprobación un permiso o un id equivocado «guardaba» cero filas y decía que sí.
    if (!data) return { ok: false, error: "No se encontró esa demo." };

    await registrarAccion(supabase, quien, "demo_agencia:editar", "demo_agencia", id, {});
    revalidatePath("/panel/demos-agencia");
    revalidatePath(`/panel/demos-agencia/${id}`);
    return { ok: true };
  } catch (e) {
    registrarError("demos-agencia", e, { paso: "editar", demo: id });
    return { ok: false, error: (e as Error).message.slice(0, 200) };
  }
}

/**
 * Mueve la demo a otro estado. Al perderla el motivo es obligatorio (queda
 * en `resultado`); al ganarla, el texto es opcional. Se completa sola la
 * fecha de envío y se quita el próximo contacto al cerrar.
 */
export async function cambiarEstadoDemoAgencia(id: string, estado: string, texto?: string): Promise<Resultado<object>> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "marcar_demos");
    if (!UUID.test(String(id))) return { ok: false, error: "Demo no válida." };
    if (!esEstadoDemo(estado)) return { ok: false, error: "Ese estado no existe." };

    const nota = typeof texto === "string" ? texto.trim() : "";
    if (exigeMotivo(estado) && nota.length < 2) {
      return { ok: false, error: "Cuéntanos por qué se perdió (mínimo 2 letras): de ahí se aprende." };
    }
    let motivo: string | null = null;
    if (nota) {
      const limpia = limpiarAnotacion(nota);
      if (!limpia.ok) return { ok: false, error: limpia.error };
      motivo = limpia.texto.slice(0, LIMITES.resultado);
    }

    const { data: actual, error: errLectura } = await supabase
      .from("demos_agencia")
      .select("estado, enviada_en, proximo_contacto")
      .eq("id", id)
      .maybeSingle();
    if (errLectura) return { ok: false, error: errorDeBase(errLectura, "No se pudo leer la demo") };
    if (!actual) return { ok: false, error: "No se encontró esa demo." };
    if (actual.estado === estado) return { ok: false, error: `Ya está en «${ROTULO_ESTADO[estado]}».` };

    const efectos = efectosDeEstado(actual, estado, hoyEnRD());
    const ahora = new Date().toISOString();
    const { error } = await supabase
      .from("demos_agencia")
      .update({
        estado,
        ...efectos,
        estado_cambiado_en: ahora,
        actualizado_en: ahora,
        // El motivo solo se guarda al cerrar; al reabrir se limpia el de antes.
        resultado: estado === "ganada" || estado === "perdida" ? motivo : null,
      })
      .eq("id", id);
    if (error) return { ok: false, error: errorDeBase(error, "No se pudo cambiar el estado") };

    await anotar(supabase, quien, id, {
      tipo: "estado", estado_anterior: actual.estado, estado_nuevo: estado, texto: motivo,
    });
    await registrarAccion(supabase, quien, "demo_agencia:estado", "demo_agencia", id, {
      de: actual.estado, a: estado,
    });
    revalidatePath("/panel/demos-agencia");
    revalidatePath(`/panel/demos-agencia/${id}`);
    return { ok: true };
  } catch (e) {
    registrarError("demos-agencia", e, { paso: "estado", demo: id });
    return { ok: false, error: (e as Error).message.slice(0, 200) };
  }
}

/** Anota un contacto o una nota en la bitácora y, si se pide, agenda el próximo contacto. */
export async function anotarEnDemoAgencia(
  id: string,
  tipo: string,
  texto: string,
  proximoContacto?: string | null
): Promise<Resultado<object>> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "marcar_demos");
    if (!UUID.test(String(id))) return { ok: false, error: "Demo no válida." };
    if (tipo !== "nota" && tipo !== "contacto") return { ok: false, error: "Tipo de anotación no válido." };

    const limpia = limpiarAnotacion(texto);
    if (!limpia.ok) return { ok: false, error: limpia.error };

    const proximo = typeof proximoContacto === "string" ? proximoContacto.trim() : "";
    if (proximo && !fechaValida(proximo)) return { ok: false, error: "La fecha del próximo contacto no es válida." };

    const { data: existe, error: errLectura } = await supabase
      .from("demos_agencia").select("id").eq("id", id).maybeSingle();
    if (errLectura) return { ok: false, error: errorDeBase(errLectura, "No se pudo leer la demo") };
    if (!existe) return { ok: false, error: "No se encontró esa demo." };

    if (proximo) {
      const { error } = await supabase
        .from("demos_agencia")
        .update({ proximo_contacto: proximo, actualizado_en: new Date().toISOString() })
        .eq("id", id);
      if (error) return { ok: false, error: errorDeBase(error, "No se pudo agendar el contacto") };
    }

    await anotar(supabase, quien, id, {
      tipo,
      texto: proximo ? `${limpia.texto} (próximo contacto: ${proximo})` : limpia.texto,
    });
    revalidatePath("/panel/demos-agencia");
    revalidatePath(`/panel/demos-agencia/${id}`);
    return { ok: true };
  } catch (e) {
    registrarError("demos-agencia", e, { paso: "anotar", demo: id });
    return { ok: false, error: (e as Error).message.slice(0, 200) };
  }
}
