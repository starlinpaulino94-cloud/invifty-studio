import { errorDeMedio } from "@/lib/codigo-medios";

/** Lado más largo al que se reduce una foto pesada: de sobra para una invitación en pantalla. */
const LADO_MAXIMO = 2000;
/** Hasta este peso (y tamaño) la foto se sube tal cual, sin recomprimir. */
const PESO_SIN_COMPRIMIR = 1.5 * 1024 * 1024;

const TIPOS = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif"];

function leerComoDataUri(archivo: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = () => resolve(String(lector.result));
    lector.onerror = () => reject(lector.error ?? new Error("No se pudo leer el archivo."));
    lector.readAsDataURL(archivo);
  });
}

/**
 * Deja una foto lista para subir: la lee como `data:` y, si es grande en peso
 * o en píxeles, la reduce y la recomprime (una foto de celular de 8 MB no hace
 * falta para una invitación). Un GIF se sube igual para no perder su animación.
 * Un SVG se rechaza: es código y no se aloja.
 */
export async function prepararImagen(
  archivo: File
): Promise<{ ok: true; dataUri: string } | { ok: false; error: string }> {
  if (!TIPOS.includes(archivo.type)) {
    return { ok: false, error: "Solo imágenes PNG, JPG, WebP, GIF o AVIF. Un SVG es código y no se aloja." };
  }

  let blob: Blob = archivo;
  if (archivo.type !== "image/gif") {
    try {
      const bitmap = await createImageBitmap(archivo);
      const lado = Math.max(bitmap.width, bitmap.height);
      if (lado > LADO_MAXIMO || archivo.size > PESO_SIN_COMPRIMIR) {
        const escala = Math.min(1, LADO_MAXIMO / lado);
        const lienzo = document.createElement("canvas");
        lienzo.width = Math.max(1, Math.round(bitmap.width * escala));
        lienzo.height = Math.max(1, Math.round(bitmap.height * escala));
        const contexto = lienzo.getContext("2d");
        if (contexto) {
          // Un PNG puede traer transparencia: se conserva con WebP; el resto va a JPEG.
          const conTransparencia = archivo.type === "image/png" || archivo.type === "image/webp";
          const salida = conTransparencia ? "image/webp" : "image/jpeg";
          contexto.drawImage(bitmap, 0, 0, lienzo.width, lienzo.height);
          const reducido = await new Promise<Blob | null>((r) => lienzo.toBlob(r, salida, 0.88));
          // Solo se usa si de verdad pesa menos que el original.
          if (reducido && reducido.type === salida && reducido.size < archivo.size) blob = reducido;
        }
      }
      bitmap.close();
    } catch {
      // Sin soporte del navegador para reducirla: se sube como vino y el tope de peso decide.
    }
  }

  const problema = errorDeMedio(blob.type, blob.size);
  if (problema) return { ok: false, error: problema };
  return { ok: true, dataUri: await leerComoDataUri(blob) };
}
