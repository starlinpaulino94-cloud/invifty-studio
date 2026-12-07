import type { SupabaseClient } from "@supabase/supabase-js";
import { esEstadoDemo, type CanalDemo, type DemoFila } from "./demos-agencia";

/**
 * Lee las demos a agencias y las deja como `DemoFila` (con el nombre de la
 * agencia ya resuelto: la dada de alta, o el prospecto escrito a mano).
 */

const COLUMNAS =
  "id, agencia_id, prospecto, titulo, tipo_evento, plantilla_html_id, invitacion_id, enlace, estado, canal, contacto, " +
  "enviada_en, proximo_contacto, resultado, notas, estado_cambiado_en, creado_en, agencias(nombre)";

interface FilaCruda {
  id: string;
  agencia_id: string | null;
  prospecto: string | null;
  titulo: string;
  tipo_evento: string | null;
  plantilla_html_id: string | null;
  invitacion_id: string | null;
  enlace: string | null;
  estado: string;
  canal: string | null;
  contacto: string | null;
  enviada_en: string | null;
  proximo_contacto: string | null;
  resultado: string | null;
  notas: string | null;
  estado_cambiado_en: string;
  creado_en: string;
  agencias: { nombre: string } | { nombre: string }[] | null;
}

export function aDemoFila(f: FilaCruda): DemoFila {
  const ag = Array.isArray(f.agencias) ? f.agencias[0] : f.agencias;
  return {
    id: f.id,
    agencia_id: f.agencia_id,
    agencia: ag?.nombre ?? f.prospecto ?? "Sin nombre",
    titulo: f.titulo,
    tipo_evento: f.tipo_evento,
    plantilla_html_id: f.plantilla_html_id,
    invitacion_id: f.invitacion_id,
    enlace: f.enlace,
    estado: esEstadoDemo(f.estado) ? f.estado : "preparando",
    canal: (f.canal as CanalDemo | null) ?? null,
    contacto: f.contacto,
    enviada_en: f.enviada_en,
    proximo_contacto: f.proximo_contacto,
    resultado: f.resultado,
    notas: f.notas,
    estado_cambiado_en: f.estado_cambiado_en,
    creado_en: f.creado_en,
  };
}

/** Todas las demos (hasta 1000: es un cuaderno del equipo, no un archivo histórico). */
export async function cargarDemosDeAgencias(
  supabase: SupabaseClient,
  opciones: { agenciaId?: string } = {}
): Promise<{ demos: DemoFila[]; error: string | null }> {
  let consulta = supabase.from("demos_agencia").select(COLUMNAS).order("creado_en", { ascending: false }).limit(1000);
  if (opciones.agenciaId) consulta = consulta.eq("agencia_id", opciones.agenciaId);
  const { data, error } = await consulta;
  if (error) {
    const sinMigrar = error.code === "42P01" || /demos_agencia/.test(error.message);
    return {
      demos: [],
      error: sinMigrar
        ? "Falta correr la migración 20261219090000_demos-agencia.sql en Supabase (SQL Editor)."
        : `No se pudieron leer las demos: ${error.message.slice(0, 160)}`,
    };
  }
  return { demos: ((data ?? []) as unknown as FilaCruda[]).map(aDemoFila), error: null };
}
