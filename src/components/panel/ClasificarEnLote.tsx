"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import SelectorCanal from "./SelectorCanal";
import { corregirCanalEnLote } from "@/lib/acciones-canales";

export interface FilaSinClasificar {
  id: string;
  cliente: string;
  evento: string;
  fecha: string;
  comoNosConocio: string | null;
}

/** Marca varios pedidos y les pone el mismo canal, con un motivo. */
export default function ClasificarEnLote({
  filas,
  agencias,
}: {
  filas: FilaSinClasificar[];
  agencias: { id: string; nombre: string }[];
}) {
  const router = useRouter();
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [ocupado, empezar] = useTransition();
  const [error, setError] = useState("");
  const [hecho, setHecho] = useState("");

  const alternar = (id: string) =>
    setMarcados((previo) => {
      const nuevo = new Set(previo);
      if (nuevo.has(id)) nuevo.delete(id);
      else nuevo.add(id);
      return nuevo;
    });

  const todos = marcados.size === filas.length && filas.length > 0;

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        const datos = new FormData(e.currentTarget);
        empezar(async () => {
          setError("");
          setHecho("");
          const r = await corregirCanalEnLote(Array.from(marcados), datos);
          if (!r.ok) return setError(r.error ?? "No se pudo clasificar.");
          setHecho(`${r.cambiados ?? 0} pedido${r.cambiados === 1 ? "" : "s"} clasificado${r.cambiados === 1 ? "" : "s"}.`);
          setMarcados(new Set());
          router.refresh();
        });
      }}
    >
      <div className="bg-white border border-gray-100 rounded-2xl shadow-sm overflow-hidden">
        <label className="flex items-center gap-3 px-5 py-3 border-b border-gray-100 text-xs font-semibold text-gray-600 bg-gray-50">
          <input
            type="checkbox"
            checked={todos}
            onChange={() => setMarcados(todos ? new Set() : new Set(filas.map((f) => f.id)))}
            className="accent-[#D4AF37]"
          />
          Marcar todos ({filas.length})
        </label>
        <ul className="divide-y divide-gray-50 max-h-[28rem] overflow-y-auto">
          {filas.map((f) => (
            <li key={f.id} className="flex items-center gap-3 px-5 py-3">
              <input
                type="checkbox"
                checked={marcados.has(f.id)}
                onChange={() => alternar(f.id)}
                aria-label={`Marcar el pedido de ${f.cliente}`}
                className="accent-[#D4AF37]"
              />
              <div className="min-w-0 flex-1">
                <Link href={`/panel/pedidos/${f.id}`} className="text-sm font-semibold text-gray-900 hover:underline truncate block">
                  {f.cliente}
                </Link>
                <p className="text-xs text-gray-500 truncate">
                  {f.evento} · {f.fecha}
                  {f.comoNosConocio ? ` · dijo: «${f.comoNosConocio}»` : ""}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm space-y-4">
        <h2 className="font-serif text-lg text-gray-900">
          Poner este canal a los {marcados.size} marcado{marcados.size === 1 ? "" : "s"}
        </h2>
        <SelectorCanal agencias={agencias} idBase="lote" />
        <div>
          <label htmlFor="motivo-lote" className="block text-xs font-semibold text-gray-600 mb-1.5">Motivo *</label>
          <input
            id="motivo-lote"
            name="motivo"
            required
            minLength={5}
            maxLength={300}
            placeholder="Ej.: todos dijeron que llegaron por Instagram orgánico"
            className="w-full bg-white border border-gray-200 focus:border-[#D4AF37] rounded-xl px-4 py-3 text-sm focus:outline-none"
          />
        </div>
        {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
        {hecho && <p role="status" className="text-xs text-emerald-700">{hecho}</p>}
        <button
          type="submit"
          disabled={ocupado || marcados.size === 0}
          className="inline-flex items-center gap-2 text-sm font-semibold bg-[#0D0D0F] text-white px-6 py-3 rounded-xl hover:bg-black disabled:opacity-50"
        >
          {ocupado && <Loader2 className="w-4 h-4 animate-spin" />}
          Clasificar {marcados.size} pedido{marcados.size === 1 ? "" : "s"}
        </button>
      </div>
    </form>
  );
}
