import { analizar, esPlantillaHtml, sanearPlantillaHtml, type Campo } from "./plantilla-html";
import { errorDePesoCodigo } from "./codigo";

/**
 * LAS MUESTRAS DE LA WEB, COMO PLANTILLAS DE STUDIO — la lógica pura
 * ===================================================================
 * Las 12 muestras de invifty.com (src/config/plantillas-web/) son HTML
 * autocontenido. Para que vivan en «Mis plantillas HTML» hay que convertirlas
 * en plantillas editables, igual que hace el botón «Terminar» del editor:
 * se detecta lo personalizable (colores, textos, imágenes, enlaces,
 * tipografías, secciones) y se deja un marcador en su sitio.
 *
 * Sin red ni base de datos: se prueba aparte (pruebas/importar-muestras.prueba.ts).
 */
export type MuestraPreparada =
  | { ok: true; html: string; campos: Campo[] }
  | { ok: false; error: string };

export function prepararMuestra(htmlOriginal: string): MuestraPreparada {
  if (!htmlOriginal.trim()) return { ok: false, error: "La muestra está vacía." };
  const peso = errorDePesoCodigo(htmlOriginal, { contandoMedios: true });
  if (peso) return { ok: false, error: peso };

  const analisis = analizar(htmlOriginal);
  const plantilla = sanearPlantillaHtml({ campos: analisis.campos, valores: {} });
  if (!esPlantillaHtml(plantilla)) return { ok: false, error: "No se detectó nada personalizable en el diseño." };
  return { ok: true, html: analisis.html, campos: plantilla.campos };
}
