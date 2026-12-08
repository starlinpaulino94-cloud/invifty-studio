"use client";

import { useState } from "react";
import { AlertTriangle, ImageIcon, Loader2, Trash2, Upload } from "lucide-react";
import { esMarcadorDeMedio, resolverMarcadorDeMedio } from "@/lib/codigo-medios";

/**
 * LA IMAGEN QUE SALE AL COMPARTIR EL ENLACE
 * =========================================
 * Lo que ven los invitados en WhatsApp, Instagram o Facebook antes de abrir la invitación. Sin elegir
 * ninguna, sale la primera imagen del diseño (o la portada del pedido); aquí se puede elegir otra a
 * propósito, desde la computadora. Quien lo usa pone el trabajo de alojarla (`alSubir`).
 */
const ACEPTA = "image/jpeg,image/png,image/webp,image/avif,.jpg,.jpeg,.png,.webp";

function comoDataUri(archivo: File): Promise<string> {
  return new Promise((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onload = () => resolver(String(lector.result));
    lector.onerror = () => rechazar(new Error("No se pudo leer el archivo."));
    lector.readAsDataURL(archivo);
  });
}

export default function ImagenParaCompartir({
  valor,
  archivos,
  alSubir,
  alQuitar,
}: {
  /** Lo guardado: un marcador {{MEDIO_…}} o vacío. */
  valor: string | undefined;
  /** id de archivo → dirección firmada, para verla. */
  archivos: Record<string, string>;
  /** Aloja la imagen (`data:`) y la deja como imagen para compartir. Devuelve un error, o null si salió bien. */
  alSubir: (dataUri: string) => Promise<string | null>;
  alQuitar: () => void;
}) {
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reciente, setReciente] = useState(false);

  const hay = esMarcadorDeMedio(valor);
  const src = resolverMarcadorDeMedio(valor, archivos);

  const elegir = async (archivo: File | undefined) => {
    if (!archivo || subiendo) return;
    setError(null);
    if (!archivo.type.startsWith("image/") || archivo.type.includes("svg")) {
      return setError("Sube una imagen (JPG, PNG o WebP). Un SVG no vale para compartir.");
    }
    setSubiendo(true);
    try {
      const falla = await alSubir(await comoDataUri(archivo));
      if (falla) setError(falla);
      else setReciente(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo subir la imagen.");
    } finally {
      setSubiendo(false);
    }
  };

  return (
    <div className="space-y-3">
      {hay &&
        (src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="Imagen elegida para compartir" className="w-full max-w-xs rounded-xl border border-gray-200" />
        ) : (
          <p className="text-[11px] text-gray-400">La imagen está subida: la verás aquí cuando guardes y recargues.</p>
        ))}
      {!hay && <p className="text-[11px] text-gray-500">Ahora mismo se usa la primera imagen del diseño (o la portada del pedido), automáticamente.</p>}

      <div className="flex flex-wrap items-center gap-3">
        <label
          className={`inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2.5 rounded-xl border border-gray-200 hover:border-gray-400 text-gray-700 cursor-pointer ${
            subiendo ? "opacity-50 pointer-events-none" : ""
          }`}
        >
          {subiendo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4 text-[#B08D2A]" />}
          {hay ? "Cambiar imagen" : "Subir imagen desde tu computadora"}
          <input
            type="file"
            accept={ACEPTA}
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
              setReciente(false);
              alQuitar();
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2.5 rounded-xl text-red-600 hover:bg-red-50"
          >
            <Trash2 className="w-3.5 h-3.5" /> Volver a la automática
          </button>
        )}
        <span className="text-[11px] text-gray-400 inline-flex items-center gap-1">
          <ImageIcon className="w-3 h-3" /> Mejor horizontal (1200 × 630). Una vertical se enseña entera sobre un fondo difuminado.
        </span>
      </div>

      {reciente && !error && (
        <p className="text-[11px] text-amber-700">
          La imagen TODAVÍA NO está guardada: pulsa «Guardar cambios». Después, copia el enlace con «Copiar enlace para compartir»
          (WhatsApp guarda la vista previa de cada enlace y no la refresca sola).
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
