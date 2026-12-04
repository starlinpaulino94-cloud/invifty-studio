import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { ahoraEnMs } from "@/lib/agencias";
import { NOMBRE_CANAL, esCanal } from "@/lib/canales";
import { gananciasPorCanal } from "@/lib/ganancias";
import { cargarDatosDeReporte } from "@/lib/cargar-reporte";
import { describirPeriodo, resolverPeriodo } from "@/lib/periodos";
import { contarPor, leadsPorFuente, porCampana, tendenciaMensual } from "@/lib/reporte-canales";
import { formatoDOP, formatoFecha, PLANES, TIPOS_EVENTO, nombreEstado } from "@/lib/planes";
import { PLANTILLAS } from "@/config/plantillas";
import SelectorPeriodo from "@/components/panel/SelectorPeriodo";
import InsigniaCanal from "@/components/panel/InsigniaCanal";
import type { EstadoPedido, Plan, TipoEvento } from "@/lib/tipos";

export const dynamic = "force-dynamic";

const TOPE_PEDIDOS = 100;
const dinero = (v: number | null) => (v === null ? "—" : formatoDOP(v));

function Lista({ titulo, filas, nombre }: { titulo: string; filas: { clave: string; cuenta: number }[]; nombre: (c: string) => string }) {
  return (
    <div className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm">
      <h3 className="text-[11px] uppercase tracking-wide text-gray-400 font-semibold mb-3">{titulo}</h3>
      {filas.length === 0 ? <p className="text-xs text-gray-400">Sin datos.</p> : (
        <ul className="space-y-1.5 text-sm">
          {filas.map((f) => <li key={f.clave} className="flex justify-between"><span className="text-gray-700">{nombre(f.clave)}</span><strong className="tabular-nums">{f.cuenta}</strong></li>)}
        </ul>
      )}
    </div>
  );
}

/**
 * DETALLE DE UN CANAL
 * ====================
 * Tendencia de 12 meses, los números del periodo, qué se compra más y, al
 * final, la lista de pedidos que componen el ingreso: cualquier número de
 * esta pantalla se puede auditar hasta el pedido.
 */
