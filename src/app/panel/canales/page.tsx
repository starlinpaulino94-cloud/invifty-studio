import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Download } from "lucide-react";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { ahoraEnMs } from "@/lib/agencias";
import { NOMBRE_CANAL, type Canal } from "@/lib/canales";
import { gananciasPorCanal, type FilaGanancia } from "@/lib/ganancias";
import { cargarDatosDeReporte, cargarEmbudo } from "@/lib/cargar-reporte";
import { describirPeriodo, periodoAnterior, resolverPeriodo, variacion } from "@/lib/periodos";
import { ordenarFilas, esColumna, type ColumnaOrden } from "@/lib/reporte-canales";
import { porCanal as embudoPorCanal, tasa } from "@/lib/embudo";
import { formatoDOP } from "@/lib/planes";
import SelectorPeriodo from "@/components/panel/SelectorPeriodo";

export const dynamic = "force-dynamic";

const dinero = (v: number | null) => (v === null ? "—" : formatoDOP(v));

function Variacion({ actual, previo }: { actual: number; previo: number }) {
  const v = variacion(actual, previo);
  if (v === null) return <span className="text-[11px] text-gray-400">sin base de comparación</span>;
  const sube = v >= 0;
  return (
    <span className={`inline-flex items-center gap-0.5 text-[11px] font-semibold ${sube ? "text-emerald-600" : "text-red-600"}`}>
      {sube ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
      {Math.abs(v)} % vs el periodo anterior
    </span>
  );
}

const COLUMNAS: { id: ColumnaOrden; titulo: string }[] = [
  { id: "canal", titulo: "Canal" }, { id: "ingreso", titulo: "Ingreso neto" }, { id: "costo", titulo: "Costo" },
  { id: "ganancia", titulo: "Ganancia*" }, { id: "clientesNuevos", titulo: "Nuevos" }, { id: "pedidosPagados", titulo: "Pagados" },
  { id: "ticketPromedio", titulo: "Ticket" }, { id: "cac", titulo: "CAC" }, { id: "roas", titulo: "ROAS" },
];

/**
 * CANALES: ¿CÓMO NOS VA EN CADA UNO?
 * ===================================
 * Una tarjeta por canal con lo que importa (clientes nuevos, ingreso, costo,
 * ganancia, visita→pago y cómo cambió), y debajo la tabla comparativa. Todos
 * los números salen de lib/ganancias.ts, las mismas funciones del cuadre: no
 * hay cuentas sueltas en esta pantalla. Definiciones: docs/canales-y-metricas.md.
 */
export default async function Canales({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string; desde?: string; hasta?: string; orden?: string; dir?: string }>;
}) {
  const q = await searchParams;
  const ahora = ahoraEnMs();
  const periodo = resolverPeriodo(q.periodo, ahora, { desde: q.desde, hasta: q.hasta });
  const anterior = periodoAnterior(periodo);
  const columna: ColumnaOrden = esColumna(q.orden) ? q.orden : "ingreso";
  const descendente = q.dir !== "asc";

  const supabase = await crearClienteServidor();
  const [datos, embudo] = await Promise.all([
    cargarDatosDeReporte(supabase),
    cargarEmbudo(supabase, periodo.desde, periodo.hasta),
  ]);

  if (datos.sinMigracionCanal) {
    return (
      <div className="max-w-2xl space-y-3">
        <h1 className="font-serif text-3xl text-gray-900">Canales</h1>
        <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
          Falta correr la migración <code>20261208090000_canal-de-origen</code> en Supabase.
        </p>
      </div>
    );
  }

  const base = { pedidos: datos.pedidos, pagos: datos.pagos, gastos: datos.gastos };
  const actual = gananciasPorCanal({ ...base, desde: periodo.desde, hasta: periodo.hasta });
  const previo = gananciasPorCanal({ ...base, desde: anterior.desde, hasta: anterior.hasta });
  const previoDe = (c: Canal) => previo.filas.find((f) => f.canal === c)!;
  const embudoDe = new Map(embudoPorCanal(embudo).map((f) => [f.canal, f]));

  const tarjetas: FilaGanancia[] = actual.filas.filter((f) => f.canal !== "sin_clasificar");
  const sinClasificar = actual.filas.find((f) => f.canal === "sin_clasificar")!;
  const totalPedidos = datos.pedidos.length;
  const pedidosSin = datos.pedidos.filter((p) => !p.canal || p.canal === "sin_clasificar").length;
  const pctSin = totalPedidos > 0 ? Math.round((pedidosSin / totalPedidos) * 1000) / 10 : 0;

  const parametros = { periodo: periodo.id, desde: q.desde, hasta: q.hasta };
  const enlaceOrden = (c: ColumnaOrden) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(parametros)) if (v) p.set(k, v);
    p.set("orden", c);
    p.set("dir", c === columna && descendente ? "asc" : "desc");
    return `/panel/canales?${p.toString()}`;
  };
  const enlaceCanal = (c: Canal) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(parametros)) if (v) p.set(k, v);
    return `/panel/canales/${c}?${p.toString()}`;
  };
  const exportar = new URLSearchParams({ tipo: "canales", ...(Object.fromEntries(Object.entries(parametros).filter(([, v]) => v)) as Record<string, string>) });

  const ordenadas = ordenarFilas(actual.filas, columna, descendente);

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="font-serif text-3xl text-gray-900">Canales</h1>
          <p className="text-sm text-gray-500 mt-1">
            {describirPeriodo(periodo)} · comparado con {describirPeriodo(anterior)}. Ganancia antes de producción.
          </p>
        </div>
        <Link
          href={`/api/panel/canales/exportar?${exportar.toString()}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-700 bg-white border border-gray-200 hover:border-gray-900 px-4 py-2 rounded-xl"
        >
          <Download className="w-3.5 h-3.5 text-[#D4AF37]" /> Exportar CSV
        </Link>
      </div>

      <SelectorPeriodo base="/panel/canales" actual={periodo.id} parametros={{ orden: q.orden, dir: q.dir }} desde={q.desde} hasta={q.hasta} />

      {(datos.sinMigracionGastos || pctSin >= 5) && (
        <div className="space-y-2">
          {pctSin >= 5 && (
            <p role="alert" className="text-xs bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-4 py-3">
              {pctSin} % de los pedidos no tiene canal (la meta es menos del 5 %): los números de abajo son parciales.{" "}
              <Link href="/panel/canales/sin-clasificar" className="underline font-semibold">Clasificarlos →</Link>
            </p>
          )}
          {datos.sinMigracionGastos && (
            <p className="text-xs bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-4 py-3">
              Falta la migración de gastos (<code>20261210090000</code>): el costo aparece en cero y la ganancia es igual al ingreso.
            </p>
          )}
        </div>
      )}

      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {tarjetas.map((f) => {
          const e = embudoDe.get(f.canal);
          const visitaPago = e ? tasa(e.pagados, e.visitas) : null;
          const prev = previoDe(f.canal);
          return (
            <Link
              key={f.canal}
              href={enlaceCanal(f.canal)}
              className="block bg-white border border-gray-100 rounded-2xl p-5 shadow-sm hover:shadow-md hover:border-[#D4AF37]/50 transition-all"
            >
              <div className="flex items-start justify-between">
                <h2 className="font-serif text-lg text-gray-900">{NOMBRE_CANAL[f.canal]}</h2>
                <span className="text-[11px] text-gray-400">{f.clientesNuevos} cliente{f.clientesNuevos === 1 ? "" : "s"} nuevo{f.clientesNuevos === 1 ? "" : "s"}</span>
              </div>
              <p className="mt-3 text-2xl font-bold text-gray-900 tabular-nums">{formatoDOP(f.ingreso)}</p>
              <div className="mt-1"><Variacion actual={f.ingreso} previo={prev.ingreso} /></div>
              <dl className="mt-4 grid grid-cols-3 gap-2 text-xs">
                <div><dt className="text-gray-400">Costo</dt><dd className="font-semibold tabular-nums">{formatoDOP(f.costo)}</dd></div>
                <div><dt className="text-gray-400">Ganancia*</dt><dd className={`font-semibold tabular-nums ${f.ganancia < 0 ? "text-red-600" : ""}`}>{formatoDOP(f.ganancia)}</dd></div>
                <div><dt className="text-gray-400">Visita → pago</dt><dd className="font-semibold tabular-nums">{visitaPago === null ? "—" : `${visitaPago} %`}</dd></div>
              </dl>
            </Link>
          );
        })}
      </div>

      <div className="bg-white border border-gray-100 rounded-2xl shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-[11px] uppercase tracking-wide text-gray-400 text-right">
              {COLUMNAS.map((c) => (
                <th key={c.id} className={`px-3 py-3 font-semibold whitespace-nowrap ${c.id === "canal" ? "text-left px-4" : ""}`} aria-sort={c.id === columna ? (descendente ? "descending" : "ascending") : undefined}>
                  <Link href={enlaceOrden(c.id)} className={`hover:text-gray-900 ${c.id === columna ? "text-gray-900" : ""}`}>
                    {c.titulo}{c.id === columna ? (descendente ? " ↓" : " ↑") : ""}
                  </Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {ordenadas.map((f) => (
              <tr key={f.canal} className="text-right tabular-nums">
                <td className="text-left px-4 py-3 font-semibold text-gray-900">
                  {f.canal === "sin_clasificar" ? NOMBRE_CANAL[f.canal] : <Link href={enlaceCanal(f.canal)} className="hover:underline">{NOMBRE_CANAL[f.canal]}</Link>}
                </td>
                <td className="px-3 py-3">{formatoDOP(f.ingreso)}</td>
                <td className="px-3 py-3">{formatoDOP(f.costo)}</td>
                <td className={`px-3 py-3 ${f.ganancia < 0 ? "text-red-600" : ""}`}>{formatoDOP(f.ganancia)}</td>
                <td className="px-3 py-3">{f.clientesNuevos}</td>
                <td className="px-3 py-3">{f.pedidosPagados}</td>
                <td className="px-3 py-3">{dinero(f.ticketPromedio)}</td>
                <td className="px-3 py-3">{dinero(f.cac)}</td>
                <td className="px-3 py-3">{f.roas === null ? "—" : `${f.roas}×`}</td>
              </tr>
            ))}
            <tr className="text-right tabular-nums font-bold bg-gray-50">
              <td className="text-left px-4 py-3">Total</td>
              <td className="px-3 py-3">{formatoDOP(actual.total.ingreso)}</td>
              <td className="px-3 py-3">{formatoDOP(actual.total.costo)}</td>
              <td className={`px-3 py-3 ${actual.total.ganancia < 0 ? "text-red-600" : ""}`}>{formatoDOP(actual.total.ganancia)}</td>
              <td className="px-3 py-3">{actual.total.clientesNuevos}</td>
              <td className="px-3 py-3">{actual.total.pedidosPagados}</td>
              <td className="px-3 py-3">{dinero(actual.total.ticketPromedio)}</td>
              <td className="px-3 py-3">{dinero(actual.total.cac)}</td>
              <td className="px-3 py-3">{actual.total.roas === null ? "—" : `${actual.total.roas}×`}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <p className="text-[11px] text-gray-400 max-w-2xl leading-relaxed">
        * Ganancia antes de producción = ingreso neto cobrado en el periodo (reembolsos restados) − gasto del canal prorrateado. El ingreso
        sin clasificar ({formatoDOP(sinClasificar.ingreso)}) está incluido en el total.{" "}
        <Link href="/panel/canales/cuadre" className="underline">Comprobar el cuadre</Link> ·{" "}
        <Link href="/panel/canales/embudo" className="underline">Ver el embudo</Link> ·{" "}
        <Link href="/panel/canales/gastos" className="underline">Cargar gastos</Link>
      </p>
    </div>
  );
}
