"use client";

import { useState, useTransition } from "react";
import { desbloquearAccesoAnfitrion } from "@/lib/acciones-acceso-anfitrion";

/**
 * Cómo eligió el cliente recibir las confirmaciones, en la ficha del pedido: por WhatsApp (con su
 * número) o en su panel (con su usuario). Si se quedó sin intentos con el PIN, el equipo lo desbloquea.
 * El PIN no se ve ni aquí ni en ningún sitio: solo existe su hash.
 */
export default function AccesoDelAnfitrion({
  pedidoId,
  canal,
  whatsapp,
  acceso,
  urlEntrada,
}: {
  pedidoId: string;
  canal: "whatsapp" | "panel" | null;
  whatsapp: string;
  /** `bloqueado`: lo calcula la ficha (servidor), que sabe qué hora es; aquí solo se enseña. */
  acceso: { usuario: string; telefono: string; bloqueado: boolean; bloqueadoHasta: string | null; ultimoAcceso: string | null } | null;
  urlEntrada: string;
}) {
  const [pendiente, empezar] = useTransition();
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);

  const bloqueado = !!acceso?.bloqueado;

  const desbloquear = () =>
    empezar(async () => {
      const r = await desbloquearAccesoAnfitrion(pedidoId);
      setMensaje(r.ok ? { ok: true, texto: "Desbloqueado: ya puede volver a intentarlo." } : { ok: false, texto: r.error });
    });

  const fecha = (iso: string | null) =>
    iso ? new Date(iso).toLocaleString("es-DO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Santo_Domingo" }) : null;

  return (
    <div className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm">
      <h2 className="font-serif text-lg text-gray-900 mb-1">Cómo recibe las confirmaciones</h2>

      {!canal && (
        <p className="text-xs text-gray-500">
          El cliente todavía no eligió (o su formulario es de antes de esta opción): se usa el WhatsApp del pedido.
        </p>
      )}

      {canal === "whatsapp" && (
        <p className="text-sm text-gray-700">
          💬 Por <strong>WhatsApp</strong>{whatsapp ? <> · <span className="font-mono">{whatsapp}</span></> : null}
        </p>
      )}

      {canal === "panel" && (
        <div className="space-y-2">
          <p className="text-sm text-gray-700">
            📲 En su <strong>panel de Invifty</strong> (sin avisos por WhatsApp a los invitados).
          </p>
          {acceso ? (
            <>
              <p className="text-xs text-gray-600">
                Usuario <span className="font-mono font-semibold">{acceso.usuario}</span> · teléfono{" "}
                <span className="font-mono">{acceso.telefono}</span> · entra en{" "}
                <span className="font-mono">{urlEntrada}</span>
              </p>
              <p className="text-xs text-gray-500">
                {acceso.ultimoAcceso ? `Último ingreso: ${fecha(acceso.ultimoAcceso)}.` : "Todavía no ha entrado."}
                {" "}El PIN no se puede ver: solo él lo sabe.
              </p>
              {bloqueado && (
                <div className="flex flex-wrap items-center gap-3 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2">
                  <span className="text-xs text-amber-900">
                    🔒 Bloqueado por intentos fallidos hasta {fecha(acceso.bloqueadoHasta)}.
                  </span>
                  <button
                    type="button"
                    onClick={desbloquear}
                    disabled={pendiente}
                    className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white disabled:opacity-60"
                  >
                    {pendiente ? "Desbloqueando…" : "Desbloquear"}
                  </button>
                </div>
              )}
              {mensaje && (
                <p role={mensaje.ok ? "status" : "alert"} className={`text-xs ${mensaje.ok ? "text-emerald-700" : "text-red-600"}`}>
                  {mensaje.texto}
                </p>
              )}
              <p className="text-[11px] text-gray-400">
                Si olvidó su PIN, mándale el enlace secreto de su panel (más abajo): sirve igual.
              </p>
            </>
          ) : (
            <p className="text-xs text-red-600">Eligió el panel pero no hay un acceso guardado. Pídele que complete su formulario.</p>
          )}
        </div>
      )}
    </div>
  );
}
