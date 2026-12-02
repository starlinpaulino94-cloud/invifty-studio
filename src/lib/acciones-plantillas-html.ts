"use server";

import { crearClienteServidor } from "./supabase/servidor";
import { crearClienteAdmin } from "./supabase/admin";
import { exigirPermiso, registrarAccion } from "./auditoria";
import { registrarError } from "./registro";
import { BUCKET } from "./fotos";
import { esInvitacionDeCodigo } from "./codigo";
import { TIPOS_EVENTO } from "./planes";
import { rutaDeMedioCodigo } from "./codigo-medios";
import { idsYaAlojados, urlsDeMedios } from "./codigo-medios-servidor";
import {
  aplicarCampos, esPlantillaHtml, idsDeMediosDePlantilla, sanearPlantillaHtml, textosSinVincular,
  type PlantillaHtml,
} from "./plantilla-html";

/**
 * BIBLIOTECA DE PLANTILLAS HTML
 * ==============================
 * Guardar una invitación de código propio ya convertida en plantilla
 * editable (lib/plantilla-html.ts) y usarla para otros pedidos.
 *
 * Todo pasa por el servidor y con el permiso de editar invitaciones: ocultar
 * un botón no es seguridad.
 *
 * LOS ARCHIVOS ALOJADOS
 * ---------------------
 * Las imágenes y videos del diseño ({{MEDIO_…}}) viven en la carpeta del
 * pedido donde se hizo. Una plantilla que dependiera de esa carpeta se
 * rompería el día que se borre ese pedido, así que al guardarla se COPIAN a
 * `plantillas/<id>/` y al usarla se copian de ahí a la carpeta del pedido
 * nuevo. Los ids salen del contenido del archivo (lib/codigo-medios.ts): el
 * mismo archivo copiado dos veces es el mismo archivo.
 */

export interface ResumenPlantillaHtml {
  id: string;
  nombre: string;
  descripcion: string | null;
  creado_en: string;
  /** Hasta 5 colores del diseño, para reconocerla de un vistazo. */
  colores: string[];
  textos: number;
  imagenes: number;
  /** Para qué tipos de evento sirve. */
  tiposEvento: string[];
  /** Aprobada por el equipo para el catálogo público. */
  demoPublica: boolean;
}

export type ResultadoPlantilla<T> = ({ ok: true } & T) | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CARPETA = (id: string) => `plantillas/${id}`;
const NO_ENCONTRADO = /not found|does not exist|no such|404/i;

/** Mensaje claro cuando la migración todavía no se aplicó. */
function mensajeDeError(e: unknown): string {
  const texto = e instanceof Error ? e.message : String(e ?? "");
  if (/(tipos_evento|demo_publica)/.test(texto) && /(column|schema cache|could not find|does not exist)/i.test(texto)) {
    return (
      "La ficha de las plantillas todavía no está instalada: falta correr la migración " +
      "20261204090000_plantillas-html-ficha.sql en Supabase (SQL Editor)."
    );
  }
  if (/plantillas_html/.test(texto) && /(relation|does not exist|schema cache|could not find)/i.test(texto)) {
    return (
      "La biblioteca de plantillas todavía no está instalada: falta correr la migración " +
      "20261202090000_plantillas-html.sql en Supabase (SQL Editor)."
    );
  }
  return texto.slice(0, 300) || "Error desconocido.";
}

/** Copia archivos del almacenamiento en tandas. Un origen que ya no existe se omite. */
async function copiarArchivos(
  admin: ReturnType<typeof crearClienteAdmin>,
  pares: { desde: string; hacia: string }[]
): Promise<string | null> {
  for (let i = 0; i < pares.length; i += 5) {
    const tanda = pares.slice(i, i + 5);
    const resultados = await Promise.all(
      tanda.map((p) => admin.storage.from(BUCKET).copy(p.desde, p.hacia))
    );
    for (const { error } of resultados) {
      if (!error) continue;
      // Un marcador sin archivo ya se veía en blanco: se omite, igual que al mostrarlo.
      if (NO_ENCONTRADO.test(error.message)) continue;
      // Destino ya existente: es el mismo archivo (el id sale de su contenido).
      if (/already exists|duplicate/i.test(error.message)) continue;
      return `No se pudo copiar un archivo: ${error.message}`;
    }
  }
  return null;
}

