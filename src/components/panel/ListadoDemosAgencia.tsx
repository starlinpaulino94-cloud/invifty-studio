import Link from "next/link";
import { Presentation, AlertTriangle, CalendarClock, Clock, Trophy, Target, FolderOpen } from "lucide-react";
import {
  ESTADOS_DEMO, ROTULO_CANAL, ROTULO_ESTADO, estaOlvidada, filtrarDemos, ordenarDemos, resumenDeDemos,
  resumenPorAgencia, seguimientoDeHoy, seguimientoVencido, type DemoFila,
} from "@/lib/demos-agencia";
import { formatoFecha, TIPOS_EVENTO } from "@/lib/planes";
import { haceTiempo } from "@/lib/tiempo";
import { FormularioDemo } from "./FormulariosDemosAgencia";
import InsigniaEstadoDemo from "./InsigniaEstadoDemo";
import type { TipoEvento } from "@/lib/tipos";

/**
 * DEMOS A AGENCIAS — el cuaderno de control
 * ==========================================
 * Todas las demos que se le hacen a las agencias, cada una con su estado, su
 * seguimiento y su bitácora. Lo primero que se ve es lo que pide atención:
 * las que ya había que volver a escribir y las que nadie mueve hace días.
 */

const tarjeta = "bg-white border border-gray-100 rounded-2xl p-4 shadow-sm";

function Dato({ Icono, valor, titulo, tono }: { Icono: typeof Clock; valor: string | number; titulo: string; tono?: string }) {
  return (
    <div className={tarjeta}>
      <p className="text-[11px] font-semibold text-gray-500 flex items-center gap-1.5">
        <Icono className={`w-3.5 h-3.5 ${tono ?? "text-[#B08D2A]"}`} /> {titulo}
      </p>
      <p className={`font-serif text-2xl mt-1 ${tono ?? "text-gray-900"}`}>{valor}</p>
    </div>
  );
}

