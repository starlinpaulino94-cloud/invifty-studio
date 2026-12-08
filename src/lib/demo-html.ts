import type { DemoAgencia } from "@/config/demos-agencias";
import { htmlDemoLujo, limpiarPara } from "@/lib/demo-lujo/index";
import { htmlDemoNavidad } from "@/lib/demo-navidad/index";

/**
 * El HTML de una demo que es una invitación a medida ("lujo" o "navidad"), o
 * null si la demo usa una plantilla del catálogo. Lo usan la página /demo/<slug>
 * y el script que exporta el HTML para pegarlo en el panel.
 */
export function htmlDeDemo(demo: DemoAgencia, para?: unknown): string | null {
  if (demo.diseno === "lujo" && demo.creditos && demo.logoDataUri) {
    return htmlDemoLujo({ creditos: demo.creditos, logoDataUri: demo.logoDataUri, para: limpiarPara(para) });
  }
  if (demo.diseno === "navidad") return htmlDemoNavidad();
  return null;
}
