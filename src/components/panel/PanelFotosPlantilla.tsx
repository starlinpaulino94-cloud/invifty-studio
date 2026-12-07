"use client";

import { useState } from "react";
import { AlertTriangle, ImageIcon, Loader2, Upload } from "lucide-react";
import { fotosDelCodigo, type FotoDelCodigo } from "@/lib/fotos-codigo";
import EncuadreDeFoto from "./EncuadreDeFoto";
import { prepararImagen } from "./prepararImagen";

/**
 * LAS FOTOS DEL DISEÑO
 * ====================
 * Para un HTML que reparte sus fotos con `__xvFotos({ 2: "…", 3: "…" })`
 * (lib/fotos-codigo.ts): muestra cada una y deja cambiarla subiendo otra.
 * Al elegir una foto se abre la ventana de encuadre (EncuadreDeFoto) con la
 * forma exacta del marco del diseño, medida en el diseño mismo (`medirCajas`),
 * para que la foto no salga recortada. El trabajo de subir y guardar lo hace
 * quien lo usa (`alCambiar`).
 */
export default function PanelFotosPlantilla({
  codigo,
  archivos,
  medirCajas,
  alCambiar,
}: {
  codigo: string;
  /** id de archivo → dirección firmada, para mostrar lo ya alojado. */
  archivos: Record<string, string>;
  /** Forma (ancho / alto) del marco de cada foto en el diseño, por clave. `{}` si no se pudo medir. */
  medirCajas: () => Promise<Record<string, number>>;
  /** Cambia la foto `clave` por esta imagen ya encuadrada (`data:`). Devuelve un error, o null si salió bien. */
  alCambiar: (clave: string, dataUri: string) => Promise<string | null>;
}) {
  const fotos = fotosDelCodigo(codigo);
  const [subiendo, setSubiendo] = useState<string | null>(null);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [encuadrando, setEncuadrando] = useState<{ clave: string; archivo: File; ratio?: number } | null>(null);

  if (fotos.length === 0) return null;

  const direccion = (f: FotoDelCodigo): string | null => {
    if (f.tipo === "medio") return (f.medioId && archivos[f.medioId]) || null;
    return f.valor; // `data:` o dirección completa
  };

  const ponerError = (clave: string, texto: string) => setErrores((e) => ({ ...e, [clave]: texto }));

  /** Sube la imagen ya lista y deja la foto cambiada. */
  const subir = async (clave: string, dataUri: string) => {
    setSubiendo(clave);
    const error = await alCambiar(clave, dataUri);
    setSubiendo(null);
    if (error) ponerError(clave, error);
  };

  const elegir = async (clave: string, archivo: File | undefined) => {
    if (!archivo || subiendo) return;
    ponerError(clave, "");
    setSubiendo(clave); // mientras se mide el marco en el diseño
    try {
      if (archivo.type === "image/gif") {
        // Un GIF se sube tal cual: encuadrarlo lo dejaría quieto.
        const lista = await prepararImagen(archivo);
        setSubiendo(null);
        if (!lista.ok) return ponerError(clave, lista.error);
        return void (await subir(clave, lista.dataUri));
      }
      if (!archivo.type.startsWith("image/") || archivo.type.includes("svg")) {
        setSubiendo(null);
        return ponerError(clave, "Solo imágenes PNG, JPG, WebP, GIF o AVIF. Un SVG es código y no se aloja.");
      }
      const cajas = await medirCajas().catch(() => ({}) as Record<string, number>);
      setSubiendo(null);
      setEncuadrando({ clave, archivo, ratio: cajas[clave] });
    } catch {
      setSubiendo(null);
      ponerError(clave, "No se pudo preparar la foto.");
    }
  };

  return (
    <section className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm">
      <h2 className="font-serif text-lg text-gray-900 flex items-center gap-2">
        <ImageIcon className="w-4 h-4 text-[#D4AF37]" /> Fotos del diseño
      </h2>
      <p className="text-xs text-gray-500 mt-1 mb-4">
        Este diseño carga sus {fotos.length} fotos desde un bloque aparte del código. Cambia cualquiera subiendo otra:
        se aloja sola y la vista previa se actualiza. Nada se guarda hasta que pulses «Guardar plantilla».
      </p>
      <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {fotos.map((f) => {
          const src = direccion(f);
          const ocupada = subiendo === f.clave;
          return (
            <li key={f.clave} className="space-y-2">
              <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-gray-100 border border-gray-200">
                {src ? (
                  // eslint-disable-next-line @next/next/no-img-element -- dirección firmada o data: de la propia plantilla
                  <img src={src} alt={f.alt || `Foto ${f.clave}`} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[11px] text-gray-400 text-center px-2">
                    {f.tipo === "medio" ? "Sin vista previa (el archivo no está en esta carpeta)" : "Sin imagen"}
                  </div>
                )}
                {ocupada && (
                  <div className="absolute inset-0 bg-white/70 flex items-center justify-center">
                    <Loader2 className="w-5 h-5 animate-spin text-gray-700" />
                  </div>
                )}
                <span className="absolute top-1.5 left-1.5 text-[10px] font-bold bg-[#0D0D0F]/80 text-white px-1.5 py-0.5 rounded">
                  {f.clave}
                </span>
              </div>
              <p className="text-[11px] text-gray-600 leading-snug min-h-[2.2em] line-clamp-2">{f.alt || "Sin descripción"}</p>
              <label
                className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-3 py-1.5 rounded-lg border border-gray-200 hover:border-gray-400 text-gray-700 cursor-pointer ${
                  subiendo ? "opacity-50 pointer-events-none" : ""
                }`}
              >
                <Upload className="w-3.5 h-3.5 text-[#B08D2A]" /> Cambiar foto
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                  className="sr-only"
                  disabled={!!subiendo}
                  onChange={(e) => {
                    void elegir(f.clave, e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
              {errores[f.clave] && (
                <p role="alert" className="text-[11px] text-red-600 flex items-start gap-1">
                  <AlertTriangle className="w-3 h-3 shrink-0 mt-px" />
                  {errores[f.clave]}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {encuadrando && (
        <EncuadreDeFoto
          key={`${encuadrando.clave}-${encuadrando.archivo.name}-${encuadrando.archivo.size}`}
          archivo={encuadrando.archivo}
          ratioDiseno={encuadrando.ratio}
          etiqueta={`la foto ${encuadrando.clave}`}
          alCancelar={() => setEncuadrando(null)}
          alAceptar={(dataUri) => {
            const { clave } = encuadrando;
            setEncuadrando(null);
            void subir(clave, dataUri);
          }}
        />
      )}
    </section>
  );
}
