import Link from "next/link";
import { Presentation } from "lucide-react";
import { estaOlvidada, ordenarDemos, resumenDeDemos, seguimientoVencido, type DemoFila } from "@/lib/demos-agencia";
import { formatoFecha } from "@/lib/planes";
import { haceTiempo } from "@/lib/tiempo";
import InsigniaEstadoDemo from "./InsigniaEstadoDemo";

/**
 * Las demos que se le han hecho a UNA agencia, en su ficha: las últimas, con
 * su estado y lo que pide atención, y la puerta al cuaderno completo.
 */
export default function DemosDeLaAgencia({
  agenciaId,
  demos,
  hoy,
  ahoraMs,
}: {
  agenciaId: string;
  demos: DemoFila[];
  hoy: string;
  ahoraMs: number;
}) {
  const resumen = resumenDeDemos(demos, hoy, ahoraMs);
  const ordenadas = ordenarDemos(demos).slice(0, 5);
  return (
    <section aria-label="Demos a esta agencia" className="bg-white border border-gray-100 rounded-2xl shadow-sm p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-serif text-lg text-gray-900 flex items-center gap-2">
          <Presentation className="w-4 h-4 text-[#D4AF37]" /> Demos a esta agencia
        </h2>
        <Link href={`/panel/demos-agencia?agencia=${agenciaId}`} className="text-xs font-semibold text-[#8a6d12] hover:underline">
          {demos.length ? "Ver todas y registrar otra" : "Registrar la primera"}
        </Link>
      </div>
      {demos.length === 0 ? (
        <p className="text-xs text-gray-400">Todavía no se le ha hecho ninguna demo.</p>
      ) : (
        <>
          <p className="text-xs text-gray-500">
            {demos.length} {demos.length === 1 ? "demo" : "demos"} · {resumen.abiertas} abiertas · {resumen.ganadas} ganadas · {resumen.perdidas} perdidas
            {resumen.vencidas > 0 && <span className="text-red-600 font-semibold"> · {resumen.vencidas} con seguimiento vencido</span>}
          </p>
          <ul className="divide-y divide-gray-50">
            {ordenadas.map((d) => (
              <li key={d.id}>
                <Link href={`/panel/demos-agencia/${d.id}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 hover:bg-gray-50/60 -mx-2 px-2 rounded-lg">
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-gray-900 truncate">{d.titulo}</span>
                    <span className="block text-[11px] text-gray-400">
                      {d.enviada_en ? `Enviada el ${formatoFecha(d.enviada_en)}` : "Sin enviar"} · movida {haceTiempo(d.estado_cambiado_en)}
                      {seguimientoVencido(d, hoy) && <span className="text-red-600 font-semibold"> · tocaba escribirle</span>}
                      {estaOlvidada(d, ahoraMs) && <span className="text-orange-700 font-semibold"> · nadie la mueve</span>}
                    </span>
                  </span>
                  <InsigniaEstadoDemo estado={d.estado} />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
