import { notFound } from "next/navigation";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { TIPOS_EVENTO, formatoFecha } from "@/lib/planes";
import { diasHasta } from "@/lib/vencimientos";
import type { TipoEvento } from "@/lib/tipos";
import MenuPedido from "@/components/portal/MenuPedido";

export const dynamic = "force-dynamic";

/**
 * El marco de UN evento en el portal: cabecera con el nombre y la cuenta regresiva, y el menú (barra de
 * abajo en el celular). El pedido se lee con la sesión del cliente: si no es suyo, 404 para todas las
 * pantallas de adentro.
 */
export default async function LayoutPedido({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await crearClienteServidor();
  const { data: pedido } = await supabase
    .from("pedidos")
    .select("id, tipo_evento, fecha_evento, invitaciones(datos)")
    .eq("id", id)
    .maybeSingle();
  if (!pedido) notFound();

  const titulo = (pedido.invitaciones as { datos: { titulo?: string } | null }[] | null)?.[0]?.datos?.titulo
    || TIPOS_EVENTO[pedido.tipo_evento as TipoEvento] || "Tu evento";
  const dias = pedido.fecha_evento ? diasHasta(pedido.fecha_evento as string) : NaN;
  const cuenta = Number.isNaN(dias) ? null : dias > 1 ? `Faltan ${dias} días` : dias === 1 ? "Es mañana" : dias === 0 ? "¡Es hoy!" : "Ya pasó";

  return (
    <div className="pb-24 md:pb-0">
      <header className="mb-5">
        <p className="text-[10px] uppercase tracking-[0.3em] text-[#D4AF37] font-semibold">{TIPOS_EVENTO[pedido.tipo_evento as TipoEvento] ?? pedido.tipo_evento}</p>
        <h1 className="font-serif text-2xl sm:text-3xl text-white leading-tight mt-0.5">{titulo}</h1>
        {pedido.fecha_evento && (
          <p className="text-white/50 text-sm mt-1">{formatoFecha(pedido.fecha_evento as string)}{cuenta ? ` · ${cuenta}` : ""}</p>
        )}
      </header>
      <MenuPedido base={`/portal/pedidos/${id}`} />
      {children}
    </div>
  );
}
