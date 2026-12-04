"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Send } from "lucide-react";
import { enviarFormularioDePedido } from "@/lib/acciones-eleccion";

/**
 * «Enviar formulario» de un pedido que el cliente eligió solo. Con pago
 * confirmado es un clic; sin pago, pide el motivo (queda en la auditoría).
 */
export default function EnviarFormulario({ pedidoId, hayPago }: { pedidoId: string; hayPago: boolean }) {
  const router = useRouter();
  const [ocupado, empezar] = useTransition();
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState("");
  // La agencia no tiene cupo: el pedido queda pendiente de aprobación hasta que el equipo lo autorice con motivo.
  const [sinCupo, setSinCupo] = useState(false);
  const [autorizacion, setAutorizacion] = useState("");

  const enviar = () =>
    empezar(async () => {
      setError("");
      const r = await enviarFormularioDePedido(pedidoId, hayPago ? undefined : motivo, sinCupo ? autorizacion : undefined);
      if (!r.ok) {
        if (r.pendienteDeCupo) setSinCupo(true);
        return setError(r.error ?? "No se pudo enviar.");
      }
      router.replace(`/panel/pedidos/${pedidoId}?nuevo=1`);
      router.refresh();
    });

  return (
    <div className="space-y-3">
      {!hayPago && (
        <div>
          <label htmlFor="motivo-envio" className="block text-xs font-semibold text-gray-600 mb-1">
            Sin pago confirmado: ¿por qué se envía igual?
          </label>
          <input
            id="motivo-envio"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            maxLength={300}
            placeholder="Ej.: la agencia pagará el paquete hoy"
            className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 focus:border-gray-900 outline-none"
          />
        </div>
      )}
      {sinCupo && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
          <label htmlFor="autorizacion-cupo" className="block text-xs font-semibold text-amber-900 mb-1">
            Pendiente de aprobación: la agencia no tiene cupos. Para enviarlo igual, escribe el motivo
          </label>
          <input
            id="autorizacion-cupo"
            value={autorizacion}
            onChange={(e) => setAutorizacion(e.target.value)}
            maxLength={300}
            placeholder="Ej.: pagará el paquete el viernes"
            className="w-full text-sm border border-amber-200 bg-white rounded-xl px-3 py-2 focus:border-gray-900 outline-none"
          />
          <p className="text-[11px] text-amber-800 mt-1">Su saldo quedará en negativo y se avisa en su ficha. Queda en el libro y en la auditoría.</p>
        </div>
      )}
      <button
        type="button"
        onClick={enviar}
        disabled={ocupado || (!hayPago && motivo.trim().length < 5) || (sinCupo && autorizacion.trim().length < 5)}
        className="inline-flex items-center gap-2 text-sm font-semibold bg-[#0D0D0F] text-white px-5 py-2.5 rounded-xl hover:bg-black disabled:opacity-50"
      >
        {ocupado ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 text-[#D4AF37]" />}
        {sinCupo ? "Autorizar y enviar formulario" : "Enviar formulario"}
      </button>
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
