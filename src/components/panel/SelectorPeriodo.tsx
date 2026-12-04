import Link from "next/link";
import { NOMBRE_PERIODO, PERIODOS, type PeriodoId } from "@/lib/periodos";

/** Los periodos de los reportes como enlaces (sin JavaScript): conservan los demás parámetros de la página. */
export default function SelectorPeriodo({
  base,
  actual,
  parametros = {},
  desde,
  hasta,
}: {
  base: string;
  actual: PeriodoId;
  parametros?: Record<string, string | undefined>;
  desde?: string;
  hasta?: string;
}) {
  const url = (extra: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...parametros, ...extra })) if (v) q.set(k, v);
    const s = q.toString();
    return s ? `${base}?${s}` : base;
  };
  return (
    <div className="space-y-2">
      <nav className="flex flex-wrap gap-1.5" aria-label="Periodo">
        {PERIODOS.filter((p) => p !== "rango").map((p) => (
          <Link
            key={p}
            href={url({ periodo: p, desde: undefined, hasta: undefined })}
            aria-current={p === actual ? "page" : undefined}
            className={`text-xs px-3 py-1.5 rounded-full border ${p === actual ? "border-gray-900 font-semibold text-gray-900 bg-white" : "border-gray-200 text-gray-500 hover:border-gray-400"}`}
          >
            {NOMBRE_PERIODO[p]}
          </Link>
        ))}
      </nav>
      <form method="get" action={base} className="flex flex-wrap items-end gap-2 text-xs">
        {Object.entries(parametros).map(([k, v]) => (v && k !== "periodo" ? <input key={k} type="hidden" name={k} value={v} /> : null))}
        <input type="hidden" name="periodo" value="rango" />
        <label className="text-gray-500">
          Rango: desde <input type="date" name="desde" defaultValue={desde} className="ml-1 border border-gray-200 rounded-lg px-2 py-1 text-gray-800" />
        </label>
        <label className="text-gray-500">
          hasta <input type="date" name="hasta" defaultValue={hasta} className="ml-1 border border-gray-200 rounded-lg px-2 py-1 text-gray-800" />
        </label>
        <button type="submit" className={`px-3 py-1.5 rounded-full border ${actual === "rango" ? "border-gray-900 font-semibold" : "border-gray-200 text-gray-600"}`}>Aplicar</button>
      </form>
    </div>
  );
}
