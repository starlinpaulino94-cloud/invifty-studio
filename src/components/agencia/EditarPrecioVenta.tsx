"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { editarPrecioVentaAgencia } from "@/lib/acciones-venta-agencia";

/** La agencia anota o corrige el precio al que vendió; su ganancia se actualiza al instante. */
export default function EditarPrecioVenta({ pedidoId, valor, costoCupo }: { pedidoId: string; valor: number | null; costoCupo: number | null }) {
  const router = useRouter();
  const [texto, setTexto] = useState(valor === null ? "" : String(valor));
  const [ocupado, empezar] = useTransition();
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [ganancia, setGanancia] = useState<number | null | undefined>(undefined);
  const [hecho, setHecho] = useState(false);

  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        empezar(async () => {
          setError(""); setAviso(""); setHecho(false);
          const r = await editarPrecioVentaAgencia(pedidoId, texto);
          if (!r.ok) return setError(r.error ?? "No se pudo guardar.");
          setHecho(true); setAviso(r.aviso ?? ""); setGanancia(r.ganancia);
          router.refresh();
        });
      }}
    >
      <div className="flex items-end gap-2 flex-wrap">
        <div>
          <label htmlFor="epv-precio" className="block text-xs font-semibold text-gray-600 mb-1">Precio al que la vendiste (RD$)</label>
          <input
            id="epv-precio" type="number" min={1} step="0.01" inputMode="decimal" value={texto} required
            onChange={(e) => { setTexto(e.target.value); setHecho(false); }}
            className="w-44 border border-gray-200 focus:border-[#D4AF37] rounded-xl px-3 py-2 text-base sm:text-sm bg-white focus:outline-none min-h-11"
          />
        </div>
        <button type="submit" disabled={ocupado} className="inline-flex items-center gap-2 text-sm font-semibold bg-[#0D0D0F] text-white px-4 min-h-11 rounded-xl disabled:opacity-50">
          {ocupado && <Loader2 className="w-4 h-4 animate-spin" />} Guardar
        </button>
        {hecho && <span role="status" className="text-xs text-emerald-700 pb-3">Guardado{ganancia != null ? ` · tu ganancia: RD$ ${ganancia.toLocaleString("es-DO")}` : ""}.</span>}
      </div>
      {costoCupo !== null && <p className="text-[11px] text-gray-500">Tu cupo te costó RD$ {costoCupo.toLocaleString("es-DO")}.</p>}
      {aviso && <p role="status" className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">{aviso}</p>}
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    </form>
  );
}
