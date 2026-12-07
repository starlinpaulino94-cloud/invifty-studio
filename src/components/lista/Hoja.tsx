"use client";

import { useEffect } from "react";
import { X } from "lucide-react";

/**
 * UNA HOJA que sube desde abajo en el celular (y es una ventana centrada en pantallas grandes).
 * Es donde se edita un invitado, se agrega gente o se sientan invitados en una mesa: nada de formularios
 * incrustados que empujan la lista. Se cierra con la X, tocando fuera o con Escape; respeta la zona
 * segura del teléfono y su contenido se desplaza si es largo.
 */
export default function Hoja({
  abierta, titulo, alCerrar, children,
}: {
  abierta: boolean; titulo: string; alCerrar: () => void; children: React.ReactNode;
}) {
  useEffect(() => {
    if (!abierta) return;
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && alCerrar();
    window.addEventListener("keydown", tecla);
    const previo = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", tecla); document.body.style.overflow = previo; };
  }, [abierta, alCerrar]);

  if (!abierta) return null;
  return (
    <div className="print:hidden fixed inset-0 z-50 flex items-end md:items-center justify-center" role="dialog" aria-modal="true" aria-label={titulo}>
      <button type="button" aria-label="Cerrar" className="absolute inset-0 bg-black/70" onClick={alCerrar} />
      <div className="relative w-full md:max-w-lg max-h-[92dvh] overflow-y-auto bg-[#17171A] border border-white/10 rounded-t-3xl md:rounded-3xl shadow-2xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="font-serif text-xl text-white">{titulo}</h2>
          <button type="button" onClick={alCerrar} aria-label="Cerrar" className="min-h-11 min-w-11 inline-flex items-center justify-center text-white/60 hover:text-white">
            <X className="w-5 h-5" aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Estilos compartidos: campos de 16 px en el celular (si no, el iPhone hace zoom al tocarlos). */
export const campoOscuro =
  "w-full bg-black/30 border border-white/15 focus:border-[#D4AF37] rounded-xl px-4 py-3 text-white text-base sm:text-sm placeholder:text-white/30 focus:outline-none min-h-12";
export const etiquetaOscura = "block text-xs font-semibold text-white/60 mb-1.5";
export const botonDorado =
  "inline-flex items-center justify-center gap-2 bg-[#D4AF37] hover:bg-[#F2D06B] disabled:opacity-50 text-black font-semibold text-sm px-5 min-h-12 rounded-xl";
export const botonSuave =
  "inline-flex items-center justify-center gap-2 bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 font-semibold text-sm px-4 min-h-12 rounded-xl";
