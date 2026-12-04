"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileUp, Loader2 } from "lucide-react";
import { importarGastosCsv } from "@/lib/acciones-gastos";
import { adivinarMapeo, filasDeImportacion, parsearCsv, type MapeoCsv } from "@/lib/gastos-csv";
import { redondear } from "@/lib/gastos";
import type { Moneda } from "@/lib/gastos";

const input = "w-full bg-white border border-gray-200 focus:border-[#D4AF37] rounded-xl px-3 py-2.5 text-sm focus:outline-none";
const label = "block text-xs font-semibold text-gray-600 mb-1.5";

/**
 * Importar el CSV que exporta Meta, TikTok o Google: se adivinan las columnas,
 * se ve una vista previa con las MISMAS reglas que usa el servidor, y solo al
 * confirmar se guarda. Un archivo con una fila rota no guarda nada.
 */
export default function ImportarGastos() {
  const router = useRouter();
  const [texto, setTexto] = useState("");
  const [nombre, setNombre] = useState("");
  const [mapeo, setMapeo] = useState<MapeoCsv>({ campana: -1, desde: -1, hasta: -1, monto: -1 });
  const [canal, setCanal] = useState<"anuncio" | "web" | "referido">("anuncio");
  const [plataforma, setPlataforma] = useState("instagram");
  const [moneda, setMoneda] = useState<Moneda>("DOP");
  const [tasa, setTasa] = useState("");
  const [ocupado, empezar] = useTransition();
  const [error, setError] = useState("");
  const [errores, setErrores] = useState<string[]>([]);
  const [resultado, setResultado] = useState("");

  const tabla = useMemo(() => parsearCsv(texto), [texto]);
  const cabeceras = tabla[0] ?? [];
  const opciones = useMemo(
    () => ({ canal, plataforma, moneda, tasaCambio: tasa ? Number(tasa) : null, agenciaId: null }),
    [canal, plataforma, moneda, tasa]
  );
  const vista = useMemo(() => (tabla.length > 0 ? filasDeImportacion(tabla, mapeo, opciones) : null), [tabla, mapeo, opciones]);

  const alElegirArchivo = async (archivo: File | undefined) => {
    setError(""); setErrores([]); setResultado("");
    if (!archivo) return;
    if (archivo.size > 2_000_000) return setError("El archivo pesa más de 2 MB. Divídelo por periodos.");
    const t = await archivo.text();
    setTexto(t);
    setNombre(archivo.name);
    setMapeo(adivinarMapeo(parsearCsv(t)[0] ?? []));
  };

  const columna = (clave: keyof MapeoCsv, titulo: string, opcional = false) => (
    <div>
      <label className={label} htmlFor={`imp-${clave}`}>{titulo}</label>
      <select
        id={`imp-${clave}`}
        value={mapeo[clave]}
        onChange={(e) => setMapeo({ ...mapeo, [clave]: Number(e.target.value) })}
        className={input}
      >
        <option value={-1}>{opcional ? "— (el archivo es diario)" : "Elige la columna…"}</option>
        {cabeceras.map((c, i) => <option key={i} value={i}>{c || `Columna ${i + 1}`}</option>)}
      </select>
    </div>
  );

  return (
    <section className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm space-y-4">
      <h2 className="font-serif text-lg text-gray-900">Importar el CSV de la plataforma de anuncios</h2>
      <p className="text-xs text-gray-500">
        Exporta el gasto por campaña y día desde Meta, TikTok o Google. Importar el mismo archivo dos veces no duplica nada.
      </p>

      <label className="inline-flex items-center gap-2 text-sm font-semibold border border-dashed border-gray-300 hover:border-gray-900 rounded-xl px-4 py-3 cursor-pointer">
        <FileUp className="w-4 h-4 text-[#D4AF37]" />
        {nombre || "Elegir archivo .csv"}
        <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => alElegirArchivo(e.target.files?.[0])} />
      </label>

      {tabla.length > 0 && (
        <>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {columna("campana", "Columna de la campaña")}
            {columna("desde", "Columna de la fecha (o inicio)")}
            {columna("hasta", "Columna de fecha final", true)}
            {columna("monto", "Columna del gasto")}
          </div>
          <div className="grid sm:grid-cols-4 gap-4">
            <div>
              <label className={label} htmlFor="imp-canal">Tipo</label>
              <select id="imp-canal" value={canal} onChange={(e) => setCanal(e.target.value as typeof canal)} className={input}>
                <option value="anuncio">Anuncio</option><option value="web">Web</option><option value="referido">Referido</option>
              </select>
            </div>
            <div>
              <label className={label} htmlFor="imp-plataforma">Plataforma</label>
              <input id="imp-plataforma" value={plataforma} onChange={(e) => setPlataforma(e.target.value)} className={input} />
            </div>
            <div>
              <label className={label} htmlFor="imp-moneda">Moneda del archivo</label>
              <select id="imp-moneda" value={moneda} onChange={(e) => setMoneda(e.target.value as Moneda)} className={input}>
                <option value="DOP">Pesos (RD$)</option><option value="USD">Dólares (US$)</option>
              </select>
            </div>
            {moneda === "USD" && (
              <div>
                <label className={label} htmlFor="imp-tasa">Tasa (pesos por dólar)</label>
                <input id="imp-tasa" type="number" step="0.0001" value={tasa} onChange={(e) => setTasa(e.target.value)} className={input} />
              </div>
            )}
          </div>

          {vista && !vista.ok && (
            <div role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-4 space-y-1">
              <p className="font-semibold">No se puede importar todavía ({vista.totalErrores} problema{vista.totalErrores === 1 ? "" : "s"}):</p>
              <ul className="list-disc pl-5">{vista.errores.map((e, i) => <li key={i}>{e}</li>)}</ul>
              {vista.totalErrores > vista.errores.length && <p>…y {vista.totalErrores - vista.errores.length} más.</p>}
            </div>
          )}

          {vista?.ok && (
            <div className="space-y-3">
              <p className="text-sm text-gray-700">
                Listo para importar <strong>{vista.filas.length}</strong> gasto{vista.filas.length === 1 ? "" : "s"} por{" "}
                <strong>RD$ {vista.totalDop.toLocaleString("es-DO")}</strong>
                {vista.omitidasSinGasto > 0 && <> · {vista.omitidasSinGasto} fila{vista.omitidasSinGasto === 1 ? "" : "s"} sin gasto se omiten</>}.
              </p>
              <div className="overflow-x-auto border border-gray-100 rounded-xl max-h-64">
                <table className="w-full text-xs">
                  <thead className="bg-gray-50 text-gray-500 text-left"><tr><th className="px-3 py-2">Campaña</th><th className="px-3 py-2">Desde</th><th className="px-3 py-2">Hasta</th><th className="px-3 py-2 text-right">RD$</th></tr></thead>
                  <tbody className="divide-y divide-gray-50">
                    {vista.filas.slice(0, 50).map((f) => (
                      <tr key={f.huella}><td className="px-3 py-1.5">{f.campana}</td><td className="px-3 py-1.5">{f.desde}</td><td className="px-3 py-1.5">{f.hasta}</td><td className="px-3 py-1.5 text-right tabular-nums">{redondear(f.montoDop).toLocaleString("es-DO")}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button
                type="button"
                disabled={ocupado}
                onClick={() =>
                  empezar(async () => {
                    setError(""); setErrores([]); setResultado("");
                    const r = await importarGastosCsv(texto, mapeo, opciones);
                    if (!r.ok) { setError(r.error ?? "No se pudo importar."); setErrores(r.errores ?? []); return; }
                    setResultado(`Se guardaron ${r.nuevas} gasto${r.nuevas === 1 ? "" : "s"} nuevo${r.nuevas === 1 ? "" : "s"}${r.repetidas ? ` y se saltaron ${r.repetidas} que ya estaban` : ""}.`);
                    setTexto(""); setNombre("");
                    router.refresh();
                  })
                }
                className="inline-flex items-center gap-2 text-sm font-semibold bg-[#0D0D0F] text-white px-5 py-2.5 rounded-xl hover:bg-black disabled:opacity-60"
              >
                {ocupado && <Loader2 className="w-4 h-4 animate-spin" />}
                Importar
              </button>
            </div>
          )}
        </>
      )}

      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
      {errores.length > 0 && <ul className="text-xs text-red-600 list-disc pl-5">{errores.map((e, i) => <li key={i}>{e}</li>)}</ul>}
      {resultado && <p role="status" className="text-xs text-emerald-700">{resultado}</p>}
    </section>
  );
}
