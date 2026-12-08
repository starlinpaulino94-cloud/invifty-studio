"use server";

import { armarDemo } from "./plantillas-publicas";
import { crearClienteServidor } from "./supabase/servidor";
import { crearClienteAdmin } from "./supabase/admin";
import { exigirPermiso, registrarAccion } from "./auditoria";
import { registrarError } from "./registro";
import { BUCKET } from "./fotos";
import { errorDePesoCodigo, esInvitacionDeCodigo } from "./codigo";
import { TIPOS_EVENTO } from "./planes";
import { carpetaDePlantilla, errorDeMedio, esIdDeMedio, rutaDeMedioCodigo, rutaDeMedioDePlantilla } from "./codigo-medios";
import {
  idsYaAlojados, idsYaAlojadosDePlantilla, rescatarMediosDePlantilla, urlsDeMedios, urlsDeMediosDePlantilla,
} from "./codigo-medios-servidor";
import {
  aplicarCampos, esPlantillaHtml, idsDeMediosDePlantilla, sanearPlantillaHtml, textosSinVincular,
  type PlantillaHtml,
} from "./plantilla-html";
import {
  cambioDeContenido, estadoDePlantilla, limpiarFicha, type EstadoPlantilla,
} from "./plantillas-biblioteca";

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
  /** Borrador (sin convertir) o lista para usar. */
  estado: EstadoPlantilla;
  /** Cuántas veces se ha usado en una invitación. */
  usos: number;
  actualizadoEn: string;
  /** Cuántas partes del diseño están ligadas a una sección del plan. */
  secciones: number;
}

export type ResultadoPlantilla<T> = ({ ok: true } & T) | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CARPETA = carpetaDePlantilla;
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

export async function listarPlantillasHtml(
  opciones: { soloListas?: boolean } = {}
): Promise<ResultadoPlantilla<{ plantillas: ResumenPlantillaHtml[] }>> {
  try {
    const supabase = await crearClienteServidor();
    await exigirPermiso(supabase, "editar_invitaciones");

    const { data, error } = await supabase
      .from("plantillas_html")
      .select("id, nombre, descripcion, creado_en, actualizado_en, codigo_html, campos, valores, tipos_evento, demo_publica")
      .order("actualizado_en", { ascending: false })
      .limit(300);
    if (error) return { ok: false, error: mensajeDeError(error.message) };

    // Cuántas veces se usó cada una: la auditoría guarda cada «usar».
    const conteo = new Map<string, number>();
    const ids = (data ?? []).map((f) => f.id as string);
    if (ids.length) {
      const { data: usos } = await supabase
        .from("auditoria")
        .select("entidad_id")
        .eq("accion", "plantilla_html:usar")
        .in("entidad_id", ids)
        .limit(5000);
      for (const u of usos ?? []) {
        const id = (u as { entidad_id: string }).entidad_id;
        conteo.set(id, (conteo.get(id) ?? 0) + 1);
      }
    }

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
        estado: estadoDePlantilla(fila),
        usos: conteo.get(fila.id as string) ?? 0,
        actualizadoEn: (fila.actualizado_en as string | null) ?? (fila.creado_en as string),
        secciones: pl?.campos.filter((c) => c.tipo === "seccion" && c.seccion).length ?? 0,
      };
    });
    return { ok: true, plantillas: opciones.soloListas ? plantillas.filter((p) => p.estado === "lista") : plantillas };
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

/* ============================================================
   EL MÓDULO DE PLANTILLAS: CREAR, EDITAR, DUPLICAR
   ============================================================
   Hasta aquí una plantilla solo nacía de una invitación. Con el módulo de
   Plantillas se crea directo, sin pedido: el equipo pega el HTML que hizo
   fuera del sistema, lo convierte en plantilla editable y la deja lista para
   usar en cualquier invitación. Todo con el permiso de editar invitaciones,
   comprobado aquí.
*/

export interface FilaPlantillaHtml {
  id: string;
  nombre: string;
  descripcion: string | null;
  codigoHtml: string;
  /** Solo si el código ya está convertido en plantilla editable. */
  plantillaHtml: PlantillaHtml | null;
  tiposEvento: string[];
  demoPublica: boolean;
  estado: EstadoPlantilla;
  creadoEn: string;
  actualizadoEn: string;
  creadaPor: string | null;
}

