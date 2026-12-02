"use client";

import { useEffect } from "react";
import { reportarError } from "@/lib/errores-cliente";

/**
 * La pantalla de «algo falló» de cualquier página. Antes un error al pintar
 * dejaba la pantalla de error genérica de Next, sin explicación y sin que
 * nadie se enterara. Ahora el visitante puede reintentar y el equipo lo ve
 * en /panel/errores.
 */
export default function ErrorDePagina({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportarError({
      mensaje: error.message ? `${error.name}: ${error.message}` : "Error al pintar la página",
      pila: [error.digest ? `digest=${error.digest}` : "", error.stack ?? ""].filter(Boolean).join("\n"),
    });
  }, [error]);

  return (
    <main className="min-h-dvh flex items-center justify-center bg-white px-5 text-center text-gray-900">
      <div className="max-w-sm">
        <h1 className="font-serif text-2xl mb-3">Algo no salió bien</h1>
        <p className="text-sm text-gray-500 leading-relaxed mb-6">
          Tuvimos un problema al mostrar esta página. Ya quedó anotado para que lo revisemos.
          Puedes intentarlo de nuevo.
        </p>
        <button
          onClick={() => reset()}
          className="rounded-full bg-gray-900 px-6 py-3 text-xs font-semibold uppercase tracking-[0.2em] text-white"
        >
          Intentar de nuevo
        </button>
      </div>
    </main>
  );
}
