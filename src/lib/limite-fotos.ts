/**
 * El texto que ve el cliente cuando llega al límite de imágenes de su plan.
 * Esencial trae UNA imagen (la principal); Popular 5; Premium 10.
 */
export function mensajeLimiteFotos(limite: number): string {
  if (limite === 1) return "Tu plan incluye una sola imagen, la principal. Elimina la que subiste para cambiarla.";
  return `Tu plan permite hasta ${limite} fotos. Elimina alguna para subir otra.`;
}

/** «Incluye una imagen principal» / «Incluye hasta 5 fotos», para el portal del cliente. */
export function textoFotosIncluidas(limite: number): string | null {
  if (!Number.isFinite(limite) || limite <= 0) return null;
  return limite === 1 ? "Incluye una imagen principal." : `Incluye hasta ${limite} fotos.`;
}