/** Crea una plantilla vacía (borrador): nombre y para qué eventos sirve. El código se pega después. */
export async function crearPlantillaHtml(entrada: {
  nombre: string;
  descripcion?: string;
  tiposEvento?: string[];
}): Promise<ResultadoPlantilla<{ id: string }>> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "editar_invitaciones");

    const limpia = limpiarFicha(entrada);
    if (!limpia.ok) return { ok: false, error: limpia.error };
    const { nombre, descripcion, tiposEvento } = limpia.ficha;

    const { data, error } = await supabase
      .from("plantillas_html")
      .insert({
        nombre, descripcion, tipos_evento: tiposEvento,
        codigo_html: "", campos: [], valores: {},
        creada_por: quien.id, creada_por_email: quien.email,
      })
      .select("id")
      .single();
    if (error || !data) return { ok: false, error: mensajeDeError(error?.message ?? "No se pudo crear.") };

    await registrarAccion(supabase, quien, "plantilla_html:crear", "plantilla_html", data.id, { nombre, origen: "modulo" });
    return { ok: true, id: data.id };
  } catch (e) {
    registrarError("plantillas-html", e, { paso: "crear" });
    return { ok: false, error: mensajeDeError(e) };
  }
}

/** Una plantilla completa para el editor, con las direcciones de sus archivos para la vista previa. */
export async function cargarPlantillaHtml(
  plantillaId: string
): Promise<ResultadoPlantilla<{ plantilla: FilaPlantillaHtml; archivos: Record<string, string> }>> {
  try {
    const supabase = await crearClienteServidor();
    await exigirPermiso(supabase, "editar_invitaciones");
    if (!UUID.test(String(plantillaId))) return { ok: false, error: "Plantilla no válida." };

    const { data: fila, error } = await supabase.from("plantillas_html").select("*").eq("id", plantillaId).single();
    if (error || !fila) return { ok: false, error: mensajeDeError(error?.message ?? "Plantilla no encontrada.") };

    const pl = sanearPlantillaHtml({ campos: fila.campos, valores: fila.valores });
    const convertida = esPlantillaHtml(pl) ? pl : null;
    const codigo = (fila.codigo_html as string) ?? "";

    const ids = convertida ? idsDeMediosDePlantilla(codigo, convertida) : idsDeMediosDePlantilla(codigo, { campos: [], valores: {} });
    const admin = crearClienteAdmin();
    // Un código pegado desde una invitación trae marcadores sin archivo en esta carpeta: se traen del origen.
    await rescatarMediosDePlantilla(admin, plantillaId, ids).catch(() => null);
    const archivos = await urlsDeMediosDePlantilla(admin, plantillaId, ids);

    return {
      ok: true,
      archivos,
      plantilla: {
        id: fila.id,
        nombre: fila.nombre,
        descripcion: fila.descripcion ?? null,
        codigoHtml: codigo,
        plantillaHtml: convertida,
        tiposEvento: Array.isArray(fila.tipos_evento) ? fila.tipos_evento : [],
        demoPublica: fila.demo_publica === true,
        estado: estadoDePlantilla(fila),
        creadoEn: fila.creado_en,
        actualizadoEn: fila.actualizado_en ?? fila.creado_en,
        creadaPor: fila.creada_por_email ?? null,
      },
    };
  } catch (e) {
    registrarError("plantillas-html", e, { plantilla: plantillaId, paso: "cargar" });
    return { ok: false, error: mensajeDeError(e) };
  }
}

/**
 * Guarda la ficha y el contenido de una plantilla. El código llega ya
 * liviano: sus imágenes y videos se subieron aparte (los marcadores
 * `{{MEDIO_…}}` viajan en su lugar), igual que en una invitación.
 *
 * Si la plantilla estaba publicada en el catálogo público y cambia lo que se
 * VE, se retira del catálogo: alguien la aprobó confirmando que no traía datos
 * de nadie, y esa aprobación era de OTRA versión.
 */