export async function listarPlantillasHtml(): Promise<ResultadoPlantilla<{ plantillas: ResumenPlantillaHtml[] }>> {
  try {
    const supabase = await crearClienteServidor();
    await exigirPermiso(supabase, "editar_invitaciones");

    const { data, error } = await supabase
      .from("plantillas_html")
      .select("id, nombre, descripcion, creado_en, campos, valores, tipos_evento, demo_publica")
      .order("creado_en", { ascending: false })
      .limit(100);
    if (error) return { ok: false, error: mensajeDeError(error.message) };

    const plantillas = (data ?? []).map((fila) => {
      const pl = sanearPlantillaHtml({ campos: fila.campos, valores: fila.valores });
      const colores = (pl?.campos ?? [])
        .filter((c) => c.tipo === "color")
        .slice(0, 5)
        .map((c) => pl?.valores[c.id] ?? c.defecto);
      return {
        id: fila.id as string,
        nombre: fila.nombre as string,
        descripcion: (fila.descripcion as string | null) ?? null,
        creado_en: fila.creado_en as string,
        colores,
        textos: pl?.campos.filter((c) => c.tipo === "texto").length ?? 0,
        imagenes: pl?.campos.filter((c) => c.tipo === "imagen").length ?? 0,
        tiposEvento: Array.isArray(fila.tipos_evento) ? (fila.tipos_evento as string[]) : [],
        demoPublica: fila.demo_publica === true,
      };
    });
    return { ok: true, plantillas };
  } catch (e) {
    return { ok: false, error: mensajeDeError(e) };
  }
}

/**
 * Guarda como plantilla lo que hay GUARDADO en la invitación (el editor
 * guarda justo antes de llamar): así lo que se almacena es lo mismo que ve
 * el cliente, no un estado a medias del navegador.
 */
export async function guardarComoPlantillaHtml(
  invitacionId: string,
  nombre: string,
  descripcion: string,
  /** Para qué tipos de evento sirve el diseño (decide dónde sale en el catálogo). */
  tiposEvento: string[] = []
): Promise<ResultadoPlantilla<{ id: string }>> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "editar_invitaciones");

    const nombreLimpio = String(nombre ?? "").trim().replace(/\s+/g, " ");
    if (nombreLimpio.length < 2 || nombreLimpio.length > 80) {
      return { ok: false, error: "El nombre de la plantilla debe tener entre 2 y 80 letras." };
    }
    const descripcionLimpia = String(descripcion ?? "").trim().slice(0, 300) || null;
    const tipos = [...new Set((Array.isArray(tiposEvento) ? tiposEvento : []).map(String))].filter((t) => t in TIPOS_EVENTO);

    const { data: invitacion } = await supabase
      .from("invitaciones")
      .select("pedido_id, plantilla, codigo_html, datos")
      .eq("id", invitacionId)
      .single();
    if (!invitacion) return { ok: false, error: "Invitación no encontrada." };
    if (!esInvitacionDeCodigo(invitacion.plantilla) || !invitacion.codigo_html?.trim()) {
      return { ok: false, error: "Solo se pueden guardar como plantilla las invitaciones de código propio." };
    }
    const pl = sanearPlantillaHtml(invitacion.datos?.plantillaHtml);
    if (!esPlantillaHtml(pl)) {
      return { ok: false, error: "Convierte primero el código en plantilla editable y guarda los cambios." };
    }

    const { data: fila, error } = await supabase
      .from("plantillas_html")
      .insert({
        nombre: nombreLimpio,
        descripcion: descripcionLimpia,
        codigo_html: invitacion.codigo_html,
        campos: pl.campos,
        valores: pl.valores,
        tipos_evento: tipos,
        creada_por: quien.id,
        creada_por_email: quien.email,
      })
      .select("id")
      .single();
    if (error || !fila) return { ok: false, error: mensajeDeError(error?.message ?? "No se pudo guardar.") };

    // Sus archivos pasan a una carpeta que no depende del pedido.
    const admin = crearClienteAdmin();
    const ids = idsDeMediosDePlantilla(invitacion.codigo_html, pl);
    const falla = await copiarArchivos(
      admin,
      ids.map((id) => ({ desde: rutaDeMedioCodigo(invitacion.pedido_id, id), hacia: `${CARPETA(fila.id)}/${id}` }))
    );
    if (falla) {
      // Una plantilla sin sus archivos sería una plantilla rota: no se deja a medias.
      await supabase.from("plantillas_html").delete().eq("id", fila.id);
      return { ok: false, error: falla };
    }

    await registrarAccion(supabase, quien, "plantilla_html:crear", "plantilla_html", fila.id, {
      nombre: nombreLimpio, invitacion: invitacionId, archivos: ids.length,
    });
    return { ok: true, id: fila.id };
  } catch (e) {
    registrarError("plantillas-html", e, { invitacion: invitacionId });
    return { ok: false, error: mensajeDeError(e) };
  }
}

