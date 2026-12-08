"use client";

import { useRef, useState, useTransition } from "react";
import { AlertTriangle, Loader2, Sparkles } from "lucide-react";
import { crearPedidoDesdeFormulario } from "@/lib/acciones";

/**
 * El formulario de «Crear pedido». Manda los datos al servidor a mano (no con
 * `action=`) por dos razones:
 *  · React vacía los campos de un formulario cuando su acción termina: con un
 *    error de dato, quien escribió perdería TODO. Así se conserva.
 *  · El error (un WhatsApp corto, un número que ya es de otra persona…) se
 *    muestra aquí, junto al botón, en vez de la pantalla genérica de error.
 * Mientras guarda, el botón se bloquea: un doble clic no crea dos pedidos.
 */
export default function FormularioNuevoPedido({ children }: { children: React.ReactNode }) {
  const [pendiente, empezar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const aviso = useRef<HTMLParagraphElement>(null);

  const enviar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    if (pendiente) return;
    const datos = new FormData(ev.currentTarget);
    setError(null);
    empezar(async () => {
      // Si todo sale bien, el servidor redirige a la ficha del pedido y no vuelve aquí.
      const r = await crearPedidoDesdeFormulario(datos);
      setError(r.error);
      requestAnimationFrame(() => aviso.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
    });
  };

  return (
    <form onSubmit={enviar} className="space-y-8" aria-busy={pendiente}>
      {children}

      {error && (
        <p
          ref={aviso}
          role="alert"
          className="flex items-start gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            <strong className="font-semibold">No se creó el pedido.</strong> {error}
            <span className="block text-xs text-red-600/80 mt-1">Lo que escribiste sigue aquí: corrígelo y vuelve a guardar.</span>
          </span>
        </p>
      )}

      <button
        type="submit"
        disabled={pendiente}
        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#0D0D0F] text-white text-sm font-semibold px-8 py-4 rounded-xl hover:bg-black transition-all active:scale-[0.98] disabled:opacity-60"
      >
        {pendiente ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-[#D4AF37]" />}
        {pendiente ? "Guardando…" : "Guardar y generar formulario"}
      </button>
    </form>
  );
}
