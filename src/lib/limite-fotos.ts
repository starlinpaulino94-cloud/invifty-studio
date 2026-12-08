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

/**
 * El aviso del editor: cuántas fotos incluye el plan del pedido y cuántas hay. `supera` es true cuando hay
 * más de las que el plan incluye (por ejemplo, las subió el equipo desde la ficha): el aviso sale en ámbar y
 * pide revisar cuáles dejar visibles. Sin tope (Luxury, o un contrato sin límite) no hay aviso: `null`.
 */
export function avisoDeTopeDeFotos(
  nombrePlan: string,
  limite: number,
  cuantas: number
): { texto: string; supera: boolean } | null {
  if (!Number.isFinite(limite)) return null;
  const incluye =
    limite <= 0 ? "no incluye fotos" : limite === 1 ? "incluye una imagen principal" : `incluye hasta ${limite} fotos`;
  const supera = cuantas > Math.max(limite, 0);
  const hay = cuantas === 1 ? "Hay 1 foto" : `Hay ${cuantas} fotos`;
  return {
    supera,
    texto:
      `Plan ${nombrePlan}: ${incluye}. ${hay}.` +
      (supera ? " Es más de lo que incluye el plan (pudo subirlas el equipo): revisa cuáles dejar visibles." : ""),
  };
}