/**
 * Prepara una plantilla para una invitación: copia sus archivos a la
 * carpeta del pedido y devuelve el código y los campos. NO escribe en la
 * invitación: el editor los muestra, el equipo los revisa y guarda.
 *
 * Los textos atados a datos (nombres, fecha, lugar) toman los del pedido
 * nuevo solos; los demás vienen del cliente original, y se avisa cuántos son.
 */
export async function usarPlantillaHtml(
  invitacionId: string,
  plantillaId: string
): Promise<ResultadoPlantilla<{
  nombre: string;
  codigoHtml: string;
  plantillaHtml: PlantillaHtml;
  archivos: Record<string, string>;
  textosPorRevisar: number;
}>> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "editar_invitaciones");
    if (!UUID.test(String(plantillaId))) return { ok: false, error: "Plantilla no válida." };

    const { data: invitacion } = await supabase
      .from("invitaciones")
      .select("pedido_id, bloqueada_en, datos")
      .eq("id", invitacionId)
      .single();
    if (!invitacion) return { ok: false, error: "Invitación no encontrada." };
    if (invitacion.bloqueada_en) {
      return {
        ok: false,
        error: "El cliente aprobó esta invitación y está bloqueada. Desbloquéala desde la tarjeta de revisión para cambiarla.",
      };
    }

    const { data: fila, error } = await supabase
      .from("plantillas_html")
      .select("id, nombre, codigo_html, campos, valores")
      .eq("id", plantillaId)
      .single();
    if (error || !fila) return { ok: false, error: mensajeDeError(error?.message ?? "Plantilla no encontrada.") };

    const pl = sanearPlantillaHtml({ campos: fila.campos, valores: fila.valores });
    if (!esPlantillaHtml(pl)) return { ok: false, error: "La plantilla guardada está dañada." };

    const admin = crearClienteAdmin();
    const ids = idsDeMediosDePlantilla(fila.codigo_html, pl);
    const yaEstan = await idsYaAlojados(admin, invitacion.pedido_id, ids);
    const falla = await copiarArchivos(
      admin,
      ids
        .filter((id) => !yaEstan.has(id))
        .map((id) => ({ desde: `${CARPETA(fila.id)}/${id}`, hacia: rutaDeMedioCodigo(invitacion.pedido_id, id) }))
    );
    if (falla) return { ok: false, error: falla };

    const archivos = await urlsDeMedios(
      admin,
      invitacion.pedido_id,
      aplicarCampos(fila.codigo_html, pl, invitacion.datos) + " " + ids.map((id) => `{{MEDIO_${id}}}`).join(" ")
    );

    await registrarAccion(supabase, quien, "plantilla_html:usar", "plantilla_html", fila.id, {
      invitacion: invitacionId, archivos: ids.length,
    });
    return {
      ok: true,
      nombre: fila.nombre,
      codigoHtml: fila.codigo_html,
      plantillaHtml: pl,
      archivos,
      textosPorRevisar: textosSinVincular(pl).length,
    };
  } catch (e) {
    registrarError("plantillas-html", e, { invitacion: invitacionId, plantilla: plantillaId });
    return { ok: false, error: mensajeDeError(e) };
  }
}

