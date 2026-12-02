import { esEntornoDePruebas } from "@/lib/entorno";

/**
 * «ENTORNO DE PRUEBAS»: una cinta pequeña y fija en todas las páginas, solo
 * cuando NEXT_PUBLIC_ENTORNO=pruebas. En el sitio de verdad no existe. Sirve
 * para que nadie confunda el staging con producción (y le mande por WhatsApp
 * a un cliente un enlace de prueba, o llene datos reales donde no deben ir).
 * No intercepta clics.
 */
export default function EtiquetaDePruebas() {
  if (!esEntornoDePruebas()) return null;
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed bottom-2 left-2 z-[500] rounded-full bg-amber-400 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-black shadow-lg print:hidden"
    >
      Entorno de pruebas
    </div>
  );
}
