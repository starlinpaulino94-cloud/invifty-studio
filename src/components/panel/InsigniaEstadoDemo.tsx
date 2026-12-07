import { ROTULO_ESTADO, type EstadoDemo } from "@/lib/demos-agencia";

const ESTILO: Record<EstadoDemo, string> = {
  preparando: "bg-gray-100 text-gray-600",
  enviada: "bg-sky-50 text-sky-700",
  vista: "bg-indigo-50 text-indigo-700",
  seguimiento: "bg-amber-50 text-amber-700",
  ganada: "bg-emerald-50 text-emerald-700",
  perdida: "bg-red-50 text-red-600",
};

/** El estado de una demo como etiqueta de color. */
export default function InsigniaEstadoDemo({ estado }: { estado: EstadoDemo }) {
  return (
    <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-full whitespace-nowrap ${ESTILO[estado]}`}>
      {ROTULO_ESTADO[estado]}
    </span>
  );
}
