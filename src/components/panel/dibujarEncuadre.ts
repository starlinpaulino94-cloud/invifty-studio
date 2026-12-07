import { recorteDe } from "@/lib/encuadre";

export type ModoEncuadre = "llenar" | "completa";

export interface FuenteDeImagen {
  imagen: ImageBitmap;
  ancho: number;
  alto: number;
}

/**
 * Dibuja la foto en un lienzo de `w × h` (la forma del marco).
 *  · llenar: la parte elegida (zoom y posición) ocupa todo el marco;
 *  · completa: la foto entera, centrada, sobre un fondo difuminado de ella misma.
 *
 * El fondo difuminado no usa `ctx.filter` (Safari no lo tiene en todas sus
 * versiones): se dibuja la foto muy chica y se estira suavizada.
 */
export function dibujarEncuadre(
  lienzo: HTMLCanvasElement,
  { imagen, ancho, alto }: FuenteDeImagen,
  modo: ModoEncuadre,
  w: number,
  h: number,
  zoom: number,
  cx: number,
  cy: number
) {
  lienzo.width = w;
  lienzo.height = h;
  const ctx = lienzo.getContext("2d");
  if (!ctx) return;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  if (modo === "llenar") {
    const r = recorteDe(ancho, alto, w / h, zoom, cx, cy);
    ctx.drawImage(imagen, r.sx, r.sy, r.sw, r.sh, 0, 0, w, h);
    return;
  }

  // Fondo: la misma foto «llenando» el marco, reducida a casi nada y estirada.
  const chico = document.createElement("canvas");
  chico.width = 24;
  chico.height = Math.max(1, Math.round(24 / (w / h)));
  const cctx = chico.getContext("2d");
  if (cctx) {
    const f = recorteDe(ancho, alto, chico.width / chico.height);
    cctx.drawImage(imagen, f.sx, f.sy, f.sw, f.sh, 0, 0, chico.width, chico.height);
    ctx.drawImage(chico, 0, 0, w, h);
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.fillRect(0, 0, w, h);
  }

  // Primer plano: la foto entera, sin deformarla.
  const escala = Math.min(w / ancho, h / alto);
  const dw = ancho * escala;
  const dh = alto * escala;
  ctx.drawImage(imagen, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

/** El lienzo como `data:image/jpeg` listo para subir. */
export function lienzoComoDataUri(lienzo: HTMLCanvasElement): Promise<string> {
  return new Promise((resolve, reject) => {
    lienzo.toBlob(
      (blob) => {
        if (!blob) return reject(new Error("No se pudo preparar la imagen."));
        const lector = new FileReader();
        lector.onload = () => resolve(String(lector.result));
        lector.onerror = () => reject(lector.error ?? new Error("No se pudo leer la imagen."));
        lector.readAsDataURL(blob);
      },
      "image/jpeg",
      0.9
    );
  });
}
