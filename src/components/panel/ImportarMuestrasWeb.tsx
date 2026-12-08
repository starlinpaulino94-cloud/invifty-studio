"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, Loader2 } from "lucide-react";
import { importarMuestrasDeLaWeb, type ResultadoImportacion } from "@/lib/acciones-importar-muestras";

/**
 * Trae a «Mis plantillas HTML» las muestras de invifty.com que todavía no estén.
 * Es seguro repetirlo (las que ya existen se saltan) y no publica nada.
 */
export default function ImportarMuestrasWeb({ total, faltan }: { total: number; faltan: number }) {
  const router = useRouter();
  const [pendiente, empezar] = useTransition();
  const [resultado, setResultado] = useState<ResultadoImportacion | null>(null);

  const importar = () => {
    setResultado(null);
    empezar(async () => {
      const r = await importarMuestrasDeLaWeb();
      setResultado(r);
      if (r.creadas.length) router.refresh();
    });
  };

  if (faltan === 0 && !resultado) return null;

  return (
    <div className="bg-white border border-gray-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 max-w-xl">
        <p className="text-sm font-semibold text-gray-900">Muestras de la web ({total})</p>
        <p className="text-xs text-gray-500 mt-0.5">
          Trae a esta biblioteca las muestras de invifty.com como plantillas editables. Entran sin publicar: tú revisas
          cada una y decides cuáles salen al catálogo. Si ya traes alguna, no se duplica.
        </p>
      </div>
      <button
        type="button"
        onClick={importar}
        disabled={pendiente || faltan === 0}
        className="inline-flex items-center gap-2 bg-[#0D0D0F] text-white text-xs font-semibold px-5 py-3 rounded-xl hover:bg-black transition-colors disabled:opacity-60"
      >
        {pendiente ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4 text-[#D4AF37]" />}
        {pendiente ? "Importando…" : faltan === total ? `Importar las ${total} muestras` : `Importar las ${faltan} que faltan`}
      </button>

      {resultado && (
        <div className="basis-full text-xs space-y-1" role="status">
          {resultado.error && <p className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-2">{resultado.error}</p>}
          {resultado.creadas.length > 0 && (
            <p className="bg-green-50 border border-green-200 text-green-800 rounded-lg px-3 py-2">
              Listo: se crearon {resultado.creadas.length} plantillas ({resultado.creadas.join(", ")}).
            </p>
          )}
          {resultado.yaEstaban.length > 0 && <p className="text-gray-500">Ya estaban: {resultado.yaEstaban.length}.</p>}
          {resultado.fallidas.map((f) => (
            <p key={f.nombre} className="bg-amber-50 border border-amber-200 text-amber-800 rounded-lg px-3 py-2">
              No se pudo «{f.nombre}»: {f.error}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
