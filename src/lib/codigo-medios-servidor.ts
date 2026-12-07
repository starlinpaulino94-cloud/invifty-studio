import { crearClienteAdmin } from "./supabase/admin";
import { BUCKET, HORAS_FIRMA } from "./fotos";
import { carpetaDePlantilla, esIdDeMedio, idsDeMedios, rutaDeMedioCodigo, rutaDeMedioDePlantilla } from "./codigo-medios";

type ClienteAdmin = ReturnType<typeof crearClienteAdmin>;

/**
 * Direcciones firmadas de los archivos que el HTML referencia con marcador
 * `{{MEDIO_…}}` (ver lib/codigo-medios.ts). Frescas en cada render, igual que
 * las fotos del cliente. Un archivo que ya no existe simplemente no aparece
 * en el resultado, y su marcador se queda en blanco.
 */
export async function urlsDeMedios(
  admin: ClienteAdmin,
  pedidoId: string,
  html: string | null | undefined
): Promise<Record<string, string>> {
  const ids = html ? idsDeMedios(html) : [];
  if (!ids.length) return {};

  const { data } = await admin.storage
    .from(BUCKET)
    .createSignedUrls(ids.map((id) => rutaDeMedioCodigo(pedidoId, id)), HORAS_FIRMA * 3600);

  const urls: Record<string, string> = {};
  ids.forEach((id, i) => {
    const url = data?.[i]?.signedUrl;
    if (url) urls[id] = url;
  });
  return urls;
}

/** Cuáles de estos ids ya están alojados para el pedido. */
export async function idsYaAlojados(
  admin: ClienteAdmin,
  pedidoId: string,
  ids: string[]
): Promise<Set<string>> {
  const { data } = await admin.storage
    .from(BUCKET)
    .list(`${pedidoId}/codigo`, { limit: 1000 });
  const existentes = new Set((data ?? []).map((a) => a.name));
  return new Set(ids.filter((id) => existentes.has(id)));
}

/**
 * Lo mismo que `urlsDeMedios`, pero para los archivos de una plantilla de la
 * biblioteca (carpeta `plantillas/<id>/`) en vez de los de un pedido.
 */
export async function urlsDeMediosDePlantilla(
  admin: ClienteAdmin,
  plantillaId: string,
  ids: string[]
): Promise<Record<string, string>> {
  if (!ids.length) return {};
  const { data } = await admin.storage
    .from(BUCKET)
    .createSignedUrls(ids.map((id) => rutaDeMedioDePlantilla(plantillaId, id)), HORAS_FIRMA * 3600);
  const urls: Record<string, string> = {};
  ids.forEach((id, i) => {
    const url = data?.[i]?.signedUrl;
    if (url) urls[id] = url;
  });
  return urls;
}

/**
 * RESCATE DE ARCHIVOS AL PEGAR CÓDIGO CON MARCADORES
 * ---------------------------------------------------
 * Si se copia el código de una invitación (que ya trae `{{MEDIO_…}}`, no las
 * imágenes) y se pega en una plantilla nueva, los marcadores apuntan a
 * archivos que viven en la carpeta del PEDIDO de origen, no en la de la
 * plantilla: no hay nada que subir y las fotos salen en blanco.
 *
 * Como el id sale del contenido del archivo, el mismo id es el mismo archivo
 * en cualquier carpeta. Aquí se busca, para cada id que falta en la carpeta
 * de la plantilla, una invitación u otra plantilla que lo use, y se copia de
 * ahí. Solo se mueven archivos que el propio sistema ya aloja, y quien llama
 * ya comprobó el permiso de editar invitaciones.
 */
export async function rescatarMediosDePlantilla(
  admin: ClienteAdmin,
  plantillaId: string,
  ids: string[]
): Promise<{ copiados: string[]; sinOrigen: string[] }> {
  const validos = [...new Set(ids)].filter(esIdDeMedio);
  if (!validos.length) return { copiados: [], sinOrigen: [] };

  const alojados = await idsYaAlojadosDePlantilla(admin, plantillaId, validos);
  const faltan = validos.filter((id) => !alojados.has(id));
  const copiados: string[] = [];
  const sinOrigen: string[] = [];

  for (const id of faltan) {
    const hacia = rutaDeMedioDePlantilla(plantillaId, id);
    const origenes: string[] = [];

    // Pedidos cuyo código usa este archivo (el id es hexadecimal: sin comodines).
    const { data: invitaciones } = await admin
      .from("invitaciones")
      .select("pedido_id")
      .like("codigo_html", `%MEDIO_${id}%`)
      .limit(5);
    for (const f of invitaciones ?? []) origenes.push(rutaDeMedioCodigo(String(f.pedido_id), id));

    // Otras plantillas que lo usan.
    const { data: plantillas } = await admin
      .from("plantillas_html")
      .select("id")
      .like("codigo_html", `%MEDIO_${id}%`)
      .neq("id", plantillaId)
      .limit(5);
    for (const f of plantillas ?? []) origenes.push(rutaDeMedioDePlantilla(String(f.id), id));

    let listo = false;
    for (const desde of origenes) {
      const { error } = await admin.storage.from(BUCKET).copy(desde, hacia);
      if (!error || /already exists|duplicate/i.test(error.message)) {
        listo = true;
        break;
      }
    }
    (listo ? copiados : sinOrigen).push(id);
  }
  return { copiados, sinOrigen };
}

/** Cuáles de estos ids ya están alojados en la carpeta de la plantilla. */
export async function idsYaAlojadosDePlantilla(
  admin: ClienteAdmin,
  plantillaId: string,
  ids: string[]
): Promise<Set<string>> {
  const { data } = await admin.storage.from(BUCKET).list(carpetaDePlantilla(plantillaId), { limit: 1000 });
  const existentes = new Set((data ?? []).map((a) => a.name));
  return new Set(ids.filter((id) => existentes.has(id)));
}
