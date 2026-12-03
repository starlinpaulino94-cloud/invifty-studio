"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Loader2, Search } from "lucide-react";
import { invitacionesParaUsar, type InvitacionParaUsar } from "@/lib/acciones-plantillas-html";
import { PLANES, TIPOS_EVENTO } from "@/lib/planes";
import type { Plan, TipoEvento } from "@/lib/tipos";

/**
 * USAR LA PLANTILLA EN UNA INVITACIÓN
 * ====================================
 * Se elige la invitación (las más recientes que el cliente no ha aprobado y
 * bloqueado) y se abre su editor con la plantilla ya aplicada. Nada se
 * guarda hasta que el equipo revisa y pulsa «Guardar cambios».
 */
export default function UsarEnInvitacion({ plantillaId, motivo }: { plantillaId: string; motivo: string }) {
  const [lista, setLista] = useState<InvitacionParaUsar[] | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [texto, setTexto] = useState("");

  const abrir = async () => {
    setCargando(true);
    setError("");
    const r = await invitacionesParaUsar();
    setCargando(false);
    if (r.ok) setLista(r.invitaciones);
    else setError(r.error);
  };

  const visibles = useMemo(() => {
    const t = texto.trim().toLowerCase();
    if (!t) return lista ?? [];
    return (lista ?? []).filter((i) => `${i.cliente} ${i.slug}`.toLowerCase().includes(t));
  }, [lista, texto]);

  // `motivo` viene lleno cuando todavía no se puede usar (sin guardar, sin convertir).
  if (motivo) {
    return <p className="text-xs text-gray-500">{motivo}</p>;
  }

  if (!lista) {
    return (
      <div>
        <button
          onClick={abrir}
          disabled={cargando}
          className="inline-flex items-center gap-2 bg-[#0D0D0F] text-white text-xs font-semibold px-5 py-2.5 rounded-xl hover:bg-black disabled:opacity-60"
        >
          {cargando ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4 text-[#D4AF37]" />}
          Elegir una invitación
        </button>
        {error && <p className="text-xs text-red-600 mt-2">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Buscar por cliente o dirección"
          aria-label="Buscar invitación"
          className="w-full bg-white border border-gray-200 focus:border-[#D4AF37] rounded-lg pl-9 pr-3 py-2 text-sm focus:outline-none"
        />
      </div>
      {visibles.length === 0 ? (
        <p className="text-xs text-gray-400 py-2">
          {lista.length === 0 ? "No hay invitaciones disponibles: crea un pedido primero." : "Ninguna invitación coincide."}
        </p>
      ) : (
        <ul className="max-h-72 overflow-y-auto divide-y divide-gray-100 border border-gray-100 rounded-xl">
          {visibles.map((i) => (
            <li key={i.id}>
              <Link
                href={`/panel/invitaciones/${i.id}?plantilla=${plantillaId}`}
                className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-gray-50 transition-colors"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-gray-900 truncate">{i.cliente}</span>
                  <span className="block text-[11px] text-gray-400 truncate">
                    {TIPOS_EVENTO[i.tipoEvento as TipoEvento] ?? i.tipoEvento}
                    {PLANES[i.plan as Plan] ? ` · Plan ${PLANES[i.plan as Plan].nombre}` : ""} · {i.estado}
                    {i.esCodigo ? " · ya es de código propio" : ""}
                  </span>
                </span>
                <ArrowRight className="w-4 h-4 text-[#D4AF37] shrink-0" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
