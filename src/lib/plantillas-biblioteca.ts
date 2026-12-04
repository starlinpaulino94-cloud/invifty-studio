import { TIPOS_EVENTO } from "./planes";
import { sanearPlantillaHtml, esPlantillaHtml, type PlantillaHtml } from "./plantilla-html";

/**
 * LA BIBLIOTECA DE PLANTILLAS HTML — la lógica pura
 * ==================================================
 * Hasta ahora una plantilla HTML solo nacía de una invitación: había que
 * crear un pedido (a veces falso), pegar el código ahí, convertirlo y
 * «guardar como plantilla». Con el módulo de Plantillas se crea directo, sin
 * pedido. Esto es lo que decide en qué estado está una plantilla, qué se
 * acepta de su ficha, cuándo un cambio vuelve a pedir aprobación y cómo se
 * filtra la lista. Puro: sin red ni base de datos, para probarlo.
 */

/**
 * - **borrador**: tiene nombre pero aún no está convertida en plantilla
 *   editable (le falta el código, o falta analizarlo). No se puede usar.
 * - **lista**: convertida y guardada; se puede usar en cualquier invitación.
 */
export type EstadoPlantilla = "borrador" | "lista";

export function estadoDePlantilla(fila: { codigo_html?: unknown; campos?: unknown; valores?: unknown }): EstadoPlantilla {
  const codigo = typeof fila.codigo_html === "string" ? fila.codigo_html.trim() : "";
  if (!codigo) return "borrador";
  const pl = sanearPlantillaHtml({ campos: fila.campos, valores: fila.valores });
  return esPlantillaHtml(pl) ? "lista" : "borrador";
}

/* ---------- La ficha ---------- */

export interface FichaPlantilla {
  nombre: string;
  descripcion: string | null;
  tiposEvento: string[];
}

/**
 * Valida y limpia la ficha que escribe el equipo. Los mismos límites que la
 * base de datos (nombre de 2 a 80 letras, descripción de hasta 300), para
 * decirlo claro aquí en vez de dejar que la base lo rechace sin explicar.
 */
export function limpiarFicha(entrada: {
  nombre?: unknown;
  descripcion?: unknown;
  tiposEvento?: unknown;
}): { ok: true; ficha: FichaPlantilla } | { ok: false; error: string } {
  const nombre = String(entrada.nombre ?? "").trim().replace(/\s+/g, " ");
  if (nombre.length < 2 || nombre.length > 80) {
    return { ok: false, error: "El nombre de la plantilla debe tener entre 2 y 80 letras." };
  }
  const descripcion = String(entrada.descripcion ?? "").trim();
  if (descripcion.length > 300) {
    return { ok: false, error: "La descripción no puede pasar de 300 letras." };
  }
  const tiposEvento = [...new Set((Array.isArray(entrada.tiposEvento) ? entrada.tiposEvento : []).map(String))].filter(
    (t) => t in TIPOS_EVENTO
  );
  return { ok: true, ficha: { nombre, descripcion: descripcion || null, tiposEvento } };
}

/* ---------- Cuándo un cambio vuelve a pedir aprobación ---------- */

/**
 * Una plantilla publicada en el catálogo público (/modelos) la aprobó una
 * persona confirmando que no trae datos de nadie. Si después se cambia lo que
 * se VE (el código, los campos o sus valores), esa aprobación ya no vale: se
 * retira del catálogo hasta que alguien la vuelva a aprobar. Cambiar solo el
 * nombre, la descripción o los tipos de evento no cambia lo que se ve.
 */
export function cambioDeContenido(
  antes: { codigo_html?: unknown; campos?: unknown; valores?: unknown },
  despues: { codigo: string; plantilla: PlantillaHtml | undefined }
): boolean {
  if (String(antes.codigo_html ?? "") !== despues.codigo) return true;
  const previa = sanearPlantillaHtml({ campos: antes.campos, valores: antes.valores });
  const igual = JSON.stringify({ c: previa?.campos ?? [], v: previa?.valores ?? {} }) ===
    JSON.stringify({ c: despues.plantilla?.campos ?? [], v: despues.plantilla?.valores ?? {} });
  return !igual;
}

/* ---------- La lista ---------- */

export interface FiltroPlantillas {
  tipo?: string;
  estado?: "todas" | "borrador" | "lista" | "publica";
  texto?: string;
}

interface ParaFiltrar {
  nombre: string;
  descripcion: string | null;
  tiposEvento: string[];
  estado: EstadoPlantilla;
  demoPublica: boolean;
}

function sinAcentos(t: string): string {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/**
 * Filtra la lista del módulo. Por tipo de evento (una plantilla sin tipos
 * sirve para todos y se muestra siempre), por estado y por texto (nombre o
 * descripción, sin importar mayúsculas ni acentos).
 */
export function filtrarPlantillas<T extends ParaFiltrar>(lista: T[], filtro: FiltroPlantillas): T[] {
  const texto = sinAcentos((filtro.texto ?? "").trim());
  return lista.filter((p) => {
    if (filtro.tipo && filtro.tipo !== "todos" && p.tiposEvento.length > 0 && !p.tiposEvento.includes(filtro.tipo)) return false;
    if (filtro.estado === "borrador" && p.estado !== "borrador") return false;
    if (filtro.estado === "lista" && p.estado !== "lista") return false;
    if (filtro.estado === "publica" && !p.demoPublica) return false;
    if (texto && !sinAcentos(`${p.nombre} ${p.descripcion ?? ""}`).includes(texto)) return false;
    return true;
  });
}

/** El texto corto que enseña la tarjeta: «Boda · XV años», o «Todos los eventos». */
export function textoDeTipos(tipos: string[]): string {
  const nombres = tipos.filter((t) => t in TIPOS_EVENTO).map((t) => TIPOS_EVENTO[t as keyof typeof TIPOS_EVENTO]);
  return nombres.length ? nombres.join(" · ") : "Todos los eventos";
}