export default async function DetalleDeCanal({
  params,
  searchParams,
}: {
  params: Promise<{ canal: string }>;
  searchParams: Promise<{ periodo?: string; desde?: string; hasta?: string }>;
}) {
  const { canal } = await params;
  if (!esCanal(canal)) notFound();
  const q = await searchParams;
  const ahora = ahoraEnMs();
  const periodo = resolverPeriodo(q.periodo, ahora, { desde: q.desde, hasta: q.hasta });

  const supabase = await crearClienteServidor();
  const datos = await cargarDatosDeReporte(supabase);
  if (datos.sinMigracionCanal) {
    return (
      <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 max-w-2xl">
        Falta correr la migración <code>20261208090000_canal-de-origen</code> en Supabase.
      </p>
    );
  }

  const base = { pedidos: datos.pedidos, pagos: datos.pagos, gastos: datos.gastos };
  const fila = gananciasPorCanal({ ...base, desde: periodo.desde, hasta: periodo.hasta }).filas.find((f) => f.canal === canal)!;
  const tendencia = tendenciaMensual(base, canal, ahora, 12);
  const maximo = Math.max(...tendencia.map((t) => Math.max(t.ingreso, t.costo, 0)), 1);

  // Los pedidos del canal y lo que cada uno aportó en el periodo.
  const delCanal = datos.pedidos.filter((p) => (p.canal ?? "sin_clasificar") === canal);
  const enPeriodo = (iso: string) => { const t = new Date(iso).getTime(); return t >= periodo.desde.getTime() && t < periodo.hasta.getTime(); };
  const aportes = new Map<string, number>();
  const idsDelCanal = new Set(delCanal.map((p) => p.id));
  for (const pg of datos.pagos) {
    if (pg.anuladoEn || !idsDelCanal.has(pg.pedidoId) || !enPeriodo(pg.fecha)) continue;
    aportes.set(pg.pedidoId, (aportes.get(pg.pedidoId) ?? 0) + (pg.tipo === "reembolso" ? -1 : 1) * pg.monto);
  }
  const compuestos = delCanal
    .filter((p) => aportes.has(p.id))
    .map((p) => ({ p, aporte: Math.round((aportes.get(p.id) ?? 0) * 100) / 100 }))
    .sort((a, b) => b.aporte - a.aporte)
    .slice(0, TOPE_PEDIDOS);
  const ids = compuestos.map((c) => c.p.id);
  const { data: nombresData } = ids.length ? await supabase.from("pedidos").select("id, clientes(nombre)").in("id", ids) : { data: [] };
  const nombreDe = new Map(((nombresData ?? []) as unknown as { id: string; clientes: { nombre: string } | null }[]).map((x) => [x.id, x.clientes?.nombre ?? "—"]));

  const nuevos = delCanal.filter((p) => enPeriodo(p.creadoEn));
  const plantillaNombre = (id: string) => PLANTILLAS.find((x) => x.id === id)?.nombre ?? "Plantilla a medida";
  const campanas = canal === "anuncio" ? porCampana({ pedidos: datos.pedidos, pagos: datos.pagos, gastos: datos.gastos, desde: periodo.desde, hasta: periodo.hasta }) : [];
  const fuentes = canal === "web" ? leadsPorFuente(datos.leads, periodo.desde, periodo.hasta) : [];

  return (
    <div className="space-y-6">
      <Link href={`/panel/canales?periodo=${periodo.id}`} className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-900">
        <ArrowLeft className="w-3.5 h-3.5" /> Todos los canales
      </Link>
      <div>
        <h1 className="font-serif text-3xl text-gray-900">{NOMBRE_CANAL[canal]}</h1>
        <p className="text-sm text-gray-500 mt-1">{describirPeriodo(periodo)}. Ganancia antes de producción.</p>
      </div>
      <SelectorPeriodo base={`/panel/canales/${canal}`} actual={periodo.id} parametros={{}} desde={q.desde} hasta={q.hasta} />

      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
        {[
          ["Ingreso neto", formatoDOP(fila.ingreso)], ["Costo", formatoDOP(fila.costo)], ["Ganancia*", formatoDOP(fila.ganancia)], ["Clientes nuevos", String(fila.clientesNuevos)],
          ["Ticket promedio", dinero(fila.ticketPromedio)], ["CAC", dinero(fila.cac)], ["ROAS", fila.roas === null ? "—" : `${fila.roas}×`], ["Ciclo de venta", fila.cicloDias === null ? "—" : `${fila.cicloDias} días`],
          ["Pedidos pagados", String(fila.pedidosPagados)], ["Recompradores", String(fila.recompradores)], ["Reembolsos", formatoDOP(fila.reembolsos)], ["ROI", fila.roi === null ? "—" : String(fila.roi)],
        ].map(([t, v]) => (
          <div key={t} className="bg-white border border-gray-100 rounded-xl p-4 shadow-sm"><dt className="text-[11px] text-gray-400">{t}</dt><dd className="text-lg font-bold text-gray-900 tabular-nums mt-0.5">{v}</dd></div>
        ))}
      </dl>

      <section className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm" aria-label="Tendencia de 12 meses">
        <h2 className="font-serif text-lg text-gray-900 mb-1">Últimos 12 meses</h2>
        <p className="text-[11px] text-gray-400 mb-4">Barra dorada: ingreso neto · barra gris: costo · el número es la ganancia del mes.</p>
        <ul className="flex items-end gap-1.5 h-40">
          {tendencia.map((t) => (
            <li key={t.mes} className="flex-1 flex flex-col items-center justify-end h-full min-w-0" title={`${t.mes}: ingreso ${formatoDOP(t.ingreso)}, costo ${formatoDOP(t.costo)}, ganancia ${formatoDOP(t.ganancia)}`}>
              <span className={`text-[9px] tabular-nums ${t.ganancia < 0 ? "text-red-600" : "text-gray-500"}`}>{Math.round(t.ganancia / 1000)}k</span>
              <div className="w-full flex items-end gap-0.5 flex-1">
                <div className="flex-1 bg-gradient-to-t from-[#D4AF37] to-[#F2D06B] rounded-t" style={{ height: `${Math.max(0, (t.ingreso / maximo) * 100)}%` }} />
                <div className="flex-1 bg-gray-300 rounded-t" style={{ height: `${Math.max(0, (t.costo / maximo) * 100)}%` }} />
              </div>
              <span className="text-[9px] text-gray-400 mt-1">{t.mes.slice(5)}</span>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid md:grid-cols-3 gap-4">
        <Lista titulo="Planes más pedidos" filas={contarPor(nuevos, (p) => p.plan)} nombre={(c) => PLANES[c as Plan]?.nombre ?? c} />
        <Lista titulo="Eventos más pedidos" filas={contarPor(nuevos, (p) => p.tipoEvento)} nombre={(c) => TIPOS_EVENTO[c as TipoEvento] ?? c} />
        <Lista titulo="Plantillas más elegidas" filas={contarPor(nuevos, (p) => p.plantillaElegida)} nombre={plantillaNombre} />
      </div>

      {canal === "anuncio" && (
        <section className="bg-white border border-gray-100 rounded-2xl shadow-sm overflow-x-auto">
          <h2 className="font-serif text-lg text-gray-900 px-5 pt-5">Por campaña</h2>
          <table className="w-full text-sm mt-3">
            <thead><tr className="text-[11px] uppercase tracking-wide text-gray-400 text-right"><th className="text-left px-5 py-2">Campaña</th><th className="px-3 py-2">Gasto</th><th className="px-3 py-2">Pedidos</th><th className="px-3 py-2">Pagaron</th><th className="px-3 py-2">Ingreso</th><th className="px-3 py-2">CAC</th><th className="px-3 py-2">ROAS</th></tr></thead>
            <tbody className="divide-y divide-gray-50">
              {campanas.length === 0 && <tr><td colSpan={7} className="px-5 py-6 text-center text-xs text-gray-400">Sin campañas en este periodo. <Link href="/panel/canales/gastos" className="underline">Carga el gasto</Link> y usa enlaces con UTM.</td></tr>}
              {campanas.map((c) => (
                <tr key={c.campana} className="text-right tabular-nums"><td className="text-left px-5 py-2.5 font-semibold text-gray-900">{c.campana}</td><td className="px-3 py-2.5">{formatoDOP(c.gasto)}</td><td className="px-3 py-2.5">{c.pedidos}</td><td className="px-3 py-2.5">{c.pagados}</td><td className="px-3 py-2.5">{formatoDOP(c.ingreso)}</td><td className="px-3 py-2.5">{dinero(c.cac)}</td><td className="px-3 py-2.5">{c.roas === null ? "—" : `${c.roas}×`}</td></tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {canal === "web" && (
        <section className="bg-white border border-gray-100 rounded-2xl shadow-sm overflow-x-auto">
          <h2 className="font-serif text-lg text-gray-900 px-5 pt-5">Leads por fuente</h2>
          <table className="w-full text-sm mt-3">
            <thead><tr className="text-[11px] uppercase tracking-wide text-gray-400 text-right"><th className="text-left px-5 py-2">Fuente</th><th className="px-3 py-2">Leads</th><th className="px-3 py-2">Llegaron a cliente</th><th className="px-3 py-2">Conversión</th></tr></thead>
            <tbody className="divide-y divide-gray-50">
              {fuentes.length === 0 && <tr><td colSpan={4} className="px-5 py-6 text-center text-xs text-gray-400">Sin leads en este periodo.</td></tr>}
              {fuentes.map((f) => <tr key={f.fuente} className="text-right tabular-nums"><td className="text-left px-5 py-2.5 font-semibold text-gray-900">{f.fuente}</td><td className="px-3 py-2.5">{f.leads}</td><td className="px-3 py-2.5">{f.convertidos}</td><td className="px-3 py-2.5">{f.conversion === null ? "—" : `${f.conversion} %`}</td></tr>)}
            </tbody>
          </table>
        </section>
      )}

      <section className="bg-white border border-gray-100 rounded-2xl shadow-sm overflow-x-auto">
        <h2 className="font-serif text-lg text-gray-900 px-5 pt-5">Pedidos que componen el ingreso</h2>
        <p className="text-[11px] text-gray-400 px-5 mt-1">Lo que cada pedido aportó en el periodo (reembolsos restados). Suma: {formatoDOP(compuestos.reduce((s, c) => s + c.aporte, 0))}{compuestos.length === TOPE_PEDIDOS ? ` · se muestran los ${TOPE_PEDIDOS} mayores` : ""}.</p>
        <table className="w-full text-sm mt-3">
          <thead><tr className="text-[11px] uppercase tracking-wide text-gray-400 text-left"><th className="px-5 py-2">Cliente</th><th className="px-3 py-2">Creado</th><th className="px-3 py-2">Estado</th><th className="px-3 py-2">Canal</th><th className="px-3 py-2 text-right">Aportó</th></tr></thead>
          <tbody className="divide-y divide-gray-50">
            {compuestos.length === 0 && <tr><td colSpan={5} className="px-5 py-6 text-center text-xs text-gray-400">Ningún pedido de este canal cobró en el periodo.</td></tr>}
            {compuestos.map(({ p, aporte }) => (
              <tr key={p.id}>
                <td className="px-5 py-2.5"><Link href={`/panel/pedidos/${p.id}`} className="font-semibold text-gray-900 hover:underline">{nombreDe.get(p.id) ?? "—"}</Link></td>
                <td className="px-3 py-2.5 text-gray-500">{formatoFecha(p.creadoEn)}</td>
                <td className="px-3 py-2.5 text-gray-500">{nombreEstado(p.estado as EstadoPedido)}</td>
                <td className="px-3 py-2.5"><InsigniaCanal canal={p.canal} detalle={null} compacta />{p.canalCorregido && <span className="ml-1 text-[10px] text-gray-400">corregido</span>}</td>
                <td className={`px-3 py-2.5 text-right tabular-nums font-semibold ${aporte < 0 ? "text-red-600" : ""}`}>{formatoDOP(aporte)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <p className="text-[11px] text-gray-400">* Ganancia antes de producción. Definiciones en <code>docs/canales-y-metricas.md</code>.</p>
    </div>
  );
}