function FilaDeDemo({ d, hoy, ahoraMs }: { d: DemoFila; hoy: string; ahoraMs: number }) {
  const vencida = seguimientoVencido(d, hoy);
  const deHoy = seguimientoDeHoy(d, hoy);
  const olvidada = estaOlvidada(d, ahoraMs);
  return (
    <Link
      href={`/panel/demos-agencia/${d.id}`}
      className={`${tarjeta} flex flex-wrap items-center justify-between gap-3 hover:border-[#D4AF37]/60 transition-colors`}
    >
      <div className="min-w-0 max-w-full">
        <p className="font-semibold text-gray-900 truncate">{d.titulo}</p>
        <p className="text-xs text-gray-500 mt-0.5 truncate">
          {d.agencia}
          {d.tipo_evento && TIPOS_EVENTO[d.tipo_evento as TipoEvento] ? ` · ${TIPOS_EVENTO[d.tipo_evento as TipoEvento]}` : ""}
          {d.canal ? ` · ${ROTULO_CANAL[d.canal]}` : ""}
          {d.contacto ? ` · ${d.contacto}` : ""}
        </p>
        <p className="text-[11px] text-gray-400 mt-1">
          {d.enviada_en ? `Enviada el ${formatoFecha(d.enviada_en)}` : "Sin enviar"} · último movimiento {haceTiempo(d.estado_cambiado_en)}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 max-w-full sm:justify-end">
        {vencida && (
          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-red-50 text-red-600">
            Tocaba escribirle el {formatoFecha(d.proximo_contacto)}
          </span>
        )}
        {deHoy && <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-amber-50 text-amber-700">Escribirle hoy</span>}
        {!vencida && !deHoy && d.proximo_contacto && (d.estado === "preparando" || d.estado === "enviada" || d.estado === "vista" || d.estado === "seguimiento") && (
          <span className="text-[11px] text-gray-500">Escribirle el {formatoFecha(d.proximo_contacto)}</span>
        )}
        {olvidada && <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-orange-50 text-orange-700">Nadie la mueve</span>}
        <InsigniaEstadoDemo estado={d.estado} />
      </div>
    </Link>
  );
}

export interface FiltrosDeDemos {
  estado?: string;
  agencia?: string;
  vencidas?: string;
  q?: string;
}

export default function ListadoDemosAgencia({
  demos,
  agencias,
  plantillas,
  error,
  q,
  hoy,
  ahoraMs,
}: {
  demos: DemoFila[];
  agencias: { id: string; nombre: string }[];
  plantillas: { id: string; nombre: string }[];
  error: string | null;
  q: FiltrosDeDemos;
  hoy: string;
  ahoraMs: number;
}) {
  const resumen = resumenDeDemos(demos, hoy, ahoraMs);
  const visibles = ordenarDemos(
    filtrarDemos(
      demos,
      {
        estado: q.estado,
        agenciaId: q.agencia,
        soloVencidas: q.vencidas === "1",
        q: q.q,
      },
      hoy
    )
  );
  const hayFiltro = !!(q.estado || q.agencia || q.vencidas || q.q);
  const porAgencia = resumenPorAgencia(demos, hoy);

  const campo = "bg-white border border-gray-200 focus:border-[#D4AF37] rounded-lg px-3 py-2 text-sm text-gray-900 focus:outline-none";

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="font-serif text-3xl text-gray-900 flex items-center gap-2">
          <Presentation className="w-6 h-6 text-[#D4AF37]" /> Demos a agencias
        </h1>
        <p className="text-sm text-gray-500 mt-1">
          Cada demo que se le hace a una agencia, con su estado, su seguimiento y su historial.
        </p>
      </div>

      {error && (
        <p role="alert" className="text-xs px-4 py-3 rounded-xl flex items-start gap-2 border bg-red-50 text-red-600 border-red-200">
          <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
        </p>
      )}

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <Dato Icono={FolderOpen} valor={resumen.abiertas} titulo="Abiertas" />
        <Dato Icono={CalendarClock} valor={resumen.vencidas} titulo="Seguimiento vencido" tono={resumen.vencidas ? "text-red-600" : undefined} />
        <Dato Icono={Clock} valor={resumen.paraHoy} titulo="Escribirles hoy" tono={resumen.paraHoy ? "text-amber-700" : undefined} />
        <Dato Icono={AlertTriangle} valor={resumen.olvidadas} titulo="Nadie las mueve" tono={resumen.olvidadas ? "text-orange-700" : undefined} />
        <Dato Icono={Trophy} valor={resumen.ganadas} titulo="Ganadas" />
        <Dato Icono={Target} valor={resumen.tasaDeCierre === null ? "—" : `${resumen.tasaDeCierre} %`} titulo="Tasa de cierre" />
      </div>

      <details className="group" open={demos.length === 0 && !error}>
        <summary className="cursor-pointer text-sm font-semibold text-gray-800 bg-white border border-gray-100 rounded-2xl px-5 py-3.5 shadow-sm list-none flex items-center justify-between">
          Registrar una demo nueva
          <span className="text-xs text-[#B08D2A] group-open:hidden">Abrir</span>
          <span className="text-xs text-[#B08D2A] hidden group-open:inline">Cerrar</span>
        </summary>
        <div className="mt-3">
          <FormularioDemo agencias={agencias} plantillas={plantillas} />
        </div>
      </details>

      {porAgencia.length > 1 && (
        <div className={`${tarjeta} overflow-x-auto`}>
          <h2 className="font-serif text-lg text-gray-900 mb-3">Por agencia</h2>
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-gray-500 border-b border-gray-100">
                <th className="py-2 pr-3 font-semibold">Agencia</th>
                <th className="py-2 px-3 font-semibold text-right">Demos</th>
                <th className="py-2 px-3 font-semibold text-right">Abiertas</th>
                <th className="py-2 px-3 font-semibold text-right">Vencidas</th>
                <th className="py-2 px-3 font-semibold text-right">Ganadas</th>
                <th className="py-2 pl-3 font-semibold text-right">Perdidas</th>
              </tr>
            </thead>
            <tbody>
              {porAgencia.map((a) => (
                <tr key={a.clave} className="border-b border-gray-50 last:border-0">
                  <td className="py-2 pr-3 text-gray-900 font-semibold">
                    {a.agencia_id ? (
                      <Link href={`/panel/demos-agencia?agencia=${a.agencia_id}`} className="hover:text-[#B08D2A]">{a.agencia}</Link>
                    ) : (
                      <>{a.agencia} <span className="font-normal text-gray-400">(sin dar de alta)</span></>
                    )}
                  </td>
                  <td className="py-2 px-3 text-right">{a.demos}</td>
                  <td className="py-2 px-3 text-right">{a.abiertas}</td>
                  <td className={`py-2 px-3 text-right ${a.vencidas ? "text-red-600 font-semibold" : ""}`}>{a.vencidas}</td>
                  <td className="py-2 px-3 text-right">{a.ganadas}</td>
                  <td className="py-2 pl-3 text-right">{a.perdidas}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <form method="get" className={`${tarjeta} flex flex-wrap items-end gap-3`}>
        <div>
          <label htmlFor="f-estado" className="block text-[11px] font-semibold text-gray-600 mb-1">Estado</label>
          <select id="f-estado" name="estado" defaultValue={q.estado ?? ""} className={campo}>
            <option value="">Todas</option>
            <option value="abiertas">Abiertas</option>
            <option value="cerradas">Cerradas</option>
            {ESTADOS_DEMO.map((e) => <option key={e} value={e}>{ROTULO_ESTADO[e]}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="f-agencia" className="block text-[11px] font-semibold text-gray-600 mb-1">Agencia</label>
          <select id="f-agencia" name="agencia" defaultValue={q.agencia ?? ""} className={campo}>
            <option value="">Todas</option>
            {agencias.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
          </select>
        </div>
        <div className="flex-1 min-w-[10rem]">
          <label htmlFor="f-q" className="block text-[11px] font-semibold text-gray-600 mb-1">Buscar</label>
          <input id="f-q" name="q" defaultValue={q.q ?? ""} placeholder="Agencia, demo o contacto" className={`${campo} w-full`} />
        </div>
        <label className="flex items-center gap-2 text-xs text-gray-700 pb-2.5">
          <input type="checkbox" name="vencidas" value="1" defaultChecked={q.vencidas === "1"} className="accent-[#D4AF37]" />
          Solo seguimiento vencido
        </label>
        <button type="submit" className="text-xs font-semibold px-4 py-2.5 rounded-xl bg-[#0D0D0F] text-white hover:bg-black">Filtrar</button>
        {hayFiltro && <Link href="/panel/demos-agencia" className="text-xs text-gray-500 hover:text-gray-800 pb-2.5">Quitar filtros</Link>}
      </form>

      {visibles.length === 0 ? (
        <div className="bg-white border border-dashed border-gray-200 rounded-2xl py-14 text-center text-sm text-gray-400">
          {demos.length === 0
            ? "Todavía no hay demos registradas. Registra la primera arriba."
            : "Ninguna demo coincide con esos filtros."}
        </div>
      ) : (
        <div className="space-y-2.5">
          <p className="text-xs text-gray-500">
            {visibles.length} {visibles.length === 1 ? "demo" : "demos"}
            {hayFiltro ? ` de ${demos.length}` : ""} · primero las que piden atención
          </p>
          {visibles.map((d) => <FilaDeDemo key={d.id} d={d} hoy={hoy} ahoraMs={ahoraMs} />)}
        </div>
      )}
    </div>
  );
}
