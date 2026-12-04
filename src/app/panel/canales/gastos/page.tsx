import { crearClienteServidor } from "@/lib/supabase/servidor";
import FormularioGasto from "@/components/panel/FormularioGasto";
import ImportarGastos from "@/components/panel/ImportarGastos";
import BotonAnularGasto from "@/components/panel/BotonAnularGasto";
import { NOMBRE_CANAL, esCanal } from "@/lib/canales";
import { ahoraEnMs } from "@/lib/agencias";
import { formatoDOP, formatoFecha } from "@/lib/planes";

export const dynamic = "force-dynamic";

type Fila = {
  id: string; canal: string; plataforma: string | null; campana: string | null; desde: string; hasta: string;
  monto: number; moneda: string; tasa_cambio: number | null; monto_dop: number; fuente: string;
  anulado_en: string | null; motivo_anulacion: string | null; agencia_id: string | null;
};

/**
 * GASTOS POR CANAL
 * =================
 * Lo que cuesta traer clientes: anuncios y otros costos del canal. Sin esto la
 * «ganancia por canal» sería solo «ingresos por canal». Un gasto no se borra:
 * se anula con motivo.
 */
export default async function GastosPorCanal() {
  const supabase = await crearClienteServidor();
  const [{ data, error }, { data: agencias }] = await Promise.all([
    supabase.from("gastos_canal").select("*").order("desde", { ascending: false }).order("creado_en", { ascending: false }).limit(300),
    supabase.from("agencias").select("id, nombre").eq("activa", true).order("nombre"),
  ]);

  if (error) {
    return (
      <div className="max-w-2xl space-y-3">
        <h1 className="font-serif text-3xl text-gray-900">Gastos por canal</h1>
        <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
          Falta correr la migración <code>20261210090000_gastos-canal</code> en Supabase.
        </p>
      </div>
    );
  }

  const filas = (data ?? []) as Fila[];
  const nombres = new Map(((agencias ?? []) as { id: string; nombre: string }[]).map((a) => [a.id, a.nombre]));

  // Primer y último día del mes en curso, para proponer el periodo de un gasto mensual.
  const ahora = new Date(ahoraEnMs());
  const primero = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), 1)).toISOString().slice(0, 10);
  const ultimo = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);

  // Total por mes (por el día de inicio), sin los anulados.
  const porMes = new Map<string, number>();
  for (const f of filas) {
    if (f.anulado_en) continue;
    const mes = f.desde.slice(0, 7);
    porMes.set(mes, (porMes.get(mes) ?? 0) + Number(f.monto_dop));
  }

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="font-serif text-3xl text-gray-900">Gastos por canal</h1>
        <p className="text-sm text-gray-500 mt-1">
          Anuncios y otros costos de cada canal. Con esto el sistema calcula cuánto deja cada uno (ganancia antes de producción).
        </p>
      </div>

      <FormularioGasto
        agencias={(agencias ?? []) as { id: string; nombre: string }[]}
        desdePorDefecto={primero}
        hastaPorDefecto={ultimo}
      />
      <ImportarGastos />

      {porMes.size > 0 && (
        <div className="flex flex-wrap gap-2">
          {[...porMes.entries()].sort().reverse().slice(0, 6).map(([mes, total]) => (
            <span key={mes} className="text-xs bg-white border border-gray-100 rounded-xl px-3 py-2 shadow-sm">
              <span className="text-gray-400">{mes}</span> <strong className="text-gray-900 ml-1">{formatoDOP(total)}</strong>
            </span>
          ))}
        </div>
      )}

      <div className="bg-white border border-gray-100 rounded-2xl shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-[11px] uppercase tracking-wide text-gray-400 text-left">
              <th className="px-4 py-3 font-semibold">Periodo</th>
              <th className="px-3 py-3 font-semibold">Canal</th>
              <th className="px-3 py-3 font-semibold">Campaña</th>
              <th className="px-3 py-3 font-semibold text-right">Monto</th>
              <th className="px-3 py-3 font-semibold text-right">En pesos</th>
              <th className="px-3 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {filas.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-xs text-gray-400">Todavía no hay gastos cargados.</td></tr>
            )}
            {filas.map((f) => (
              <tr key={f.id} className={f.anulado_en ? "opacity-50" : ""}>
                <td className="px-4 py-3 whitespace-nowrap">
                  {f.desde === f.hasta ? formatoFecha(f.desde) : `${formatoFecha(f.desde)} → ${formatoFecha(f.hasta)}`}
                </td>
                <td className="px-3 py-3">
                  {esCanal(f.canal) ? NOMBRE_CANAL[f.canal] : f.canal}
                  {f.agencia_id && <span className="text-gray-400"> · {nombres.get(f.agencia_id) ?? "agencia"}</span>}
                  {f.plataforma && <span className="text-gray-400"> · {f.plataforma}</span>}
                  {f.fuente === "csv" && <span className="ml-1 text-[10px] bg-gray-100 text-gray-500 rounded-full px-1.5 py-0.5">CSV</span>}
                </td>
                <td className="px-3 py-3 text-gray-600">{f.campana ?? "—"}</td>
                <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                  {f.moneda === "USD" ? `US$ ${Number(f.monto).toLocaleString("es-DO")} × ${f.tasa_cambio}` : formatoDOP(Number(f.monto))}
                </td>
                <td className={`px-3 py-3 text-right tabular-nums font-semibold ${f.anulado_en ? "line-through" : ""}`}>{formatoDOP(Number(f.monto_dop))}</td>
                <td className="px-3 py-3 text-right">
                  {f.anulado_en ? <span className="text-[11px] text-gray-400" title={f.motivo_anulacion ?? ""}>Anulado</span> : <BotonAnularGasto gastoId={f.id} />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
