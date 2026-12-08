"use server";

import { crearClienteServidor } from "./supabase/servidor";
import { exigirPermiso, registrarAccion } from "./auditoria";
import { registrarError } from "./registro";
import { limpiarFicha } from "./plantillas-biblioteca";
import { prepararMuestra } from "./importar-muestras";
import { MUESTRAS_DE_LA_WEB } from "@/config/plantillas-web/index";

/**
 * IMPORTAR LAS MUESTRAS DE LA WEB A «MIS PLANTILLAS HTML»
 * =======================================================
 * Crea en la biblioteca una plantilla editable por cada muestra de invifty.com
 * que todavía no esté. Es seguro repetirlo: una que ya existe (mismo nombre) se
 * salta, así que no duplica ni pisa lo que el equipo haya editado.
 *
 * Nada se publica: entran como «lista» y SIN `demo_publica`. El equipo las
 * revisa y decide cuáles salen al catálogo público.
 */
export interface ResultadoImportacion {
  ok: boolean;
  creadas: string[];
  yaEstaban: string[];
  fallidas: { nombre: string; error: string }[];
  error?: string;
}

export async function importarMuestrasDeLaWeb(): Promise<ResultadoImportacion> {
  const vacio: ResultadoImportacion = { ok: false, creadas: [], yaEstaban: [], fallidas: [] };
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "editar_invitaciones");

    const { data: existentes, error: errLectura } = await supabase.from("plantillas_html").select("nombre").limit(1000);
    if (errLectura) return { ...vacio, error: errLectura.message.slice(0, 300) };
    const nombres = new Set((existentes ?? []).map((f) => String(f.nombre).trim().toLowerCase()));

    const resultado: ResultadoImportacion = { ok: true, creadas: [], yaEstaban: [], fallidas: [] };
    for (const m of MUESTRAS_DE_LA_WEB) {
      if (nombres.has(m.nombre.trim().toLowerCase())) { resultado.yaEstaban.push(m.nombre); continue; }

      const ficha = limpiarFicha({ nombre: m.nombre, descripcion: m.descripcion, tiposEvento: m.tiposEvento });
      if (!ficha.ok) { resultado.fallidas.push({ nombre: m.nombre, error: ficha.error }); continue; }

      const prep = prepararMuestra(await m.cargar());
      if (!prep.ok) { resultado.fallidas.push({ nombre: m.nombre, error: prep.error }); continue; }

      const { data, error } = await supabase
        .from("plantillas_html")
        .insert({
          nombre: ficha.ficha.nombre,
          descripcion: ficha.ficha.descripcion,
          tipos_evento: ficha.ficha.tiposEvento,
          codigo_html: prep.html,
          campos: prep.campos,
          valores: {},
          demo_publica: false,
          creada_por: quien.id,
          creada_por_email: quien.email,
        })
        .select("id")
        .single();
      if (error || !data) { resultado.fallidas.push({ nombre: m.nombre, error: (error?.message ?? "No se pudo crear.").slice(0, 200) }); continue; }

      await registrarAccion(supabase, quien, "plantilla_html:crear", "plantilla_html", data.id, {
        nombre: m.nombre, origen: "muestra_de_la_web", campos: prep.campos.length,
      });
      resultado.creadas.push(m.nombre);
    }
    return resultado;
  } catch (e) {
    registrarError("plantillas-html", e, { paso: "importar-muestras-web" });
    return { ...vacio, error: e instanceof Error ? e.message.slice(0, 300) : "Error desconocido." };
  }
}
