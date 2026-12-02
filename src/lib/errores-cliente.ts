/**
 * REPORTAR UN ERROR DESDE EL NAVEGADOR
 * =====================================
 * Lo usan el escucha global (components/ReportadorDeErrores.tsx) y las
 * pantallas de error. Manda el error a /api/errores sin que el visitante lo
 * note, y nunca lanza: reportar un error no puede causar otro.
 *
 * Para no inundar: como máximo 5 por carga de página, y el mismo mensaje una
 * sola vez. Lo demás (ruido, límites, limpieza) lo resuelve el servidor.
 */

const MAXIMO_POR_PAGINA = 5;
const enviados = new Set<string>();

export interface ErrorDelNavegador {
  mensaje: string;
  pila?: string;
  /** Archivo donde se originó, si el navegador lo dice. */
  archivo?: string;
}

export function reportarError(e: ErrorDelNavegador): void {
  try {
    if (typeof window === "undefined") return;
    const mensaje = String(e.mensaje ?? "").slice(0, 500);
    if (!mensaje || enviados.size >= MAXIMO_POR_PAGINA || enviados.has(mensaje.slice(0, 120))) return;
    enviados.add(mensaje.slice(0, 120));

    const cuerpo = JSON.stringify({
      mensaje,
      pila: e.pila ? String(e.pila).slice(0, 2000) : undefined,
      archivo: e.archivo ? String(e.archivo).slice(0, 200) : undefined,
      // Solo la ruta: el servidor la reduce a su forma genérica (sin tokens ni nombres).
      ruta: window.location.pathname,
    });

    // `text/plain` evita la petición previa de CORS; sendBeacon sobrevive a un cierre de página.
    if (navigator.sendBeacon?.("/api/errores", new Blob([cuerpo], { type: "text/plain" }))) return;
    void fetch("/api/errores", { method: "POST", body: cuerpo, keepalive: true }).catch(() => {});
  } catch {
    /* reportar nunca rompe nada */
  }
}
