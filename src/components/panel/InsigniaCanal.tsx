import { etiquetaDeCanal, esCanal, type Canal } from "@/lib/canales";

/** Un chip con el canal de un pedido («Agencia · eventos-luna»). Sin clasificar se nota: pide limpieza. */
const COLOR: Record<Canal, string> = {
  agencia: "bg-violet-100 text-violet-700",
  anuncio: "bg-pink-100 text-pink-700",
  web: "bg-sky-100 text-sky-700",
  referido: "bg-emerald-100 text-emerald-700",
  directo: "bg-gray-100 text-gray-600",
  sin_clasificar: "bg-amber-50 text-amber-700 border border-amber-200",
};

export default function InsigniaCanal({
  canal,
  detalle,
  compacta = false,
}: {
  canal?: string | null;
  detalle?: string | null;
  compacta?: boolean;
}) {
  const c: Canal = esCanal(canal) ? canal : "sin_clasificar";
  return (
    <span
      className={`inline-flex items-center rounded-full font-medium max-w-full truncate ${COLOR[c]} ${
        compacta ? "text-[10px] px-2 py-0.5" : "text-[11px] px-2.5 py-1"
      }`}
      title={etiquetaDeCanal(c, detalle)}
    >
      {etiquetaDeCanal(c, detalle)}
    </span>
  );
}
