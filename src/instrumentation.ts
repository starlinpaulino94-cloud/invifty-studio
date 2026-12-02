import type { Instrumentation } from "next";

/**
 * LOS ERRORES QUE NADIE CAPTURÓ, EN EL SERVIDOR
 * ==============================================
 * Una página que revienta al pintarse, una ruta o una acción del servidor que
 * lanza sin que nadie la atrape: Next llama aquí. Entran al monitor
 * (/panel/errores) igual que los que se registran con `registrarError`.
 *
 * Los datos de cada error pasan por lib/errores.ts antes de guardarse: sin
 * correos, teléfonos ni tokens, y con la ruta en su forma genérica.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  // El monitor habla con la base de datos con la clave de servidor: solo en Node.
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    const { guardarError } = await import("./lib/errores-servidor");
    const e = error as { name?: string; message?: string; stack?: string; digest?: string } | null;
    const mensaje = e?.message ? `${e.name ?? "Error"}: ${e.message}` : String(error ?? "desconocido");
    await guardarError({
      origen: "servidor",
      ambito: context.routeType === "route" ? "ruta" : context.routeType,
      // La ruta del ARCHIVO (/app/f/[token]/page) ya es genérica: sin tokens.
      ruta: context.routePath || request.path,
      mensaje,
      detalle: [e?.digest ? `digest=${e.digest}` : "", e?.stack ?? ""].filter(Boolean).join("\n"),
    });
  } catch {
    /* el monitor nunca rompe lo que monitorea */
  }
};
