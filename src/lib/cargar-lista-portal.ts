import { crearClienteServidor } from "./supabase/servidor";
import { cargarLista, type DatosDeLista } from "./cargar-lista";

/**
 * LA LISTA DESDE EL PORTAL DEL CLIENTE
 * =====================================
 * El pedido y su invitación se leen con la SESIÓN del cliente: si el RLS multicuenta no reconoce el pedido
 * como suyo, no hay pedido (404) y nunca se llega al token de la lista. Solo después, con el token que la
 * propia base entregó a esa cuenta, se carga la lista con la misma función que usa el enlace
 * `/lista/<token>` (cargarLista). Así el portal y el enlace muestran exactamente lo mismo.
 */

export interface PedidoDelHub {
  id: string;
  tipo_evento: string;
  plan: string;
  estado: string;
  fecha_evento: string | null;
  fecha_vencimiento: string | null;
}

export async function cargarListaDelPortal(
  pedidoId: string
): Promise<{ pedido: PedidoDelHub; lista: DatosDeLista | null } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(pedidoId)) return null;
  const supabase = await crearClienteServidor();
  const { data } = await supabase
    .from("pedidos")
    .select("id, tipo_evento, plan, estado, fecha_evento, fecha_vencimiento, invitaciones(token_lista)")
    .eq("id", pedidoId)
    .maybeSingle();
  if (!data) return null;
  const token = (data.invitaciones as { token_lista: string | null }[] | null)?.[0]?.token_lista ?? null;
  const { invitaciones: _i, ...pedido } = data as typeof data & { invitaciones: unknown };
  return { pedido: pedido as PedidoDelHub, lista: token ? await cargarLista(token) : null };
}
