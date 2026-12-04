import Link from "next/link";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { ahoraEnMs } from "@/lib/agencias";
import { ETAPAS, conversiones, normalizarFila, porAgencia, porCanal, nombreDeCanal, type FilaEmbudo } from "@/lib/embudo";

export const dynamic = "force-dynamic";

const PERIODOS = [7, 30, 90, 365];

const pct = (v: number | null) => (v === null ? "—" : `${v} %`);

function Tabla({ titulo, filas, etiqueta }: { titulo: string; filas: FilaEmbudo[]; etiqueta: (f: FilaEmbudo) => string }) {
  return (
    <section className="space-y-2">
      <h2 className="font-serif text-lg text-gray-900">{titulo}</h2>
      <div className="bg-white border border-gray-100 rounded-2xl shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-[11px] uppercase tracking-wide text-gray-400 text-right">
              <th className="text-left font-semibold px-4 py-3">&nbsp;</th>
              {ETAPAS.map((e) => (
                <th key={e.id} className="font-semibold px-3 py-3 whitespace-nowrap">{e.nombre}</th>
              ))}
              <th className="font-semibold px-3 py-3 whitespace-nowrap">Pedido → pagó</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {filas.length === 0 && (
              <tr><td colSpan={ETAPAS.length + 2} className="px-4 py-6 text-center text-xs text-gray-400">Sin datos en este periodo.</td></tr>
            )}
            {filas.map((f) => (
              <tr key={`${f.canal}-${f.agenciaId ?? ""}`} className="text-right">
                <td className="text-left px-4 py-3 font-semibold text-gray-900 whitespace-nowrap">{etiqueta(f)}</td>
                {ETAPAS.map((e) => (
                  <td key={e.id} className="px-3 py-3 tabular-nums text-gray-700">{f[e.id]}</td>
                ))}
                <td className="px-3 py-3 tabular-nums text-gray-500">{pct(conversiones(f).pagar)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/**
 * EMBUDO POR CANAL (versión de comprobación)
 * ===========================================
 * Tabla sencilla para comprobar que el embudo es confiable ANTES de construir
 * los reportes bonitos encima (Fase 4). Los dos tramos vienen de fuentes
 * distintas: el espacio (visitas rastreadas) y la venta (pedidos y pagos).
 */
export default async function Embudo({ searchParams }: { searchParams: Promise<{ dias?: string }> }) {
  const { dias: diasTexto } = await searchParams;
  const dias = PERIODOS.includes(Number(diasTexto)) ? Number(diasTexto) : 30;

  const supabase = await crearClienteServidor();
  const ahora = ahoraEnMs();
  const { data, error } = await supabase.rpc("embudo_canales", {
    p_desde: new Date(ahora - dias * 86_400_000).toISOString(),
    p_hasta: new Date(ahora + 60_000).toISOString(),
  });

  if (error) {
    return (
      <div className="max-w-2xl space-y-3">
        <h1 className="font-serif text-3xl text-gray-900">Embudo por canal</h1>
        <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
          Faltan las migraciones <code>20261208090000_canal-de-origen</code> y <code>20261209090000_visitas-espacio-y-embudo</code> en Supabase.
        </p>
      </div>
    );
  }

  const filas = ((data ?? []) as unknown[]).map(normalizarFila);
  const { data: agencias } = await supabase.from("agencias").select("id, nombre");
  const nombres = new Map(((agencias ?? []) as { id: string; nombre: string }[]).map((a) => [a.id, a.nombre]));

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-serif text-3xl text-gray-900">Embudo por canal</h1>
          <p className="text-sm text-gray-500 mt-1">
            Últimos {dias} días. «Visitas» son dispositivos por día (no se puede seguir a nadie de un día a otro).
          </p>
        </div>
        <nav className="flex gap-1.5" aria-label="Periodo">
          {PERIODOS.map((d) => (
            <Link
              key={d}
              href={`/panel/canales/embudo?dias=${d}`}
              className={`text-xs px-3 py-1.5 rounded-full border ${d === dias ? "border-gray-900 font-semibold text-gray-900" : "border-gray-200 text-gray-500 hover:border-gray-400"}`}
            >
              {d} días
            </Link>
          ))}
        </nav>
      </div>

      <Tabla titulo="Por canal" filas={porCanal(filas)} etiqueta={(f) => nombreDeCanal(f.canal)} />
      <Tabla titulo="Por agencia" filas={porAgencia(filas)} etiqueta={(f) => nombres.get(f.agenciaId ?? "") ?? "Agencia"} />

      <p className="text-[11px] text-gray-400 max-w-2xl leading-relaxed">
        Las visitas, plantillas y elecciones solo existen para quien entró por el espacio de plantillas. La web, los
        pedidos que arma el equipo y los navegadores que bloquean el conteo aparecen solo en las columnas de la venta.
        «Pagaron» incluye a quien ya recibió su entrega.
      </p>
    </div>
  );
}