export async function borrarPlantillaHtml(plantillaId: string): Promise<ResultadoPlantilla<object>> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "editar_invitaciones");
    if (!UUID.test(String(plantillaId))) return { ok: false, error: "Plantilla no válida." };

    const { data: fila } = await supabase
      .from("plantillas_html")
      .select("nombre")
      .eq("id", plantillaId)
      .single();
    if (!fila) return { ok: false, error: "Plantilla no encontrada." };

    const { error } = await supabase.from("plantillas_html").delete().eq("id", plantillaId);
    if (error) return { ok: false, error: mensajeDeError(error.message) };

    // Sus archivos, también. Las invitaciones que la usaron tienen su propia
    // copia en la carpeta de su pedido: no se rompen.
    const admin = crearClienteAdmin();
    const { data: archivos } = await admin.storage.from(BUCKET).list(CARPETA(plantillaId), { limit: 1000 });
    if (archivos?.length) {
      await admin.storage.from(BUCKET).remove(archivos.map((a) => `${CARPETA(plantillaId)}/${a.name}`));
    }

    await registrarAccion(supabase, quien, "plantilla_html:borrar", "plantilla_html", plantillaId, {
      nombre: fila.nombre as string,
    });
    return { ok: true };
  } catch (e) {
    registrarError("plantillas-html", e, { plantilla: plantillaId });
    return { ok: false, error: mensajeDeError(e) };
  }
}

/**
 * Aprueba (o retira) una plantilla para el catálogo público /modelos.
 *
 * Es una decisión humana a propósito: la plantilla nace de la invitación de
 * un cliente real y puede traer sus textos. Quien la publica confirma que no
 * hay datos de nadie. Con el permiso de marcar demos, como las demás demos
 * públicas.
 */
export async function publicarPlantillaHtml(plantillaId: string, publica: boolean): Promise<ResultadoPlantilla<object>> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "marcar_demos");
    if (!UUID.test(String(plantillaId))) return { ok: false, error: "Plantilla no válida." };

    const { data: fila } = await supabase
      .from("plantillas_html")
      .select("nombre, tipos_evento")
      .eq("id", plantillaId)
      .single();
    if (!fila) return { ok: false, error: "Plantilla no encontrada." };
    if (publica && !(Array.isArray(fila.tipos_evento) && fila.tipos_evento.length > 0)) {
      return { ok: false, error: "Indica para qué tipos de evento sirve antes de publicarla en el catálogo." };
    }

    const { error } = await supabase
      .from("plantillas_html")
      .update({ demo_publica: publica === true, actualizado_en: new Date().toISOString() })
      .eq("id", plantillaId);
    if (error) return { ok: false, error: mensajeDeError(error.message) };

    await registrarAccion(supabase, quien, publica ? "plantilla_html:publicar" : "plantilla_html:retirar", "plantilla_html", plantillaId, {
      nombre: fila.nombre as string,
    });
    return { ok: true };
  } catch (e) {
    registrarError("plantillas-html", e, { plantilla: plantillaId });
    return { ok: false, error: mensajeDeError(e) };
  }
}
