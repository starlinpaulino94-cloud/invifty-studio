"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { House, ListChecks, Plus, Ticket, Ellipsis, TrendingUp, Link2, Wallet, Bell, CircleHelp, X } from "lucide-react";

type Seccion = { ruta: string; etiqueta: string; icono: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }> };

export const SECCIONES: readonly Seccion[] = [
  { ruta: "", etiqueta: "Resumen", icono: House },
  { ruta: "nueva-venta", etiqueta: "Nueva venta", icono: Plus },
  { ruta: "invitaciones", etiqueta: "Invitaciones", icono: ListChecks },
  { ruta: "cupos", etiqueta: "Cupos", icono: Ticket },
  { ruta: "ganancias", etiqueta: "Ganancias", icono: TrendingUp },
  { ruta: "enlace", etiqueta: "Mi enlace", icono: Link2 },
  { ruta: "cuenta", etiqueta: "Estado de cuenta", icono: Wallet },
  { ruta: "avisos", etiqueta: "Avisos", icono: Bell },
  { ruta: "ayuda", etiqueta: "Ayuda", icono: CircleHelp },
];

/** Lo que va en la barra de abajo en el celular; el resto vive en «Más». */
const DE_LA_BARRA = ["", "invitaciones", "nueva-venta", "cupos"];

/**
 * EL MENÚ DEL PORTAL
 * ===================
 * En el celular (donde la agencia lleva el control): una barra FIJA ABAJO, al alcance del pulgar, con
 * lo que más se usa — Resumen, Invitaciones, «+» para vender, Cupos — y un «Más» que abre el resto.
 * En pantallas grandes: la fila de pestañas de arriba con todo a la vista. Cada toque mide al menos
 * 44 px y la barra respeta la zona segura del teléfono (la rayita de abajo del iPhone).
 */
export default function MenuAgencia({ base }: { base: string }) {
  const actual = usePathname();
  // La hoja «Más» está abierta solo en la página donde se abrió: al navegar se cierra sola (sin efectos).
  const [abiertaEn, setAbiertaEn] = useState<string | null>(null);
  const mas = abiertaEn === actual;
  const setMas = (abrir: boolean | ((v: boolean) => boolean)) => setAbiertaEn((previo) => ((typeof abrir === "function" ? abrir(previo === actual) : abrir) ? actual : null));

  const hrefDe = (s: Seccion) => (s.ruta ? `${base}/${s.ruta}` : base);
  const activa = (s: Seccion) => {
    const href = hrefDe(s);
    return s.ruta ? actual === href || actual.startsWith(`${href}/`) : actual === base;
  };
  const dentroDeMas = SECCIONES.filter((s) => !DE_LA_BARRA.includes(s.ruta));
  const masActivo = dentroDeMas.some(activa);

  // Con Escape también se cierra.
  useEffect(() => {
    if (!mas) return;
    const alTeclear = (e: KeyboardEvent) => e.key === "Escape" && setMas(false);
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [mas]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      {/* PC y tablet: pestañas arriba */}
      <nav aria-label="Secciones del portal" className="print:hidden hidden md:block border-b border-gray-200 bg-white">
        <ul className="flex gap-1 px-5 max-w-5xl mx-auto overflow-x-auto">
          {SECCIONES.map((s) => (
            <li key={s.ruta || "resumen"}>
              <Link
                href={hrefDe(s)}
                aria-current={activa(s) ? "page" : undefined}
                className={`inline-flex items-center min-h-11 px-3 text-sm whitespace-nowrap border-b-2 transition-colors ${
                  activa(s) ? "border-[#D4AF37] text-gray-900 font-semibold" : "border-transparent text-gray-500 hover:text-gray-900"
                }`}
              >
                {s.etiqueta}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {/* Celular: barra fija abajo */}
      <nav aria-label="Secciones del portal" className="print:hidden md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-gray-200 pb-[env(safe-area-inset-bottom)]">
        <ul className="grid grid-cols-5 max-w-lg mx-auto">
          {DE_LA_BARRA.map((ruta) => {
            const s = SECCIONES.find((x) => x.ruta === ruta)!;
            const Icono = s.icono;
            const esVenta = ruta === "nueva-venta";
            return (
              <li key={ruta || "resumen"} className="flex justify-center">
                <Link
                  href={hrefDe(s)}
                  aria-current={activa(s) ? "page" : undefined}
                  aria-label={s.etiqueta}
                  className={`flex flex-col items-center justify-center gap-0.5 min-h-14 w-full text-[11px] ${activa(s) ? "text-gray-900 font-semibold" : "text-gray-500"}`}
                >
                  {esVenta ? (
                    <span className="-mt-5 flex items-center justify-center w-12 h-12 rounded-full bg-[#0D0D0F] text-[#D4AF37] shadow-lg ring-4 ring-white"><Icono className="w-6 h-6" aria-hidden /></span>
                  ) : (
                    <Icono className={`w-5 h-5 ${activa(s) ? "text-[#B8962E]" : ""}`} aria-hidden />
                  )}
                  <span className={esVenta ? "-mt-0.5" : ""}>{esVenta ? "Vender" : s.etiqueta}</span>
                </Link>
              </li>
            );
          })}
          <li className="flex justify-center">
            <button
              type="button"
              onClick={() => setMas((v) => !v)}
              aria-expanded={mas}
              aria-controls="hoja-mas"
              className={`flex flex-col items-center justify-center gap-0.5 min-h-14 w-full text-[11px] ${masActivo || mas ? "text-gray-900 font-semibold" : "text-gray-500"}`}
            >
              <Ellipsis className={`w-5 h-5 ${masActivo ? "text-[#B8962E]" : ""}`} aria-hidden />
              <span>Más</span>
            </button>
          </li>
        </ul>
      </nav>

      {mas && (
        <div className="print:hidden md:hidden fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label="Más secciones">
          <button type="button" aria-label="Cerrar" className="absolute inset-0 bg-black/40" onClick={() => setMas(false)} />
          <div id="hoja-mas" className="absolute bottom-0 inset-x-0 bg-white rounded-t-3xl shadow-2xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] max-w-lg mx-auto">
            <div className="flex items-center justify-between mb-2">
              <p className="font-serif text-lg text-gray-900 px-1">Más</p>
              <button type="button" onClick={() => setMas(false)} aria-label="Cerrar" className="min-h-11 min-w-11 inline-flex items-center justify-center text-gray-500"><X className="w-5 h-5" aria-hidden /></button>
            </div>
            <ul className="space-y-1">
              {dentroDeMas.map((s) => {
                const Icono = s.icono;
                return (
                  <li key={s.ruta}>
                    <Link
                      href={hrefDe(s)}
                      aria-current={activa(s) ? "page" : undefined}
                      className={`flex items-center gap-3 min-h-12 px-3 rounded-xl text-[15px] ${activa(s) ? "bg-[#FBF6E6] text-gray-900 font-semibold" : "text-gray-700 active:bg-gray-100"}`}
                    >
                      <Icono className="w-5 h-5 text-[#B8962E]" aria-hidden /> {s.etiqueta}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
