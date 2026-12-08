import { aplicarMarcadores } from "./codigo";
import { aplicarCampos, type PlantillaHtml } from "./plantilla-html";
import { datosDeModelo, esTipoDeEvento, fotosDeModelo } from "@/config/modelos";
import { PLAN_DE_MUESTRA_COMPLETA } from "./plantillas-publicas-puro";
import { contratoDePedido } from "./capacidades";
import { seccionesDelPedido } from "./secciones";
import { fechaLarga } from "./fechas";
import type { TipoEvento } from "./tipos";

/**
 * LA PORTADA DE UNA PLANTILLA HTML, PARA RECONOCERLA DE UN VISTAZO
 * ================================================================
 * En la biblioteca cada plantilla enseña cómo se ve: el propio diseño, dibujado en pequeño con los datos
 * de ejemplo de su tipo de evento (igual que la muestra en vivo del catálogo, pero sin abrirla). Esto arma
 * el HTML de esa miniatura; el componente lo mete en un iframe aislado y lo encoge.
 *
 * Pura (sin base ni red): lo que necesita viene en `demo`.
 */

export interface DemoParaMiniatura {
  codigoHtml: string;
  plantillaHtml: PlantillaHtml;
  /** id de archivo → dirección firmada de los archivos del diseño. */
  archivos: Record<string, string>;
  tiposEvento: string[];
}

/** El tipo de evento con el que se dibuja el ejemplo: el primero para el que sirve la plantilla, o boda. */
export function eventoDeMuestra(tiposEvento: string[]): TipoEvento {
  return (tiposEvento.find(esTipoDeEvento) as TipoEvento | undefined) ?? "boda";
}

export function htmlDeMiniatura(demo: DemoParaMiniatura): string {
  const evento = eventoDeMuestra(demo.tiposEvento);
  // El plan más completo: se ven TODAS las secciones que tiene la plantilla.
  const plan = PLAN_DE_MUESTRA_COMPLETA;
  const datos = { ...datosDeModelo(evento, "editorial", plan), plantillaHtml: demo.plantillaHtml };
  const disponibles = seccionesDelPedido(contratoDePedido({ plan })).map((s) => s.id);

  const conCampos = aplicarCampos(demo.codigoHtml, datos.plantillaHtml, datos, {
    seccionDisponible: (id) => (disponibles as string[]).includes(id),
  });
  return aplicarMarcadores(conCampos, {
    fotos: fotosDeModelo(evento),
    archivos: demo.archivos,
    titulo: datos.titulo,
    fecha: datos.fechaEvento ? fechaLarga(datos.fechaEvento) : "",
  });
}
