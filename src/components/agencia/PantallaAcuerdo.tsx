"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { aceptarAcuerdoAgencia } from "@/lib/acciones-venta-agencia";

/** El acuerdo de uso: la agencia lo lee y lo acepta; sin aceptarlo no entra a su portal. */
export default function PantallaAcuerdo({ version, clausulas }: { version: string; clausulas: { titulo: string; texto: string }[] }) {
  const router = useRouter();
  const [leido, setLeido] = useState(false);
  const [ocupado, empezar] = useTransition();
  const [error, setError] = useState("");
  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <h1 className="font-serif text-2xl sm:text-3xl text-gray-900">Acuerdo de uso del portal</h1>
        <p className="text-sm text-gray-500 mt-1">Léelo y acéptalo para entrar. Versión {version}.</p>
      </div>
      <div className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm space-y-4 text-sm text-gray-700">
        {clausulas.map((c) => (
          <section key={c.titulo}><h2 className="font-semibold text-gray-900">{c.titulo}</h2><p className="mt-1 leading-relaxed">{c.texto}</p></section>
        ))}
      </div>
      <label className="flex items-start gap-3 min-h-11 text-sm text-gray-800">
        <input type="checkbox" checked={leido} onChange={(e) => setLeido(e.target.checked)} className="mt-1 w-5 h-5 accent-[#D4AF37]" />
        <span>He leído y acepto el acuerdo de uso.</span>
      </label>
      <button
        type="button" disabled={!leido || ocupado}
        onClick={() => empezar(async () => {
          setError("");
          const r = await aceptarAcuerdoAgencia();
          if (!r.ok) return setError(r.error ?? "No se pudo guardar.");
          router.refresh();
        })}
        className="inline-flex items-center gap-2 text-sm font-semibold bg-[#0D0D0F] text-white px-5 min-h-11 rounded-xl disabled:opacity-50"
      >
        {ocupado && <Loader2 className="w-4 h-4 animate-spin" />} Aceptar y entrar
      </button>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
