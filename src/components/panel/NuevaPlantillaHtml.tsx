"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { crearPlantillaHtml } from "@/lib/acciones-plantillas-html";
import { ORDEN_TIPOS_EVENTO, TIPOS_EVENTO } from "@/lib/planes";

const campo = "w-full bg-white border border-gray-200 focus:border-[#D4AF37] rounded-lg px-3 py-2.5 text-sm text-gray-900 focus:outline-none";

/** El primer paso: nombre, descripción y para qué eventos sirve. Crea un borrador y abre su editor. */
export default function NuevaPlantillaHtml() {
  const router = useRouter();
  const [pendiente, empezar] = useTransition();
  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [tipos, setTipos] = useState<string[]>([]);
  const [error, setError] = useState("");

  const alternar = (t: string) => setTipos((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));

  const crear = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    empezar(async () => {
      const r = await crearPlantillaHtml({ nombre, descripcion, tiposEvento: tipos });
      if (!r.ok) return setError(r.error);
      router.push(`/panel/plantillas/${r.id}`);
    });
  };

  return (
    <form onSubmit={crear} className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm space-y-5">
      <div>
        <label htmlFor="nombre" className="block text-xs font-semibold text-gray-700 mb-1.5">Nombre</label>
        <input
          id="nombre"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          maxLength={80}
          autoFocus
          placeholder="Ej. Boda azul noche"
          className={campo}
        />
      </div>

      <div>
        <label htmlFor="descripcion" className="block text-xs font-semibold text-gray-700 mb-1.5">
          Descripción <span className="font-normal text-gray-400">(opcional)</span>
        </label>
        <textarea
          id="descripcion"
          value={descripcion}
          onChange={(e) => setDescripcion(e.target.value)}
          maxLength={300}
          rows={2}
          placeholder="Para qué estilo de cliente sirve, qué la hace distinta…"
          className={`${campo} resize-y`}
        />
      </div>

      <div>
        <p className="text-xs font-semibold text-gray-700 mb-1.5">¿Para qué eventos sirve?</p>
        <p className="text-[11px] text-gray-400 mb-2.5">
          Decide dónde sale en el catálogo. Sin marcar ninguno, sirve para todos.
        </p>
        <div className="flex flex-wrap gap-2">
          {ORDEN_TIPOS_EVENTO.map((t) => {
            const activo = tipos.includes(t);
            return (
              <button
                key={t}
                type="button"
                onClick={() => alternar(t)}
                aria-pressed={activo}
                className={`text-xs font-semibold rounded-full px-3.5 py-1.5 border transition-colors ${activo ? "bg-gray-900 text-white border-gray-900" : "border-gray-200 text-gray-600 hover:border-gray-300"}`}
              >
                {TIPOS_EVENTO[t]}
              </button>
            );
          })}
        </div>
      </div>

      {error && <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl px-4 py-3">{error}</p>}

      <button
        type="submit"
        disabled={pendiente || nombre.trim().length < 2}
        className="inline-flex items-center gap-2 bg-[#0D0D0F] text-white text-xs font-semibold px-6 py-3 rounded-xl hover:bg-black disabled:opacity-50 transition-colors"
      >
        {pendiente && <Loader2 className="w-4 h-4 animate-spin" />}
        Crear y pegar el código
      </button>
    </form>
  );
}
