import Link from "next/link";
import { CATALOGO, ORDEN_PLANES, ORDEN_TIPOS_EVENTO, TIPOS_EVENTO, formatoDOP } from "@/lib/planes";
import type { Plan, TipoEvento } from "@/lib/tipos";

/**
 * Los dos selectores del catálogo público: tipo de evento y plan. Son
 * enlaces normales (sin JavaScript): el catálogo se manda por WhatsApp y se
 * abre en cualquier celular, y cada combinación es una dirección que se puede
 * compartir.
 */

export function hrefModelos(base: string, evento: TipoEvento, plan: Plan): string {
  return `${base}?evento=${evento}&plan=${plan}`;
}

const pildora = (activa: boolean) =>
  `shrink-0 whitespace-nowrap rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
    activa
      ? "bg-[#0D0D0F] border-[#0D0D0F] text-white"
      : "bg-white border-gray-200 text-gray-700 hover:border-gray-900"
  }`;

export function SelectorEvento({ base, evento, plan }: { base: string; evento: TipoEvento; plan: Plan }) {
  return (
    <nav aria-label="Tipo de evento" className="flex gap-2 overflow-x-auto pb-1 -mx-5 px-5">
      {ORDEN_TIPOS_EVENTO.map((t) => (
        <Link key={t} href={hrefModelos(base, t, plan)} className={pildora(t === evento)} aria-current={t === evento ? "page" : undefined}>
          {TIPOS_EVENTO[t]}
        </Link>
      ))}
    </nav>
  );
}

export function SelectorPlan({ base, evento, plan }: { base: string; evento: TipoEvento; plan: Plan }) {
  return (
    <nav aria-label="Plan" className="flex gap-2 overflow-x-auto pb-1 -mx-5 px-5">
      {ORDEN_PLANES.map((p) => (
        <Link key={p} href={hrefModelos(base, evento, p)} className={pildora(p === plan)} aria-current={p === plan ? "page" : undefined}>
          {CATALOGO[p].nombre} · {formatoDOP(CATALOGO[p].precioDOP)}
        </Link>
      ))}
    </nav>
  );
}
