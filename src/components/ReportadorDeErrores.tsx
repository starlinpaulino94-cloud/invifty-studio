"use client";

import { useEffect } from "react";
import { reportarError } from "@/lib/errores-cliente";

/**
 * Escucha los errores que nadie atrapó en el navegador (un fallo de script,
 * una promesa rechazada) y los manda al monitor. No pinta nada.
 *
 * Se ignoran los que no son nuestros: un script de otro dominio (anuncios,
 * extensiones) o una imagen que no cargó. Lo demás lo filtra el servidor.
 */
export default function ReportadorDeErrores() {
  useEffect(() => {
    const alError = (evento: ErrorEvent) => {
      // Una imagen o un script que no cargó dispara «error» sin ser un ErrorEvent.
      if (!(evento instanceof ErrorEvent)) return;
      // Un script de otro dominio no es nuestro.
      if (evento.filename && !evento.filename.startsWith(window.location.origin)) return;
      reportarError({
        mensaje: evento.message || evento.error?.message || "",
        pila: evento.error?.stack,
        archivo: evento.filename,
      });
    };
    const alRechazar = (evento: PromiseRejectionEvent) => {
      const razon = evento.reason;
      reportarError({
        mensaje: razon instanceof Error ? `${razon.name}: ${razon.message}` : typeof razon === "string" ? razon : "Promesa rechazada",
        pila: razon instanceof Error ? razon.stack : undefined,
      });
    };
    window.addEventListener("error", alError);
    window.addEventListener("unhandledrejection", alRechazar);
    return () => {
      window.removeEventListener("error", alError);
      window.removeEventListener("unhandledrejection", alRechazar);
    };
  }, []);

  return null;
}
