"use client";

import { useState, useTransition } from "react";
import { Loader2, Send } from "lucide-react";
import { solicitarCupos } from "@/lib/acciones-venta-agencia";
import { PLANES } from "@/lib/planes";
import { PLANES_CUPO } from "@/lib/cupos";

/** «Solicitar más cupos»: avisa al equipo, no toca el libro. */
export default function SolicitarCupos({ planSugerido }: { planSugerido?: string }) {
  const [ocupado, empezar] = useTransition();
  const [error, setError] = useState("");
  const [enviado, setEnviado] = useState(false);
  const campo = "w-full border border-gray-200 focus:border-[#D4AF37] rounded-xl px-3 py-2.5 text-base sm:text-sm bg-white focus:outline-none min-h-11";

  return (
    <form
      className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const datos = new FormData(e.currentTarget);
        empezar(async () => {
          setError(""); setEnviado(false);
          const r = await solicitarCupos(datos);
          if (!r.ok) return setError(r.error ?? "No se pudo enviar.");
          setEnviado(true);
        });
      }}
    >
      <h3 className="font-serif text-base text-gray-900">Solicitar más cupos</h3>
      <p className="text-xs text-gray-500 -mt-1">Le avisamos al equipo de Invifty; ellos te confirman el paquete y el pago. No se descuenta nada hasta que se registre.</p>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div>
          <label htmlFor="sc-plan" className="block text-xs font-semibold text-gray-600 mb-1">Plan</label>
          <select id="sc-plan" name="plan" defaultValue={planSugerido ?? "popular"} className={campo}>
            {PLANES_CUPO.map((p) => <option key={p} value={p}>{PLANES[p]?.nombre ?? p}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="sc-cant" className="block text-xs font-semibold text-gray-600 mb-1">¿Cuántos?</label>
          <input id="sc-cant" name="cantidad" type="number" min={1} max={10000} step={1} required inputMode="numeric" className={campo} />
        </div>
        <div className="col-span-2 sm:col-span-1">
          <label htmlFor="sc-nota" className="block text-xs font-semibold text-gray-600 mb-1">Nota (opcional)</label>
          <input id="sc-nota" name="nota" maxLength={200} className={campo} />
        </div>
      </div>
      <div className="flex items-center gap-3 flex-wrap">
        <button type="submit" disabled={ocupado} className="inline-flex items-center justify-center gap-2 w-full sm:w-auto text-sm font-semibold bg-[#0D0D0F] text-white px-4 min-h-12 rounded-xl hover:bg-black disabled:opacity-50">
          {ocupado ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 text-[#D4AF37]" />} Enviar solicitud
        </button>
        {enviado && <span role="status" className="text-xs text-emerald-700">Listo: el equipo ya recibió tu solicitud.</span>}
      </div>
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    </form>
  );
}
