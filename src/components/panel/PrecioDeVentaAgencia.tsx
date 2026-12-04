"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { guardarPrecioDeVentaAgencia } from "@/lib/acciones-cupos";

/**
 * A cuánto vendió la agencia esta invitación. Es un dato que ella declara (en
 * la v1 lo anota el equipo): sirve para calcular sus ganancias y NO cambia lo
 * que Invifty cobra. Vacío = sin dato.
 */
export default function PrecioDeVentaAgencia({
  pedidoId, valor, costoCupo,
}: { pedidoId: string; valor: number | null; costoCupo: number | null }) {
  const router = useRouter();
  const [texto, setTexto] = useState(valor === null ? "" : String(valor));
  const [ocupado, empezar] = useTransition();
  const [error, setError] = useState("");
  const [hecho, setHecho] = useState(false);

  return (
    <div className="space-y-2">
      <div className="flex items-end gap-2 flex-wrap">
        <div>
          <label htmlFor="precio-venta-agencia" className="block text-xs font-semibold text-gray-600 mb-1">Precio al que vendió la agencia (RD$)</label>
          <input
            id="precio-venta-agencia"
            type="number" min={0} step="0.01" value={texto}
            onChange={(e) => { setTexto(e.target.value); setHecho(false); }}
            className="w-40 text-sm border border-gray-200 rounded-xl px-3 py-2 focus:border-gray-900 outline-none"
          />
        </div>
        <button
          type="button" disabled={ocupado}
          onClick={() => empezar(async () => {
            setError(""); setHecho(false);
            const r = await guardarPrecioDeVentaAgencia(pedidoId, texto);
            if (!r.ok) return setError(r.error ?? "No se pudo guardar.");
            setHecho(true);
            router.refresh();
          })}
          className="inline-flex items-center gap-2 text-sm font-semibold bg-[#0D0D0F] text-white px-4 py-2 rounded-xl disabled:opacity-50"
        >
          {ocupado && <Loader2 className="w-4 h-4 animate-spin" />} Guardar
        </button>
        {hecho && <span role="status" className="text-xs text-emerald-700 pb-2">Guardado.</span>}
      </div>
      {costoCupo !== null && texto !== "" && Number.isFinite(Number(texto)) && (
        <p className="text-xs text-gray-500">
          Su cupo le costó RD$ {costoCupo.toLocaleString("es-DO")}: ganancia de la agencia{" "}
          <strong className={Number(texto) - costoCupo < 0 ? "text-red-700" : "text-emerald-700"}>
            RD$ {(Number(texto) - costoCupo).toLocaleString("es-DO")}
          </strong>
          {Number(texto) - costoCupo < 0 ? " (vendió por debajo de su costo)" : ""}.
        </p>
      )}
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
