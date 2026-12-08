"use client";

import { useState } from "react";
import { AlertTriangle, Loader2, Trash2, Upload } from "lucide-react";
import { esMarcadorDeMedio, resolverMarcadorDeMedio } from "@/lib/codigo-medios";
import { ACEPTA_AUDIO, AVISO_PESO_AUDIO, TOPE_AUDIO_MB, prepararAudio } from "./prepararAudio";

/**
 * LA CANCIÓN DE LA INVITACIÓN
 * ===========================
 * Subir el audio desde la computadora, igual que se sube una foto. Sirve para
 * cualquier invitación (las de plantilla y las de código propio): el archivo
 * se aloja aparte y en los datos queda solo su marcador `{{MEDIO_…}}`.
 *
 * Quien lo usa pone el trabajo de alojar y cambiar los datos (`alSubir`,
 * `alQuitar`); esto solo elige el archivo, lo valida y muestra el resultado.
 */
export default function MusicaDeLaInvitacion({
  musicaUrl,
  archivos,
  alSubir,
  alQuitar,
}: {
  /** Lo guardado: un marcador de archivo alojado, un enlace pegado a mano o vacío. */
  musicaUrl: string | undefined;
  /** id de archivo → dirección firmada, para escuchar lo ya alojado. */
  archivos: Record<string, string>;
  /** Aloja el audio (`data:`) y lo deja como canción. Devuelve un error, o null si salió bien. */
  alSubir: (dataUri: string) => Promise<string | null>;
  alQuitar: () => void;
}) {
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  // Hasta que se pulse «Guardar cambios» la canción nueva solo existe en el editor.
  const [recienSubida, setRecienSubida] = useState(false);

  const hay = !!musicaUrl?.trim();
  const subida = esMarcadorDeMedio(musicaUrl);
  const src = resolverMarcadorDeMedio(musicaUrl, archivos);

  const elegir = async (archivo: File | undefined) => {
    if (!archivo || subiendo) return;
    setError(null);
    setAviso(null);
    const listo = await prepararAudio(archivo);
    if (!listo.ok) return setError(listo.error);
    setSubiendo(true);
    try {
      const falla = await alSubir(listo.dataUri);
      if (falla) setError(falla);
      else {
        setRecienSubida(true);
        setAviso(
          archivo.size > AVISO_PESO_AUDIO
            ? `La canción pesa ${(archivo.size / (1024 * 1024)).toFixed(1).replace(".", ",")} MB: en un celular con poca señal tardará en sonar. Mejor una de menos de ${AVISO_PESO_AUDIO / (1024 * 1024)} MB. `
            : ""
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo subir la canción.");
    } finally {
      setSubiendo(false);
    }
  };

  return (
    <div className="space-y-3">
      {hay &&
        (src ? (
          <audio controls preload="none" src={src} className="w-full max-w-md" />
        ) : (
          <p className="text-[11px] text-gray-400">
            {subida
              ? "La canción está subida: la podrás escuchar aquí cuando guardes y recargues."
              : "Sin vista previa para este enlace."}
          </p>
        ))}

      <div className="flex flex-wrap items-center gap-3">
        <label
          className={`inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2.5 rounded-xl border border-gray-200 hover:border-gray-400 text-gray-700 cursor-pointer ${
            subiendo ? "opacity-50 pointer-events-none" : ""
          }`}
        >
          {subiendo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4 text-[#B08D2A]" />}
          {hay ? "Cambiar canción" : "Subir canción desde tu computadora"}
          <input
            type="file"
            accept={ACEPTA_AUDIO}
            className="sr-only"
            disabled={subiendo}
            onChange={(e) => {
              void elegir(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        {hay && (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setAviso(null);
              setRecienSubida(false);
              alQuitar();
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2.5 rounded-xl text-red-600 hover:bg-red-50"
          >
            <Trash2 className="w-3.5 h-3.5" /> Quitar
          </button>
        )}
        <span className="text-[11px] text-gray-400">
          MP3 o M4A, de preferencia menos de {AVISO_PESO_AUDIO / (1024 * 1024)} MB (máximo {TOPE_AUDIO_MB} MB).
        </span>
      </div>

      {recienSubida && !error && (
        <p className="text-[11px] text-amber-700">
          {aviso}La canción TODAVÍA NO está guardada: pulsa «Guardar cambios» para que quede en la invitación.
        </p>
      )}

      {error && (
        <p role="alert" className="text-xs text-red-600 flex items-start gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
          {error}
        </p>
      )}
    </div>
  );
}
