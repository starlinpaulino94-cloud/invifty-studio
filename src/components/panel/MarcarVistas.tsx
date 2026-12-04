"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCheck, Loader2 } from "lucide-react";
import { marcarNovedadesVistas } from "@/lib/acciones-novedades";

export default function MarcarVistas({ pendientes }: { pendientes: number }) {
  const router = useRouter();
  const [ocupado, empezar] = useTransition();
  const [error, setError] = useState("");

  if (pendientes === 0) return null;

  return (
    <div className="flex items-center gap-3">
      <button
        onClick={() =>
          empezar(async () => {
            setError("");
            const r = await marcarNovedadesVistas();
            if (!r.ok) return setError(r.error ?? "No se pudo marcar.");
            router.refresh();
          })
        }
        disabled={ocupado}
        className="inline-flex items-center gap-2 text-xs font-semibold text-gray-700 bg-white border border-gray-200 hover:border-gray-900 px-4 py-2 rounded-xl disabled:opacity-60"
      >
        {ocupado ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCheck className="w-3.5 h-3.5 text-[#D4AF37]" />}
        Marcar todo como visto
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </div>
  );
}
