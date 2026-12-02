"use client";

import { useEffect } from "react";
import { reportarError } from "@/lib/errores-cliente";

/**
 * Lo mismo que error.tsx, pero para cuando falla el propio diseño raíz: aquí
 * no hay nada más que lo que esta pantalla pinte (incluidos <html> y <body>).
 */
export default function ErrorGlobal({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportarError({
      mensaje: error.message ? `${error.name}: ${error.message}` : "Error en el diseño raíz",
      pila: [error.digest ? `digest=${error.digest}` : "", error.stack ?? ""].filter(Boolean).join("\n"),
    });
  }, [error]);

  return (
    <html lang="es">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#fff", color: "#111" }}>
        <main style={{ minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, textAlign: "center" }}>
          <div style={{ maxWidth: 360 }}>
            <h1 style={{ fontSize: 24, marginBottom: 12 }}>Algo no salió bien</h1>
            <p style={{ fontSize: 14, color: "#666", lineHeight: 1.6, marginBottom: 24 }}>
              Tuvimos un problema y ya quedó anotado para que lo revisemos. Puedes intentarlo de nuevo.
            </p>
            <button
              onClick={() => reset()}
              style={{ borderRadius: 999, background: "#111", color: "#fff", border: 0, padding: "12px 24px", fontSize: 12, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600, cursor: "pointer" }}
            >
              Intentar de nuevo
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
