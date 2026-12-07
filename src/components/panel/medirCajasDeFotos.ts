import { ratioValido } from "@/lib/encuadre";

const CANAL_MEDIDA = "invifty-medida";

/** Tamaño de celular: es como se ve una invitación casi siempre. */
const ANCHO_DE_PRUEBA = 390;

/**
 * Mide la forma (ancho / alto) del marco de cada `<img data-img="N">` del
 * diseño, tal como lo dibuja el navegador. Es lo que decide qué se recorta.
 *
 * Se hace en un iframe invisible con `sandbox="allow-scripts"` (SIN
 * `allow-same-origin`): el mismo aislamiento de la vista previa, así que el
 * código pegado no puede tocar la página del panel. El iframe solo manda un
 * mensaje con los números, y se acepta únicamente si viene de ese iframe.
 *
 * Si algo falla o tarda, devuelve `{}` y quien llama ofrece formas a elegir.
 */
export function medirCajasDeFotos(html: string, esperaMs = 6000): Promise<Record<string, number>> {
  return new Promise((resolve) => {
    if (typeof document === "undefined" || !html.trim()) return resolve({});

    const id = `m${Math.random().toString(36).slice(2)}`;
    const marco = document.createElement("iframe");
    marco.setAttribute("sandbox", "allow-scripts");
    marco.setAttribute("aria-hidden", "true");
    marco.tabIndex = -1;
    marco.style.cssText =
      `position:fixed;left:-10000px;top:0;width:${ANCHO_DE_PRUEBA}px;height:900px;border:0;visibility:hidden;pointer-events:none`;

    // Sin `</script>` literal dentro del texto: el HTML lo cerraría antes de tiempo.
    const script =
      "<script>(function(){var ID=" + JSON.stringify(id) + ";" +
      "function medir(){var r={};" +
      'document.querySelectorAll("img[data-img]").forEach(function(i){' +
      "var w=i.offsetWidth,h=i.offsetHeight,k=i.getAttribute(\"data-img\");" +
      "if(w>=20&&h>=20&&!(k in r))r[k]=w/h;});" +
      "parent.postMessage({canal:" + JSON.stringify(CANAL_MEDIDA) + ",id:ID,cajas:r},\"*\");}" +
      'if(document.readyState==="complete")setTimeout(medir,300);' +
      'else window.addEventListener("load",function(){setTimeout(medir,300);});' +
      "})();<" + "/script>";

    let terminado = false;
    const terminar = (cajas: Record<string, number>) => {
      if (terminado) return;
      terminado = true;
      window.removeEventListener("message", alRecibir);
      clearTimeout(reloj);
      marco.remove();
      resolve(cajas);
    };

    const alRecibir = (e: MessageEvent) => {
      if (e.source !== marco.contentWindow) return;
      const d = e.data as { canal?: unknown; id?: unknown; cajas?: unknown } | null;
      if (!d || d.canal !== CANAL_MEDIDA || d.id !== id || typeof d.cajas !== "object" || !d.cajas) return;
      const limpias: Record<string, number> = {};
      for (const [clave, ratio] of Object.entries(d.cajas as Record<string, unknown>)) {
        if (ratioValido(ratio)) limpias[clave] = ratio;
      }
      terminar(limpias);
    };

    const reloj = setTimeout(() => terminar({}), esperaMs);
    window.addEventListener("message", alRecibir);
    marco.srcdoc = html + script;
    document.body.appendChild(marco);
  });
}