export async function guardarPlantillaHtml(
  plantillaId: string,
  entrada: {
    nombre: string;
    descripcion?: string;
    tiposEvento?: string[];
    codigoHtml: string;
    plantillaHtml?: PlantillaHtml | null;
  }
): Promise<ResultadoPlantilla<{ estado: EstadoPlantilla; retiradaDelCatalogo: boolean }>> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "editar_invitaciones");
    if (!UUID.test(String(plantillaId))) return { ok: false, error: "Plantilla no válida." };

    const limpia = limpiarFicha(entrada);
    if (!limpia.ok) return { ok: false, error: limpia.error };
    const { nombre, descripcion, tiposEvento } = limpia.ficha;

    const codigo = typeof entrada.codigoHtml === "string" ? entrada.codigoHtml : "";
    const errorPeso = errorDePesoCodigo(codigo, { contandoMedios: true });
    if (errorPeso) return { ok: false, error: errorPeso };

    // Convertida: lleva campos. Sin convertir (o sin código): borrador, sin campos.
    const pl = codigo.trim() ? sanearPlantillaHtml(entrada.plantillaHtml) : undefined;
    const convertida = esPlantillaHtml(pl) ? pl : undefined;

    const { data: previa } = await supabase
      .from("plantillas_html")
      .select("codigo_html, campos, valores, demo_publica")
      .eq("id", plantillaId)
      .single();
    if (!previa) return { ok: false, error: "Plantilla no encontrada." };

    const cambio = cambioDeContenido(previa, { codigo, plantilla: convertida });
    const retirar = previa.demo_publica === true && cambio;

    const { error } = await supabase
      .from("plantillas_html")
      .update({
        nombre, descripcion, tipos_evento: tiposEvento,
        codigo_html: codigo,
        campos: convertida?.campos ?? [],
        valores: convertida?.valores ?? {},
        ...(retirar ? { demo_publica: false } : {}),
        actualizado_en: new Date().toISOString(),
      })
      .eq("id", plantillaId);
    if (error) return { ok: false, error: mensajeDeError(error.message) };

    // Marcadores que vienen de otra carpeta (código copiado de una invitación): se traen sus archivos.
    const rescate = await rescatarMediosDePlantilla(
      crearClienteAdmin(),
      plantillaId,
      idsDeMediosDePlantilla(codigo, convertida ?? { campos: [], valores: {} })
    ).catch(() => null);

    await registrarAccion(supabase, quien, "plantilla_html:guardar", "plantilla_html", plantillaId, {
      nombre, cambioDeContenido: cambio, retiradaDelCatalogo: retirar,
      ...(rescate?.copiados.length ? { archivosRescatados: rescate.copiados.length } : {}),
    });
    return {
      ok: true,
      estado: convertida ? "lista" : "borrador",
      retiradaDelCatalogo: retirar,
    };
  } catch (e) {
    registrarError("plantillas-html", e, { plantilla: plantillaId, paso: "guardar" });
    return { ok: false, error: mensajeDeError(e) };
  }
}

