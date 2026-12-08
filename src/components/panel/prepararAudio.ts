import { TOPE_POR_CLASE, errorDeMedio } from "@/lib/codigo-medios";

/** Los navegadores y sistemas reportan el mismo audio con nombres distintos. */
const EQUIVALENTES: Record<string, string> = {
  "audio/x-m4a": "audio/mp4",
  "audio/m4a": "audio/mp4",
  "audio/mp3": "audio/mpeg",
  "audio/x-mpeg": "audio/mpeg",
  "audio/x-wav": "audio/wav",
  "audio/wave": "audio/wav",
};

/** De este peso en adelante se avisa: la canción pesa en el celular de quien abre la invitación. */
export const AVISO_PESO_AUDIO = 6 * 1024 * 1024;
export const TOPE_AUDIO_MB = TOPE_POR_CLASE.audio / (1024 * 1024);
export const ACEPTA_AUDIO =
  "audio/mpeg,audio/mp3,audio/mp4,audio/x-m4a,audio/aac,audio/ogg,audio/wav,audio/webm,.mp3,.m4a,.ogg,.wav";

function leerComoDataUri(archivo: Blob, mime: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = () => {
      const crudo = String(lector.result);
      // Se reescribe el tipo para que sea uno de los que se alojan (lib/codigo-medios.ts).
      resolve(`data:${mime};base64,${crudo.slice(crudo.indexOf(",") + 1)}`);
    };
    lector.onerror = () => reject(lector.error ?? new Error("No se pudo leer el archivo."));
    lector.readAsDataURL(archivo);
  });
}

/** El archivo de audio elegido como `data:` listo para alojar, o el motivo por el que no sirve. */
export async function prepararAudio(
  archivo: File
): Promise<{ ok: true; dataUri: string } | { ok: false; error: string }> {
  const mime = EQUIVALENTES[archivo.type.toLowerCase()] ?? archivo.type.toLowerCase();
  const problema = errorDeMedio(mime, archivo.size);
  if (problema || !mime.startsWith("audio/")) {
    return { ok: false, error: problema ?? "Sube un archivo de audio (MP3, M4A, OGG o WAV)." };
  }
  try {
    return { ok: true, dataUri: await leerComoDataUri(archivo, mime) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No se pudo preparar el audio." };
  }
}
