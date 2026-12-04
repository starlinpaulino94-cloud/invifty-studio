"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { aprobarSolicitudCupos, rechazarSolicitudCupos } from "@/lib/acciones-cupos";
import { PRECIO_MAYORISTA_SUGERIDO } from "@/config/mayorista";
import { PLANES } from "@/lib/planes";
import { ESTADO_SOLICITUD } from "@/lib/venta-agencia";
import type { Plan } from "@/lib/tipos";

export interface SolicitudFila {
  id: string; plan: string; cantidad: number; nota: string | null; estado: string; motivo_rechazo: string | null; creado_en: string; resuelta_en: string | null;
}

const campo = "border border-gray-200 focus:border-[#D4AF37] rounded-xl px-3 py-2 text-sm bg-white focus:outline-none";

function Fila({ s }: { s: SolicitudFila }) {
  const router = useRouter();
  const [ocupado, empezar] = useTransition();
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [cantidad, setCantidad] = useState(String(s.cantidad));
  const [precio, setPrecio] = useState(String(PRECIO_MAYORISTA_SUGERIDO[s.plan as Plan] ?? ""));
  const nombre = PLANES[s.plan as Plan]?.nombre ?? s.plan;

  return (
    <li className="py-3 space-y-2">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <span className="text-sm"><strong>{s.cantidad} × {nombre}</strong>{s.nota ? <span className="text-gray-500"> — «{s.nota}»</span> : null}
          <span className="block text-[11px] text-gray-400">{new Date(s.creado_en).toLocaleDateString("es-DO", { day: "numeric", month: "short", year: "numeric" })}</span></span>
        <span className="text-[11px] text-gray-500">{ESTADO_SOLICITUD[s.estado]?.texto ?? s.estado}</span>
      </div>
      {s.estado === "pendiente" && !rechazando && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-[11px] text-gray-500">Cantidad
            <input type="number" min={1} max={10000} value={cantidad} onChange={(e) => setCantidad(e.target.value)} className={`${campo} block w-24 mt-0.5`} />
          </label>
          <label className="text-[11px] text-gray-500">Precio c/u (RD$)
            <input type="number" min={0} step="0.01" value={precio} onChange={(e) => setPrecio(e.target.value)} className={`${campo} block w-28 mt-0.5`} />
          </label>
          <button
            type="button" disabled={ocupado}
            onClick={() => empezar(async () => {
              setError(""); setAviso("");
              const d = new FormData(); d.set("cantidad", cantidad); d.set("precio_unitario", precio);
              const r = await aprobarSolicitudCupos(s.id, d);
              if (!r.ok) return setError(r.error ?? "No se pudo aprobar.");
              setAviso(r.aviso ?? "");
              router.refresh();
            })}
            className="inline-flex items-center gap-1.5 text-xs font-semibold bg-[#0D0D0F] text-white rounded-xl px-3 py-2.5 disabled:opacity-50"
          >
            {ocupado && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Aprobar y sumar cupos
          </button>
          <button type="button" onClick={() => setRechazando(true)} className="text-xs font-semibold text-red-600 hover:underline px-2 py-2.5">Rechazar</button>
        </div>
      )}
      {s.estado === "pendiente" && rechazando && (
        <div className="flex flex-wrap items-center gap-2">
          <input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={300} placeholder="Motivo (la agencia lo verá)" aria-label="Motivo del rechazo" className={`${campo} flex-1 min-w-[12rem]`} />
          <button
            type="button" disabled={ocupado || motivo.trim().length < 5}
            onClick={() => empezar(async () => {
              setError("");
              const r = await rechazarSolicitudCupos(s.id, motivo);
              if (!r.ok) return setError(r.error ?? "No se pudo rechazar.");
              router.refresh();
            })}
            className="text-xs font-semibold bg-red-600 text-white rounded-xl px-3 py-2.5 disabled:opacity-50"
          >Confirmar rechazo</button>
          <button type="button" onClick={() => setRechazando(false)} className="text-xs text-gray-500">Cancelar</button>
        </div>
      )}
      {s.estado === "rechazada" && s.motivo_rechazo && <p className="text-xs text-gray-500">Motivo: {s.motivo_rechazo}</p>}
      {aviso && <p role="status" className="text-xs text-amber-700">{aviso}</p>}
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    </li>
  );
}

/** Las solicitudes de cupos de la agencia: el equipo las aprueba (se vuelven paquete) o las rechaza con motivo. */
export default function SolicitudesCupos({ solicitudes }: { solicitudes: SolicitudFila[] }) {
  const pendientes = solicitudes.filter((s) => s.estado === "pendiente");
  return (
    <section aria-label="Solicitudes de cupos" className={`rounded-2xl border p-5 shadow-sm ${pendientes.length ? "bg-amber-50 border-amber-200" : "bg-white border-gray-100"}`}>
      <h2 className="font-serif text-lg text-gray-900">Solicitudes de cupos{pendientes.length ? ` (${pendientes.length} por resolver)` : ""}</h2>
      {solicitudes.length === 0 ? (
        <p className="text-sm text-gray-500 mt-2">La agencia no ha pedido cupos.</p>
      ) : (
        <ul className="mt-2 divide-y divide-gray-100">{solicitudes.slice(0, 15).map((s) => <Fila key={s.id} s={s} />)}</ul>
      )}
    </section>
  );
}
