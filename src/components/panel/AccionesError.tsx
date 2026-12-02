"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { resolverError, reabrirError } from "@/lib/acciones-errores";

/** Marcar un error como resuelto, o reabrirlo. */
export default function AccionesError({ id, resuelto }: { id: string; resuelto: boolean }) {
  const router = useRouter();
  const [pendiente, empezar] = useTransition();
  const [error, setError] = useState("");

  const cambiar = () =>
    empezar(async () => {
      setError("");
      const r = await (resuelto ? reabrirError(id) : resolverError(id));
      if (!r.ok) return setError(r.error);
      router.refresh();
    });

  return (
    <div className="flex items-center gap-2">
      <button
        onClick={cambiar}
        disabled={pendiente}
        className="text-[11px] font-semibold rounded-full border border-gray-200 px-3 py-1.5 text-gray-600 hover:border-gray-300 hover:text-gray-900 disabled:opacity-50"
      >
        {pendiente ? "…" : resuelto ? "Reabrir" : "Marcar resuelto"}
      </button>
      {error && <span className="text-[11px] text-red-600">{error}</span>}
    </div>
  );
}
