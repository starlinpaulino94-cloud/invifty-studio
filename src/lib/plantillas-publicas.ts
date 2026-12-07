import { crearClienteAdmin } from "./supabase/admin";
import { BUCKET, HORAS_FIRMA } from "./fotos";
import { idsDeMediosDePlantilla, sanearPlantillaHtml, type PlantillaHtml } from "./plantilla-html";
import { ORDEN_PLANES } from "./planes";
import type { Plan, TipoEvento } from "./tipos";

/**
 * LAS PLANTILLAS HTML QUE SE ENSEÑAN AL CLIENTE
 * ==============================================
 * Solo las que el equipo aprobó (`demo_publica`). Se leen con la clave del
 * servidor porque la tabla es interna: este módulo es la única puerta por la
 * que sale algo de ella hacia una página pública, y solo sale lo mínimo.
 *
 * Si la tabla, la columna o la clave no están, devuelve vacío: el catálogo
 * público sigue funcionando con los diseños propios.
 */

export interface PlantillaPublica {
  id: string;
  nombre: string;
  descripcion: string | null;
  /** Hasta 5 colores, para reconocerla de un vistazo. */
  colores: string[];
  tiposEvento: string[];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function plantillasPublicas(tipo: TipoEvento): Promise<PlantillaPublica[]> {
  try {
    const admin = crearClienteAdmin();
    const { data, error } = await admin
      .from("plantillas_html")
      .select("id, nombre, descripcion, campos, valores, tipos_evento")
      .eq("demo_publica", true)
      .contains("tipos_evento", [tipo])
      .order("creado_en", { ascending: false })
      .limit(50);
    if (error || !data) return [];
    return data.map((f) => {
      const pl = sanearPlantillaHtml({ campos: f.campos, valores: f.valores });
      return {
        id: f.id as string,
        nombre: f.nombre as string,
        descripcion: (f.descripcion as string | null) ?? null,
        colores: (pl?.campos ?? []).filter((c) => c.tipo === "color").slice(0, 5).map((c) => pl?.valores[c.id] ?? c.defecto),
        tiposEvento: (f.tipos_evento as string[]) ?? [],
      };
    });
  } catch {
    return [];
  }
}

/**
 * QUÉ PLAN USA LA MUESTRA EN VIVO DE UNA PLANTILLA
 * ================================================
 * Una plantilla HTML oculta las secciones que el plan no incluye (el itinerario
 * y la mesa de regalos empiezan en Premium). Si la muestra se dibujara con el plan
 * más bajo, el visitante vería MENOS de lo que la tarjeta anuncia. Por eso, sin
 * `?plan=`, la muestra se dibuja con el plan más completo: enseña TODAS las
 * secciones que tiene la plantilla. Con `?plan=` se sigue respetando.
 */
export const PLAN_DE_MUESTRA_COMPLETA: Plan = ORDEN_PLANES[ORDEN_PLANES.length - 1];

export function planDeMuestraHtml(plan: string | undefined): Plan {
  return (ORDEN_PLANES as string[]).includes(plan ?? "") ? (plan as Plan) : PLAN_DE_MUESTRA_COMPLETA;
}

export interface DemoDePlantilla {
  nombre: string;
  codigoHtml: string;
  plantillaHtml: PlantillaHtml;
  /** id → dirección firmada de los archivos del diseño. */
  archivos: Record<string, string>;
  tiposEvento: string[];
}

/** Una plantilla aprobada, lista para dibujarse. Null si no existe o no está aprobada. */
export async function plantillaPublica(id: string): Promise<DemoDePlantilla | null> {
  if (!UUID.test(id)) return null;
  try {
    const admin = crearClienteAdmin();
    const { data } = await admin
      .from("plantillas_html")
      .select("nombre, codigo_html, campos, valores, tipos_evento")
      .eq("id", id)
      .eq("demo_publica", true)
      .single();
    if (!data) return null;
    const pl = sanearPlantillaHtml({ campos: data.campos, valores: data.valores });
    if (!pl) return null;

    const ids = idsDeMediosDePlantilla(data.codigo_html as string, pl);
    const archivos: Record<string, string> = {};
    if (ids.length) {
      const { data: firmadas } = await admin.storage
        .from(BUCKET)
        .createSignedUrls(ids.map((m) => `plantillas/${id}/${m}`), HORAS_FIRMA * 3600);
      ids.forEach((m, i) => {
        const url = firmadas?.[i]?.signedUrl;
        if (url) archivos[m] = url;
      });
    }
    return {
      nombre: data.nombre as string,
      codigoHtml: data.codigo_html as string,
      plantillaHtml: pl,
      archivos,
      tiposEvento: (data.tipos_evento as string[]) ?? [],
    };
  } catch {
    return null;
  }
}