/** Una copia para partir de ella: mismo código y archivos, nombre nuevo, y nunca pública. */
export async function duplicarPlantillaHtml(plantillaId: string): Promise<ResultadoPlantilla<{ id: string; nombre: string }>> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "editar_invitaciones");
    if (!UUID.test(String(plantillaId))) return { ok: false, error: "Plantilla no válida." };

    const { data: fila } = await supabase.from("plantillas_html").select("*").eq("id", plantillaId).single();
    if (!fila) return { ok: false, error: "Plantilla no encontrada." };

    const sufijo = " (copia)";
    const nombre = `${String(fila.nombre).slice(0, 80 - sufijo.length)}${sufijo}`;
    const { data: nueva, error } = await supabase
      .from("plantillas_html")
      .insert({
        nombre,
        descripcion: fila.descripcion ?? null,
        codigo_html: fila.codigo_html,
        campos: fila.campos,
        valores: fila.valores,
        tipos_evento: fila.tipos_evento ?? [],
        creada_por: quien.id,
        creada_por_email: quien.email,
      })
      .select("id")
      .single();
    if (error || !nueva) return { ok: false, error: mensajeDeError(error?.message ?? "No se pudo duplicar.") };

    // Sus archivos, a la carpeta de la copia: si no se pueden copiar, no queda una copia rota.
    const admin = crearClienteAdmin();
    const { data: archivos } = await admin.storage.from(BUCKET).list(CARPETA(plantillaId), { limit: 1000 });
    const falla = await copiarArchivos(
      admin,
      (archivos ?? []).map((a) => ({ desde: `${CARPETA(plantillaId)}/${a.name}`, hacia: `${CARPETA(nueva.id)}/${a.name}` }))
    );
    if (falla) {
      await supabase.from("plantillas_html").delete().eq("id", nueva.id);
      return { ok: false, error: falla };
    }

    await registrarAccion(supabase, quien, "plantilla_html:duplicar", "plantilla_html", nueva.id, {
      origen: plantillaId, nombre,
    });
    return { ok: true, id: nueva.id, nombre };
  } catch (e) {
    registrarError("plantillas-html", e, { plantilla: plantillaId, paso: "duplicar" });
    return { ok: false, error: mensajeDeError(e) };
  }
}

/* ---------- Los archivos de una plantilla (subida directa) ---------- */

export interface PermisoSubidaPlantilla {
  id: string;
  ruta: string;
  token: string;
}

/**
 * El permiso de subida de los archivos de una plantilla: igual que con una
 * invitación (el navegador sube directo al almacenamiento, sin pasar por una
 * función, así que no hay tope de 4,5 MB), pero a la carpeta de la plantilla.
 * La ruta sale de aquí, nunca del navegador.
 */
export async function prepararSubidaMediosDePlantilla(
  plantillaId: string,
  pedidos: { id: string; mime: string; bytes: number }[]
): Promise<
  | { ok: true; bucket: string; permisos: PermisoSubidaPlantilla[]; yaAlojados: string[] }
  | { ok: false; error: string }
> {
  try {
    const supabase = await crearClienteServidor();
    await exigirPermiso(supabase, "editar_invitaciones");
    if (!UUID.test(String(plantillaId))) return { ok: false, error: "Plantilla no válida." };
    if (!Array.isArray(pedidos) || pedidos.length === 0) return { ok: true, bucket: BUCKET, permisos: [], yaAlojados: [] };
    if (pedidos.length > 60) return { ok: false, error: "Demasiados archivos en un solo código (máximo 60)." };

    const { data: existe } = await supabase.from("plantillas_html").select("id").eq("id", plantillaId).single();
    if (!existe) return { ok: false, error: "Plantilla no encontrada." };

    for (const p of pedidos) {
      if (!esIdDeMedio(String(p.id))) return { ok: false, error: "Identificador de archivo inválido." };
      const problema = errorDeMedio(String(p.mime), Number(p.bytes));
      if (problema) return { ok: false, error: problema };
    }

    const admin = crearClienteAdmin();
    const alojados = await idsYaAlojadosDePlantilla(admin, plantillaId, pedidos.map((p) => p.id));
    const permisos: PermisoSubidaPlantilla[] = [];
    for (const p of pedidos) {
      if (alojados.has(p.id)) continue;
      const ruta = rutaDeMedioDePlantilla(plantillaId, p.id);
      const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(ruta);
      if (error || !data) return { ok: false, error: `No se pudo preparar la subida: ${error?.message ?? "sin detalle"}` };
      permisos.push({ id: p.id, ruta, token: data.token });
    }
    return { ok: true, bucket: BUCKET, permisos, yaAlojados: [...alojados] };
  } catch (e) {
    registrarError("plantillas-html", e, { plantilla: plantillaId, paso: "subida" });
    return { ok: false, error: `No se pudo preparar la subida: ${(e as Error).message}`.slice(0, 300) };
  }
}

