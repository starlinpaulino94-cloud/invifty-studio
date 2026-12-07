/**
 * ENCUADRE DE UNA FOTO EN SU MARCO
 * =================================
 * Cada foto de un diseño se muestra dentro de un marco de forma fija (un arco
 * 4:5, un cuadrado, una tarjeta 2:3…) y el navegador la «llena» recortando lo
 * que sobra. Si se sube una foto de otra forma, se corta justo lo que no debe.
 *
 * La salida es preparar la foto ANTES de subirla, con la forma exacta del
 * marco: así el navegador no tiene nada que recortar. Dos maneras:
 *
 *   · llenar: se elige qué parte de la foto entra (posición y zoom);
 *   · completa: la foto entera, sin cortar nada, sobre un fondo difuminado de
 *     sí misma (como las fotos verticales en un reproductor de video).
 *
 * Todo aquí es aritmética pura (sin canvas ni DOM) para probarla de verdad.
 */

/** Lado más largo de la imagen que sale: de sobra para una invitación en pantalla. */
export const LADO_MAXIMO_SALIDA = 2000;

/** Formas que se ofrecen cuando el diseño no dice la suya. */
export const FORMAS_COMUNES = [
  { id: "2:3", nombre: "Vertical 2:3", ratio: 2 / 3 },
  { id: "4:5", nombre: "Retrato 4:5", ratio: 4 / 5 },
  { id: "1:1", nombre: "Cuadrada 1:1", ratio: 1 },
  { id: "3:2", nombre: "Horizontal 3:2", ratio: 3 / 2 },
] as const;

/** Un ratio (ancho / alto) usable: finito, positivo y no absurdo. */
export function ratioValido(r: unknown): r is number {
  return typeof r === "number" && Number.isFinite(r) && r >= 0.2 && r <= 5;
}

/** «4:5» para mostrar; el ratio exacto si no se parece a nada conocido. */
export function nombreDeRatio(ratio: number): string {
  for (const [a, b] of [[1, 1], [4, 5], [2, 3], [3, 4], [9, 16], [3, 2], [4, 3], [16, 9], [5, 4]]) {
    if (Math.abs(ratio - a / b) < 0.015) return `${a}:${b}`;
  }
  return ratio.toFixed(2).replace(".", ",");
}

export interface Recorte {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

const entre = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/**
 * La parte de la foto (en píxeles de la foto) que entra en un marco de forma
 * `ratio`. `zoom` ≥ 1 achica la ventana (acerca); `cx`/`cy` (0 a 1) dicen
 * hacia dónde se desplaza: 0 = pegada a un borde, 0,5 = centrada, 1 = al otro.
 */
export function recorteDe(
  imgW: number,
  imgH: number,
  ratio: number,
  zoom = 1,
  cx = 0.5,
  cy = 0.5
): Recorte {
  const z = Math.max(1, Number.isFinite(zoom) ? zoom : 1);
  let sw: number;
  let sh: number;
  if (imgW / imgH > ratio) {
    sh = imgH;
    sw = imgH * ratio;
  } else {
    sw = imgW;
    sh = imgW / ratio;
  }
  sw /= z;
  sh /= z;
  const fx = entre(Number.isFinite(cx) ? cx : 0.5, 0, 1);
  const fy = entre(Number.isFinite(cy) ? cy : 0.5, 0, 1);
  return { sx: (imgW - sw) * fx, sy: (imgH - sh) * fy, sw, sh };
}

/** Tamaño del lienzo de salida: la forma del marco, sin pasar de `ladoMax` ni agrandar de más. */
export function tamanoDeSalida(ratio: number, anchoMaximoUtil: number, altoMaximoUtil: number, ladoMax = LADO_MAXIMO_SALIDA) {
  // Cuánto mide, a lo sumo, el marco con los píxeles que de verdad tiene la foto.
  let w = anchoMaximoUtil;
  let h = w / ratio;
  if (h > altoMaximoUtil) {
    h = altoMaximoUtil;
    w = h * ratio;
  }
  const escala = Math.min(1, ladoMax / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * escala)), h: Math.max(1, Math.round(h * escala)) };
}

/** Salida del modo «llenar»: tamaño del lienzo + de dónde de la foto se toma. */
export function salidaLlenar(imgW: number, imgH: number, ratio: number, zoom = 1, cx = 0.5, cy = 0.5) {
  const recorte = recorteDe(imgW, imgH, ratio, zoom, cx, cy);
  return { recorte, ...tamanoDeSalida(ratio, recorte.sw, recorte.sh) };
}

/**
 * Salida del modo «completa»: un lienzo con la forma del marco que contiene la
 * foto ENTERA, centrada. `dx/dy/dw/dh` es dónde se dibuja la foto en él.
 */
export function salidaCompleta(imgW: number, imgH: number, ratio: number) {
  // El marco más chico con esa forma que cubre la foto entera.
  let marcoW: number;
  let marcoH: number;
  if (imgW / imgH > ratio) {
    marcoW = imgW;
    marcoH = imgW / ratio;
  } else {
    marcoH = imgH;
    marcoW = imgH * ratio;
  }
  const { w, h } = tamanoDeSalida(ratio, marcoW, marcoH);
  const escala = w / marcoW;
  const dw = imgW * escala;
  const dh = imgH * escala;
  return { w, h, dx: (w - dw) / 2, dy: (h - dh) / 2, dw, dh };
}

/** ¿Cuánto del ancho/alto de la foto se ve en el marco? (1 = toda; 0,8 = se corta un 20 %). */
export function fraccionVisible(imgW: number, imgH: number, ratio: number, zoom = 1) {
  const r = recorteDe(imgW, imgH, ratio, zoom);
  return { ancho: r.sw / imgW, alto: r.sh / imgH };
}
