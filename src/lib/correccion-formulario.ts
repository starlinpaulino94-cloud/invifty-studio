import type { SupabaseClient } from "@supabase/supabase-js";
import type { EstadoPedido, Plan, TipoEvento } from "./tipos";
import { PLANES, TIPOS_EVENTO } from "./planes";
import { limitarCompartido } from "./limite";
import { encolarAvisoEquipo } from "./avisos";
import { urlBase } from "./url";

/**
 * VOLVER A UN FORMULARIO YA ENVIADO
 * ==================================
 * El cliente que llegó al «Gracias» dejando preguntas sin llenar puede volver
 * con su mismo enlace, completarlas o corregirlas. Es opcional y no borra nada:
 * parte de lo que ya había guardado.
 *
 * Se cierra cuando la invitación ya está aprobada o entregada: a partir de ahí
 * un cambio en el formulario no llegaría a ningún sitio, y se pide por WhatsApp.
 */

const ESTADOS_ABIERTOS: EstadoPedido[] = [
  "nuevo", "formulario_enviado", "formulario_completado", "en_diseno", "revision_cliente",
];

export function puedeCorregirFormulario(
  estadoPedido: string,
  invitacionBloqueadaEn: string | null | undefined
): boolean {
  return ESTADOS_ABIERTOS.includes(estadoPedido as EstadoPedido) && !invitacionBloqueadaEn;
}

export async function correccionAbierta(
  admin: SupabaseClient,
  pedido: { id: string; estado: string }
): Promise<boolean> {
  const { data, error } = await admin
    .from("invitaciones")
    .select("bloqueada_en")
    .eq("pedido_id", pedido.id)
    .maybeSingle();
  // Sin poder comprobar el candado, no se abre.
  if (error) return false;
  return puedeCorregirFormulario(pedido.estado, data?.bloqueada_en as string | null | undefined);
}

/**
 * El equipo tiene que enterarse de que un formulario ya enviado cambió: puede
 * estar diseñando con lo anterior. Un aviso por pedido y hora, no uno por tecla.
 */
export async function avisarCorreccion(
  admin: SupabaseClient,
  pedido: {
    id: string;
    tipo_evento: string;
    plan: string;
    clientes?: { nombre?: string | null } | null;
  }
): Promise<void> {
  const freno = await limitarCompartido(admin, `correccion:${pedido.id}`, { max: 1, ventanaS: 60 * 60 });
  if (!freno.ok) return;
  await encolarAvisoEquipo(
    admin,
    "formulario_completado",
    {
      nombre: pedido.clientes?.nombre ?? "Cliente",
      detalle:
        "Volvió a su formulario y está agregando o cambiando datos: revisa las respuestas y las fotos · " +
        `${TIPOS_EVENTO[pedido.tipo_evento as TipoEvento]} · Plan ${PLANES[pedido.plan as Plan].nombre}`,
      rutaPanel: `/panel/pedidos/${pedido.id}`,
      urlBase: urlBase(),
    },
    { tipo: "pedido", id: pedido.id }
  );
}
