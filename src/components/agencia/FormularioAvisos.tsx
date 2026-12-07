"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { guardarAvisosAgencia } from "@/lib/acciones-venta-agencia";
import { TIPOS_AVISO_AGENCIA, type PreferenciasAvisos } from "@/lib/venta-agencia";

/** La agencia apaga o enciende cada correo por separado. */
export default function FormularioAvisos({ inicial, soloLectura }: { inicial: PreferenciasAvisos; soloLectura: boolean }) {
  const [ocupado, empezar] = useTransition();
  const [error, setError] = useState("");
  const [hecho, setHecho] = useState(false);
  return (
    <form
      className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const datos = new FormData(e.currentTarget);
        empezar(async () => {
          setError(""); setHecho(false);
          const r = await guardarAvisosAgencia(datos);
          if (!r.ok) return setError(r.error ?? "No se pudo guardar.");
          setHecho(true);
        });
      }}
    >
      <fieldset disabled={soloLectura} className="space-y-3">
        <legend className="font-serif text-lg text-gray-900">Correos que quiero recibir</legend>
        {TIPOS_AVISO_AGENCIA.map(({ id, nombre }) => (
          <label key={id} className="flex items-start gap-3 min-h-11 text-sm text-gray-700">
            <input type="checkbox" name={id} defaultChecked={inicial[id]} className="mt-1 w-5 h-5 accent-[#D4AF37]" />
            <span>{nombre}</span>
          </label>
        ))}
      </fieldset>
      {!soloLectura && (
        <div className="flex items-center gap-3 flex-wrap">
          <button type="submit" disabled={ocupado} className="inline-flex items-center justify-center gap-2 w-full sm:w-auto text-sm font-semibold bg-[#0D0D0F] text-white px-5 min-h-12 rounded-xl disabled:opacity-50">
            {ocupado && <Loader2 className="w-4 h-4 animate-spin" />} Guardar
          </button>
          {hecho && <span role="status" className="text-xs text-emerald-700">Guardado.</span>}
        </div>
      )}
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    </form>
  );
}
