"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil } from "lucide-react";
import SelectorCanal, { type ValoresCanal } from "./SelectorCanal";
import { corregirCanal } from "@/lib/acciones-canales";

/** «Corregir canal»: abre el selector con un motivo obligatorio. El servidor exige el permiso y firma el cambio. */
export default function CorregirCanal({
  pedidoId,
  agencias,
  actual,
}: {
  pedidoId: string;
  agencias: { id: string; nombre: string }[];
  actual?: ValoresCanal;
}) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [ocupado, empezar] = useTransition();
  const [error, setError] = useState("");

  if (!abierto) {
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-gray-600 hover:text-gray-900 underline-offset-2 hover:underline"
      >
        <Pencil className="w-3 h-3" /> Corregir canal
      </button>
    );
  }

  return (
    <form
      className="mt-3 w-full max-w-lg space-y-3 bg-gray-50 border border-gray-200 rounded-xl p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const datos = new FormData(e.currentTarget);
        empezar(async () => {
          setError("");
          const r = await corregirCanal(pedidoId, datos);
          if (!r.ok) return setError(r.error ?? "No se pudo corregir.");
          setAbierto(false);
          router.refresh();
        });
      }}
    >
      <SelectorCanal agencias={agencias} inicial={actual} idBase={`corregir-${pedidoId}`} />
      <div>
        <label htmlFor={`motivo-${pedidoId}`} className="block text-xs font-semibold text-gray-600 mb-1.5">
          Motivo de la corrección *
        </label>
        <input
          id={`motivo-${pedidoId}`}
          name="motivo"
          required
          minLength={5}
          maxLength={300}
          placeholder="Ej.: el cliente contó que lo recomendó una amiga"
          className="w-full bg-white border border-gray-200 focus:border-[#D4AF37] rounded-xl px-4 py-3 text-sm focus:outline-none"
        />
      </div>
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={ocupado}
          className="inline-flex items-center gap-2 text-xs font-semibold bg-[#0D0D0F] text-white px-4 py-2 rounded-xl hover:bg-black disabled:opacity-60"
        >
          {ocupado && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          Guardar corrección
        </button>
        <button type="button" onClick={() => setAbierto(false)} className="text-xs text-gray-500 hover:text-gray-800">
          Cancelar
        </button>
      </div>
    </form>
  );
}
