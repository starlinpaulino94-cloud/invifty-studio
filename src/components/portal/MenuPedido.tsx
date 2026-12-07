"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, Users, Armchair, DoorOpen, Ellipsis } from "lucide-react";

const SECCIONES = [
  { ruta: "", etiqueta: "Resumen", icono: House },
  { ruta: "invitados", etiqueta: "Invitados", icono: Users },
  { ruta: "mesas", etiqueta: "Mesas", icono: Armchair },
  { ruta: "puerta", etiqueta: "Puerta", icono: DoorOpen },
  { ruta: "mas", etiqueta: "Más", icono: Ellipsis },
] as const;

/**
 * EL MENÚ DE UN EVENTO EN EL PORTAL DEL CLIENTE
 * ==============================================
 * Celular: barra fija abajo (al alcance del pulgar, con la zona segura del teléfono). PC: pestañas arriba.
 * «Personas con acceso» vive dentro de «Más» (y «Pagos» en el Resumen). El cliente no edita la invitación (config/portal.ts).
 */
export default function MenuPedido({ base }: { base: string }) {
  const actual = usePathname();
  const activa = (ruta: string) => (ruta ? actual === `${base}/${ruta}` || actual.startsWith(`${base}/${ruta}/`) || (ruta === "mas" && actual.startsWith(`${base}/contenido`)) : actual === base);
  return (
    <>
      <nav aria-label="Secciones de tu evento" className="print:hidden hidden md:flex gap-1 border-b border-white/10 mb-6">
        {SECCIONES.map((s) => (
          <Link key={s.ruta || "r"} href={s.ruta ? `${base}/${s.ruta}` : base} aria-current={activa(s.ruta) ? "page" : undefined}
            className={`inline-flex items-center gap-2 min-h-11 px-4 text-sm border-b-2 ${activa(s.ruta) ? "border-[#D4AF37] text-white font-semibold" : "border-transparent text-white/50 hover:text-white"}`}>
            <s.icono className="w-4 h-4" aria-hidden /> {s.etiqueta}
          </Link>
        ))}
      </nav>
      <nav aria-label="Secciones de tu evento" className="print:hidden md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#0D0D0F]/95 backdrop-blur border-t border-white/10 pb-[env(safe-area-inset-bottom)]">
        <ul className="grid grid-cols-5 max-w-lg mx-auto">
          {SECCIONES.map((s) => (
            <li key={s.ruta || "r"}>
              <Link href={s.ruta ? `${base}/${s.ruta}` : base} aria-current={activa(s.ruta) ? "page" : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-14 text-[11px] ${activa(s.ruta) ? "text-[#D4AF37] font-semibold" : "text-white/50"}`}>
                <s.icono className="w-5 h-5" aria-hidden /> {s.etiqueta}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