/** Direcciones de lectura de archivos de la plantilla, para la vista previa tras subirlos. */
export async function urlsDeMediosDeLaPlantilla(plantillaId: string, ids: string[]): Promise<Record<string, string>> {
  try {
    const supabase = await crearClienteServidor();
    await exigirPermiso(supabase, "editar_invitaciones");
    if (!UUID.test(String(plantillaId))) return {};
    const limpios = (Array.isArray(ids) ? ids : []).filter((i) => esIdDeMedio(String(i)));
    const admin = crearClienteAdmin();
    await rescatarMediosDePlantilla(admin, plantillaId, limpios).catch(() => null);
    return await urlsDeMediosDePlantilla(admin, plantillaId, limpios);
  } catch (e) {
    registrarError("plantillas-html", e, { plantilla: plantillaId, paso: "urls" });
    return {};
  }
}

/* ---------- Usarla desde el módulo ---------- */

export interface InvitacionParaUsar {
  id: string;
  slug: string;
  estado: string;
  /** ¿Ya es una invitación de código propio? */
  esCodigo: boolean;
  cliente: string;
  tipoEvento: string;
  plan: string;
}

/**
 * Las invitaciones a las que se puede aplicar una plantilla: las más
 * recientes que no están bloqueadas por la aprobación del cliente.
 */
export async function invitacionesParaUsar(): Promise<ResultadoPlantilla<{ invitaciones: InvitacionParaUsar[] }>> {
  try {
    const supabase = await crearClienteServidor();
    await exigirPermiso(supabase, "editar_invitaciones");

    const { data, error } = await supabase
      .from("invitaciones")
      .select("id, slug, estado, plantilla, pedidos(tipo_evento, plan, clientes(nombre))")
      .is("bloqueada_en", null)
      .order("creado_en", { ascending: false })
      .limit(80);
    if (error) return { ok: false, error: error.message.slice(0, 200) };

    type Cruda = {
      id: string; slug: string; estado: string; plantilla: string;
      pedidos: { tipo_evento: string; plan: string; clientes: { nombre: string } | { nombre: string }[] | null } | null;
    };
    const invitaciones = ((data ?? []) as unknown as Cruda[]).map((i) => {
      const c = i.pedidos?.clientes;
      return {
        id: i.id,
        slug: i.slug,
        estado: i.estado,
        esCodigo: esInvitacionDeCodigo(i.plantilla),
        cliente: (Array.isArray(c) ? c[0]?.nombre : c?.nombre) ?? "Cliente",
        tipoEvento: i.pedidos?.tipo_evento ?? "otro",
        plan: i.pedidos?.plan ?? "",
      };
    });
    return { ok: true, invitaciones };
  } catch (e) {
    registrarError("plantillas-html", e, { paso: "invitaciones" });
    return { ok: false, error: mensajeDeError(e) };
  }
}


/**
 * Lo que hace falta para dibujar la portada de una plantilla en la biblioteca (lib/miniatura-plantilla.ts):
 * su código, sus campos y las direcciones firmadas de sus archivos. Solo el equipo.
 */
export async function demoParaMiniatura(
  plantillaId: string
): Promise<ResultadoPlantilla<{ codigoHtml: string; plantillaHtml: PlantillaHtml; archivos: Record<string, string>; tiposEvento: string[] }>> {
  try {
    const supabase = await crearClienteServidor();
    await exigirPermiso(supabase, "editar_invitaciones");
    if (!UUID.test(String(plantillaId))) return { ok: false, error: "Plantilla no válida." };

    const { data, error } = await supabase
      .from("plantillas_html")
      .select("nombre, codigo_html, campos, valores, tipos_evento")
      .eq("id", plantillaId)
      .single();
    if (error || !data) return { ok: false, error: mensajeDeError(error?.message ?? "Plantilla no encontrada.") };

    const demo = await armarDemo(crearClienteAdmin(), plantillaId, data);
    if (!demo) return { ok: false, error: "Esta plantilla todavía no está convertida: no tiene portada que enseñar." };
    return { ok: true, codigoHtml: demo.codigoHtml, plantillaHtml: demo.plantillaHtml, archivos: demo.archivos, tiposEvento: demo.tiposEvento };
  } catch (e) {
    registrarError("plantillas-html", e, { plantilla: plantillaId, paso: "miniatura" });
    return { ok: false, error: mensajeDeError(e) };
  }
}
