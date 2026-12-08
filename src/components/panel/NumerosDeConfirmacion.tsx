"use client";

import { Plus, Trash2 } from "lucide-react";
import { MAX_DESTINATARIOS, MAX_NOMBRE_DESTINATARIO, type DestinatarioWhatsApp } from "@/lib/rsvp";

/**
 * Más números de WhatsApp que reciben los avisos de confirmación, además del principal.
 * Se guardan tal cual se escriben (solo dígitos); el servidor los limpia otra vez al guardar
 * (sin repetir, solo válidos, con tope) y la invitación enseña un botón de aviso por número.
 */
export default function NumerosDeConfirmacion({
  principal,
  adicionales,
  alCambiar,
  etiqueta,
  campo,
}: {
  /** El número principal, para contar el tope. */
  principal: string;
  adicionales: DestinatarioWhatsApp[];
  alCambiar: (nuevos: DestinatarioWhatsApp[]) => void;
  /** Clases de la etiqueta y del campo del editor, para verse igual que el resto. */
  etiqueta: string;
  campo: string;
}) {
  const usados = (principal.trim() ? 1 : 0) + adicionales.length;
  const caben = usados < MAX_DESTINATARIOS;

  const cambiar = (i: number, parte: Partial<DestinatarioWhatsApp>) =>
    alCambiar(adicionales.map((d, j) => (j === i ? { ...d, ...parte } : d)));

  return (
    <div className="mt-4">
      <label className={etiqueta}>Otros números que reciben las confirmaciones</label>
      {adicionales.length > 0 && (
        <ul className="space-y-2 mb-2">
          {adicionales.map((d, i) => (
            <li key={i} className="grid grid-cols-[1fr_1.4fr_auto] gap-2 items-center">
              <input
                value={d.nombre}
                maxLength={MAX_NOMBRE_DESTINATARIO}
                onChange={(e) => cambiar(i, { nombre: e.target.value })}
                className={campo}
                placeholder="Nombre (Ana)"
                aria-label={`Nombre del número ${i + 2}`}
              />
              <input
                value={d.numero}
                onChange={(e) => cambiar(i, { numero: e.target.value.replace(/\D/g, "") })}
                className={campo}
                placeholder="18091234567"
                inputMode="tel"
                aria-label={`Número ${i + 2}`}
              />
              <button
                type="button"
                onClick={() => alCambiar(adicionales.filter((_, j) => j !== i))}
                aria-label={`Quitar el número ${i + 2}`}
                className="p-2 text-gray-400 hover:text-red-600"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        onClick={() => alCambiar([...adicionales, { nombre: "", numero: "" }])}
        disabled={!caben}
        className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl border border-gray-200 hover:border-gray-900 text-gray-700 disabled:opacity-40"
      >
        <Plus className="w-3.5 h-3.5 text-[#B08D2A]" /> Agregar otro número
      </button>
      <p className="text-[11px] text-gray-400 mt-1.5 leading-relaxed">
        Hasta {MAX_DESTINATARIOS} en total. Al confirmar, el invitado ve un botón de aviso por cada número (un enlace de WhatsApp
        solo abre un chat: no se puede mandar a todos de un solo toque). Los vacíos o repetidos se descartan al guardar.
      </p>
    </div>
  );
}
