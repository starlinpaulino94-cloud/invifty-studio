"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export const SECCIONES = [
  { ruta: "", etiqueta: "Resumen" },
  { ruta: "nueva-venta", etiqueta: "Nueva venta" },
  { ruta: "invitaciones", etiqueta: "Invitaciones" },
  { ruta: "cupos", etiqueta: "Cupos" },
  { ruta: "ganancias", etiqueta: "Ganancias" },
  { ruta: "enlace", etiqueta: "Mi enlace" },
  { ruta: "cuenta", etiqueta: "Estado de cuenta" },
  { ruta: "avisos", etiqueta: "Avisos" },
  { ruta: "ayuda", etiqueta: "Ayuda" },
] as const;

/**
 * El menú del portal: una fila que se desliza con el dedo en el celular (390 px
 * sin desbordar la página) y se ve completa en pantallas grandes. Cada enlace
 * mide al menos 44 px de alto: se toca bien con el pulgar.
 */
export default function MenuAgencia({ base }: { base: string }) {
  const actual = usePathname();
  return (
    <nav aria-label="Secciones del portal" className="print:hidden overflow-x-auto border-b border-gray-200 bg-white">
      <ul className="flex gap-1 px-3 sm:px-5 min-w-max max-w-5xl mx-auto">
        {SECCIONES.map((s) => {
          const href = s.ruta ? `${base}/${s.ruta}` : base;
          const activo = s.ruta ? actual === href || actual.startsWith(`${href}/`) : actual === base;
          return (
            <li key={s.ruta || "resumen"}>
              <Link
                href={href}
                aria-current={activo ? "page" : undefined}
                className={`inline-flex items-center min-h-11 px-3 text-sm whitespace-nowrap border-b-2 transition-colors ${
                  activo ? "border-[#D4AF37] text-gray-900 font-semibold" : "border-transparent text-gray-500 hover:text-gray-900"
                }`}
              >
                {s.etiqueta}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
