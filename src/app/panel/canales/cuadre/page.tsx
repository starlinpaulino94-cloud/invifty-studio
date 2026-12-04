import Link from "next/link";
import { todasLasFilas } from "@/lib/paginar";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { ahoraEnMs } from "@/lib/agencias";
import { cobradoNeto, pagoActivo } from "@/lib/pagos";
import { cuadrar, gananciasPorCanal, type GastoParaGanancia } from "@/lib/ganancias";
import { NOMBRE_CANAL } from "@/lib/canales";
import { formatoDOP } from "@/lib/planes";
import type { Pago, Pedido } from "@/lib/tipos";

export const dynamic = "force-dynamic";

const pct = (v: number | null) => (v === null ? "—" : formatoDOP(v));

/**
 * CUADRE: ¿los canales suman lo que dice el panel?
 * =================================================
 * Compara «ingresos por canal sumados» con el cobrado neto del panel de
 * siempre (`cobradoNeto`, el de /panel/metricas). Deben ser IGUALES: si no
 * lo son, el reporte de canales no merece confianza y se avisa en rojo con lo
 * que lo explica. También enseña la ganancia por canal (antes de producción).
 */
export default async function Cuadre({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const { mes } = await searchParams;
  const ahora = new Date(ahoraEnMs());
  const [a, m] = /^\d{4}-(0[1-9]|1[0-2])$/.test(mes ?? "") ? (mes as string).split("-").map(Number) : [ahora.getUTCFullYear(), ahora.getUTCMonth() + 1];
  const desde = new Date(Date.UTC(a!, m! - 1, 1));
  const hasta = new Date(Date.UTC(a!, m!, 1));
  const etiquetaMes = `${a}-${String(m).padStart(2, "0")}`;

  const supabase = await crearClienteServidor();
  // De mil en mil (Supabase recorta en silencio a «Max rows»): un cuadre de dinero no puede perder filas.
  const [{ data: pedidosData }, { data: pagosData }, { data: gastosData }] = await Promise.all([
    todasLasFilas<Record<string, unknown>>(() => supabase.from("pedidos").select("id, cliente_id, canal, creado_en, primer_contacto_en, canal_corregido_en").order("creado_en", { ascending: false }).order("id")),
    todasLasFilas<Record<string, unknown>>(() => supabase.from("pagos").select("*").order("fecha", { ascending: false }).order("id")),
    todasLasFilas<Record<string, unknown>>(() => supabase.from("gastos_canal").select("canal, desde, hasta, monto_dop, anulado_en").order("desde", { ascending: false }).order("id")),
  ]);

  const pedidos = (pedidosData ?? []) as unknown as (Pick<Pedido, "id" | "cliente_id" | "canal" | "creado_en" | "primer_contacto_en" | "canal_corregido_en">)[];
  const pagos = (pagosData ?? []) as unknown as Pago[];
  const gastos: GastoParaGanancia[] = ((gastosData ?? []) as unknown as { canal: string; desde: string; hasta: string; monto_dop: number; anulado_en: string | null }[]).map((g) => ({
    canal: g.canal, desde: g.desde, hasta: g.hasta, montoDop: Number(g.monto_dop), anulado: !!g.anulado_en,
  }));

  const r = gananciasPorCanal({
    pedidos: pedidos.map((p) => ({ id: p.id, clienteId: p.cliente_id, canal: p.canal ?? null, creadoEn: p.creado_en, primerContactoEn: p.primer_contacto_en ?? null })),
    pagos: pagos.map((p) => ({ pedidoId: p.pedido_id, monto: Number(p.monto), tipo: p.tipo, anuladoEn: p.anulado_en, fecha: p.fecha })),
    gastos, desde, hasta,
  });

  // Lo que dice el panel de siempre, para el mismo mes.
  const panel = cobradoNeto(pagos.filter((p) => new Date(p.fecha) < hasta), desde).cobrado;
  const c = cuadrar(r.total.ingreso, panel);

  // Qué explica lo «sin clasificar» y lo corregido a mano.
  const idsCorregidos = new Set(pedidos.filter((p) => p.canal_corregido_en).map((p) => p.id));
  let enCorregidos = 0;
  for (const p of pagos.filter((x) => pagoActivo(x) && new Date(x.fecha) >= desde && new Date(x.fecha) < hasta)) {
    if (idsCorregidos.has(p.pedido_id)) enCorregidos += (p.tipo === "reembolso" ? -1 : 1) * Number(p.monto);
  }
  const sinClasificar = r.filas.find((f) => f.canal === "sin_clasificar")!;

  const anterior = new Date(Date.UTC(a!, m! - 2, 1)).toISOString().slice(0, 7);
  const siguiente = new Date(Date.UTC(a!, m!, 1)).toISOString().slice(0, 7);

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-serif text-3xl text-gray-900">Cuadre por canal</h1>
          <p className="text-sm text-gray-500 mt-1">Mes {etiquetaMes}. Los canales deben sumar lo mismo que el panel de siempre.</p>
        </div>
        <nav className="flex gap-1.5 text-xs" aria-label="Mes">
          <Link href={`/panel/canales/cuadre?mes=${anterior}`} className="px-3 py-1.5 rounded-full border border-gray-200 text-gray-600 hover:border-gray-400">← {anterior}</Link>
          <Link href={`/panel/canales/cuadre?mes=${siguiente}`} className="px-3 py-1.5 rounded-full border border-gray-200 text-gray-600 hover:border-gray-400">{siguiente} →</Link>
        </nav>
      </div>

      <div
        role={c.cuadra ? "status" : "alert"}
        className={`rounded-2xl border p-5 ${c.cuadra ? "bg-emerald-50 border-emerald-200 text-emerald-900" : "bg-red-50 border-red-300 text-red-900"}`}
      >
        <p className="font-semibold">{c.cuadra ? "✅ Cuadra" : "🔴 NO cuadra: no te fíes de este reporte hasta explicarlo"}</p>
        <p className="text-sm mt-1">
          Canales sumados: <strong>{formatoDOP(c.porCanal)}</strong> · Panel: <strong>{formatoDOP(c.panel)}</strong> · Diferencia:{" "}
          <strong>{formatoDOP(c.diferencia)}</strong>
        </p>
        {r.huerfanos.pagos > 0 && (
          <p className="text-xs mt-2">
            {r.huerfanos.pagos} pago{r.huerfanos.pagos === 1 ? "" : "s"} ({formatoDOP(r.huerfanos.monto)}) son de pedidos que no se cargaron en este cálculo
            (solo se leen los 5.000 más recientes) y se cuentan como «sin clasificar».
          </p>
        )}
      </div>

      <div className="bg-white border border-gray-100 rounded-2xl shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-[11px] uppercase tracking-wide text-gray-400 text-right">
              <th className="text-left px-4 py-3 font-semibold">Canal</th>
              <th className="px-3 py-3 font-semibold">Ingreso neto</th>
              <th className="px-3 py-3 font-semibold">Costo</th>
              <th className="px-3 py-3 font-semibold">Ganancia*</th>
              <th className="px-3 py-3 font-semibold">Pedidos pagados</th>
              <th className="px-3 py-3 font-semibold">Ticket</th>
              <th className="px-3 py-3 font-semibold">Nuevos</th>
              <th className="px-3 py-3 font-semibold">CAC</th>
              <th className="px-3 py-3 font-semibold">ROAS</th>
              <th className="px-3 py-3 font-semibold">Ciclo (días)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {[...r.filas, { ...r.total, canal: "sin_clasificar" as const }].map((f, i, todas) => {
              const esTotal = i === todas.length - 1;
              return (
                <tr key={i} className={`text-right tabular-nums ${esTotal ? "font-bold bg-gray-50" : ""}`}>
                  <td className="text-left px-4 py-3 font-semibold text-gray-900 whitespace-nowrap">{esTotal ? "Total" : NOMBRE_CANAL[f.canal]}</td>
                  <td className="px-3 py-3">{formatoDOP(f.ingreso)}</td>
                  <td className="px-3 py-3">{formatoDOP(f.costo)}</td>
                  <td className={`px-3 py-3 ${f.ganancia < 0 ? "text-red-600" : ""}`}>{formatoDOP(f.ganancia)}</td>
                  <td className="px-3 py-3">{f.pedidosPagados}</td>
                  <td className="px-3 py-3">{pct(f.ticketPromedio)}</td>
                  <td className="px-3 py-3">{f.clientesNuevos}</td>
                  <td className="px-3 py-3">{pct(f.cac)}</td>
                  <td className="px-3 py-3">{f.roas === null ? "—" : `${f.roas}×`}</td>
                  <td className="px-3 py-3">{esTotal ? "" : f.cicloDias ?? "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-gray-400 max-w-2xl leading-relaxed">
        * Ganancia ANTES de producción: ingreso neto cobrado en el mes (reembolsos restados) menos el gasto del canal prorrateado a los días del mes.
        No resta el trabajo de diseño. El descuento mayorista de una agencia no es costo.
      </p>

      <section className="text-sm text-gray-700 space-y-1">
        <h2 className="font-serif text-lg text-gray-900">Lo que conviene mirar</h2>
        <p>
          Sin clasificar: <strong>{formatoDOP(sinClasificar.ingreso)}</strong> de ingresos del mes.{" "}
          <Link href="/panel/canales/sin-clasificar" className="underline">Clasificar pedidos →</Link>
        </p>
        <p>Pedidos con el canal corregido a mano: <strong>{formatoDOP(enCorregidos)}</strong> de ingresos del mes (ya van en su canal corregido).</p>
        <p><Link href="/panel/canales/gastos" className="underline">Cargar gastos del mes →</Link></p>
      </section>
    </div>
  );
}
