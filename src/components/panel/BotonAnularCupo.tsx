"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { anularPaquete, anularAbono } from "@/lib/acciones-cupos";

/** Anula un paquete o un abono con motivo (no se borra: queda tachado y firmado). */
export default function BotonAnularCupo({ tipo, id }: { tipo: "paquete" | "abono"; id: string }) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [ocupado, empezar] = useTransition();
  const [error, setError] = useState("");

  if (!abierto) {
    return (
      <button type="button" onClick={() => setAbierto(true)} className="text-[11px] font-semibold text-red-600 hover:underline">
        Anular
      </button>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <input
        value={motivo}
        onChange={(e) => setMotivo(e.target.value)}
        maxLength={300}
        placeholder="Motivo"
        aria-label="Motivo de la anulación"
        className="text-xs border border-gray-200 rounded-lg px-2 py-1 w-40"
      />
      <button
        type="button"
        disabled={ocupado || motivo.trim().length < 5}
        onClick={() =>
          empezar(async () => {
            setError("");
            const r = await (tipo === "paquete" ? anularPaquete(id, motivo) : anularAbono(id, motivo));
            if (!r.ok) return setError(r.error ?? "No se pudo anular.");
            router.refresh();
          })
        }
        className="text-[11px] font-semibold bg-red-600 text-white rounded-lg px-2 py-1 disabled:opacity-50"
      >
        Confirmar
      </button>
      <button type="button" onClick={() => setAbierto(false)} className="text-[11px] text-gray-500">Cancelar</button>
      {error && <span role="alert" className="text-[11px] text-red-600 w-full">{error}</span>}
    </span>
  );
}
