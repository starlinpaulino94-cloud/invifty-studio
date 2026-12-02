import Link from "next/link";
import { SelectorPlan } from "./SelectorEvento";
import { CATALOGO, TIPOS_EVENTO } from "@/lib/planes";
import type { Plan, TipoEvento } from "@/lib/tipos";

/**
 * La barra de arriba de un modelo en vivo: volver al catálogo, qué se está
 * viendo y el cambio de plan. Va por ENCIMA del sobre de apertura (z-200):
 * el cliente puede cambiar de plan sin abrirlo primero.
 */
export default function BarraDeModelo({
  nombre, base, evento, plan,
}: { nombre: string; base: string; evento: TipoEvento; plan: Plan }) {
  return (
    <header className="sticky top-0 z-[200] bg-white/95 backdrop-blur border-b border-gray-200 font-sans">
      <div className="max-w-5xl mx-auto px-5 py-2.5 flex flex-wrap items-center gap-x-5 gap-y-2">
        <Link href={`/modelos?evento=${evento}&plan=${plan}`} className="text-xs font-semibold text-gray-700 hover:text-gray-900">
          ← Modelos
        </Link>
        <p className="text-xs text-gray-500 min-w-0 truncate">
          <span className="font-semibold text-gray-900">{nombre}</span> · Ejemplo: {TIPOS_EVENTO[evento]} · Plan{" "}
          {CATALOGO[plan].nombre}
        </p>
        <div className="ml-auto min-w-0 max-w-full">
          <SelectorPlan base={base} evento={evento} plan={plan} />
        </div>
      </div>
    </header>
  );
}
