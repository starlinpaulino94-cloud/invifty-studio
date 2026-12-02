import Link from "next/link";
import type { Metadata } from "next";
import { PALETAS, TIPOGRAFIAS } from "@/config/diseno";
import { esTipoDeEvento, modelosParaEvento } from "@/config/modelos";
import { SelectorEvento, SelectorPlan, hrefModelos } from "@/components/modelos/SelectorEvento";
import { CATALOGO, ORDEN_PLANES, TIPOS_EVENTO } from "@/lib/planes";
import { contratoDePedido } from "@/lib/capacidades";
import { seccionesDelPedido } from "@/lib/secciones";
import { plantillasPublicas } from "@/lib/plantillas-publicas";
import type { Plan, TipoEvento } from "@/lib/tipos";

export const metadata: Metadata = {
  title: "Modelos de invitación — Invifty",
  description: "Elige el diseño de tu invitación digital y mira cómo se vería con cada plan.",
  // Se manda por WhatsApp a quien lo pidió: no es para buscadores.
  robots: { index: false, follow: false },
};

/**
 * CATÁLOGO PÚBLICO DE MODELOS
 * ============================
 * Lo que se le manda al cliente para que vea opciones. Público a propósito
 * (sin sesión) y SIN datos reales: todo es ejemplo. Cada combinación de
 * evento y plan es una dirección que se puede compartir.
 */
export default async function PaginaModelos({
  searchParams,
}: {
  searchParams: Promise<{ evento?: string; plan?: string }>;
}) {
  const q = await searchParams;
  const evento: TipoEvento = esTipoDeEvento(q.evento) ? q.evento : "boda";
  const plan: Plan = (ORDEN_PLANES as string[]).includes(q.plan ?? "") ? (q.plan as Plan) : "popular";

  const modelos = modelosParaEvento(evento);
  // Diseños a medida que el equipo aprobó para este tipo de evento.
  const aMedida = await plantillasPublicas(evento);
  const incluidas = seccionesDelPedido(contratoDePedido({ plan })).map((s) => s.nombre);

  return (
    <main className="min-h-dvh bg-[#FAF8F4] text-gray-900">
      <div className="max-w-5xl mx-auto px-5 py-10 sm:py-14 space-y-8">
        <h1 className="font-serif text-3xl sm:text-4xl">Modelos de invitación</h1>

        <div className="space-y-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-gray-400 font-semibold mb-2">Tipo de evento</p>
            <SelectorEvento base="/modelos" evento={evento} plan={plan} />
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-gray-400 font-semibold mb-2">Plan</p>
            <SelectorPlan base="/modelos" evento={evento} plan={plan} />
          </div>
        </div>

        <section aria-labelledby="incluye" className="bg-white border border-gray-100 rounded-2xl p-5 sm:p-6 shadow-sm">
          <h2 id="incluye" className="font-serif text-xl">
            El plan {CATALOGO[plan].nombre} incluye
          </h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {incluidas.map((nombre) => (
              <li key={nombre} className="text-xs bg-[#FBF6E6] text-[#7A5F14] rounded-full px-3 py-1.5">
                {nombre}
              </li>
            ))}
          </ul>
        </section>

        <section aria-label={`Diseños para ${TIPOS_EVENTO[evento]}`}>
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {modelos.map((m) => {
              const pal = PALETAS[m.paletaSugerida];
              const tip = TIPOGRAFIAS[m.tipografiaSugerida];
              return (
                <li key={m.id}>
                  <Link
                    href={`/modelos/${m.id}?evento=${evento}&plan=${plan}`}
                    className="block bg-white border border-gray-100 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow"
                  >
                    <div className="h-36 flex flex-col items-center justify-center gap-1" style={{ backgroundColor: pal.fondo, color: pal.texto }}>
                      <span className="text-3xl leading-none" style={{ fontFamily: tip.display }}>
                        Aa
                      </span>
                      <span className="flex gap-1.5 mt-1">
                        {[pal.fondo, pal.acento, pal.tarjeta].map((c, i) => (
                          <span key={i} className="w-4 h-4 rounded-full border border-white/40" style={{ backgroundColor: c }} />
                        ))}
                      </span>
                    </div>
                    <div className="p-4">
                      <p className="font-semibold">{m.nombre}</p>
                      <p className="text-xs text-gray-500 mt-1 leading-snug">{m.descripcion}</p>
                      <p className="text-xs font-semibold text-[#8A6D1F] mt-3">Ver modelo →</p>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        {aMedida.length > 0 && (
          <section aria-label="Diseños a medida">
            <h2 className="font-serif text-xl mb-4">Diseños a medida</h2>
            <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {aMedida.map((m) => (
                <li key={m.id}>
                  <Link
                    href={`/modelos/a/${m.id}?evento=${evento}&plan=${plan}`}
                    className="block bg-white border border-gray-100 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow"
                  >
                    <div className="h-28 flex items-center justify-center gap-2 bg-gray-50">
                      {m.colores.map((c, i) => (
                        <span key={i} className="w-7 h-7 rounded-full border border-white shadow-sm" style={{ backgroundColor: c }} />
                      ))}
                    </div>
                    <div className="p-4">
                      <p className="font-semibold">{m.nombre}</p>
                      {m.descripcion && <p className="text-xs text-gray-500 mt-1 leading-snug">{m.descripcion}</p>}
                      <p className="text-xs font-semibold text-[#8A6D1F] mt-3">Ver modelo →</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="text-[11px] text-gray-400">
          Los nombres, lugares y fotos son de ejemplo. Tu invitación llevará tus datos y tus fotos.{" "}
          <Link href={hrefModelos("/modelos", evento, plan)} className="underline">
            Enlace a esta selección
          </Link>
        </p>
      </div>
    </main>
  );
}
