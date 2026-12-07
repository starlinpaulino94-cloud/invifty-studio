"use client";

import { useState } from "react";
import { AlertTriangle, Loader2, Music, Upload } from "lucide-react";
import { musicaDelCodigo } from "@/lib/fotos-codigo";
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

const AVISO_PESO = 6 * 1024 * 1024;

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

/**
 * LA MÚSICA DEL DISEÑO
 * ====================
 * Para un HTML que carga su canción con `__xvMusica("…")`
 * (lib/fotos-codigo.ts): la escucha y deja cambiarla subiendo otra pista.
 * Subir y guardar lo hace quien lo usa (`alCambiar`).
 */
export default function PanelMusicaPlantilla({
  codigo,
  archivos,
  alCambiar,
}: {
  codigo: string;
  /** id de archivo → dirección firmada, para escuchar lo ya alojado. */
  archivos: Record<string, string>;
  /** Cambia la canción por este audio (`data:`). Devuelve un error, o null si salió bien. */
  alCambiar: (dataUri: string) => Promise<string | null>;
}) {
  const musica = musicaDelCodigo(codigo);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!musica) return null;
  const src = musica.tipo === "medio" ? (musica.medioId && archivos[musica.medioId]) || null : musica.valor;

  const elegir = async (archivo: File | undefined) => {
    if (!archivo || subiendo) return;
    setError(null);
    const mime = EQUIVALENTES[archivo.type.toLowerCase()] ?? archivo.type.toLowerCase();
    const problema = errorDeMedio(mime, archivo.size);
    if (problema || !mime.startsWith("audio/")) {
      return setError(problema ?? "Sube un archivo de audio (MP3, M4A, OGG o WAV).");
    }
    setSubiendo(true);
    try {
      const falla = await alCambiar(await leerComoDataUri(archivo, mime));
      if (falla) setError(falla);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo preparar el audio.");
    } finally {
      setSubiendo(false);
    }
  };

  return (
    <section className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm">
      <h2 className="font-serif text-lg text-gray-900 flex items-center gap-2">
        <Music className="w-4 h-4 text-[#D4AF37]" /> Música del diseño
      </h2>
      <p className="text-xs text-gray-500 mt-1 mb-4">
        La canción que suena al abrir la invitación. Si la plantilla va al catálogo público, la oye cualquiera: usa una pista
        libre de derechos o con licencia comercial, y comprueba la licencia en la página de donde la bajes. Nada se guarda hasta
        que pulses «Guardar plantilla».
      </p>

      {src ? (
        <audio controls preload="none" src={src} className="w-full max-w-md" />
      ) : (
        <p className="text-[11px] text-gray-400">Sin vista previa (el archivo no está en esta carpeta).</p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <label
          className={`inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2.5 rounded-xl border border-gray-200 hover:border-gray-400 text-gray-700 cursor-pointer ${
            subiendo ? "opacity-50 pointer-events-none" : ""
          }`}
        >
          {subiendo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4 text-[#B08D2A]" />}
          Cambiar canción
          <input
            type="file"
            accept="audio/mpeg,audio/mp3,audio/mp4,audio/x-m4a,audio/aac,audio/ogg,audio/wav,audio/webm,.mp3,.m4a,.ogg,.wav"
            className="sr-only"
            disabled={subiendo}
            onChange={(e) => {
              void elegir(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        <span className="text-[11px] text-gray-400">
          MP3 o M4A, de preferencia menos de {AVISO_PESO / (1024 * 1024)} MB (máximo {TOPE_POR_CLASE.audio / (1024 * 1024)} MB): pesa en el celular de quien abre la invitación.
        </span>
      </div>

      {error && (
        <p role="alert" className="text-xs text-red-600 mt-3 flex items-start gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
          {error}
        </p>
      )}
    </section>
  );
}
