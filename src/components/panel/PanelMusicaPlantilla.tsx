"use client";

import { useState } from "react";
import { AlertTriangle, Loader2, Music, Upload } from "lucide-react";
import { musicaDelCodigo } from "@/lib/fotos-codigo";
import { ACEPTA_AUDIO, AVISO_PESO_AUDIO, TOPE_AUDIO_MB, prepararAudio } from "./prepararAudio";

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
    const listo = await prepararAudio(archivo);
    if (!listo.ok) return setError(listo.error);
    setSubiendo(true);
    try {
      const falla = await alCambiar(listo.dataUri);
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
            accept={ACEPTA_AUDIO}
            className="sr-only"
            disabled={subiendo}
            onChange={(e) => {
              void elegir(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        <span className="text-[11px] text-gray-400">
          MP3 o M4A, de preferencia menos de {AVISO_PESO_AUDIO / (1024 * 1024)} MB (máximo {TOPE_AUDIO_MB} MB): pesa en el celular de quien abre la invitación.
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
