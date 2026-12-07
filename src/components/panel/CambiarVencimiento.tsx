"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, CalendarClock } from "lucide-react";
import { cambiarVencimiento } from "@/lib/acciones-vencimiento";

/** «Cambiar vencimiento»: fecha nueva + motivo obligatorio. El servidor exige el permiso y firma el cambio. */
export default function CambiarVencimiento({ pedidoId, actual }: { pedidoId: string; actual: string }) {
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
        <CalendarClock className="w-3 h-3" /> Cambiar vencimiento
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
          const r = await cambiarVencimiento(pedidoId, datos);
          if (!r.ok) return setError(r.error ?? "No se pudo cambiar.");
          setAbierto(false);
          router.refresh();
        });
      }}
    >
      <div>
        <label htmlFor={`venc-${pedidoId}`} className="block text-xs font-semibold text-gray-600 mb-1.5">
          Nueva fecha de vencimiento *
        </label>
        <input
          id={`venc-${pedidoId}`}
          name="fecha"
          type="date"
          required
          defaultValue={actual.slice(0, 10)}
          className="w-full bg-white border border-gray-200 focus:border-[#D4AF37] rounded-xl px-4 py-3 text-sm focus:outline-none"
        />
      </div>
      <div>
        <label htmlFor={`venc-motivo-${pedidoId}`} className="block text-xs font-semibold text-gray-600 mb-1.5">
          Motivo del cambio *
        </label>
        <input
          id={`venc-motivo-${pedidoId}`}
          name="motivo"
          required
          minLength={5}
          maxLength={300}
          placeholder="Ej.: renovó 6 meses más / cortesía por un error nuestro"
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
          Guardar fecha
        </button>
        <button type="button" onClick={() => setAbierto(false)} className="text-xs text-gray-500 hover:text-gray-800">
          Cancelar
        </button>
      </div>
    </form>
  );
}
