import { notFound } from "next/navigation";
import type { Metadata } from "next";
import CodigoPropio from "@/components/invitacion/CodigoPropio";
import { ProveedorInvitacion } from "@/components/invitacion/base/Contexto";
import BarraDeModelo from "@/components/modelos/BarraDeModelo";
import { datosDeModelo, esTipoDeEvento, fotosDeModelo } from "@/config/modelos";
import { contratoDePedido } from "@/lib/capacidades";
import { codigoDeEnlace } from "@/lib/agencias";
import { plantillaPublica, planDeMuestraHtml } from "@/lib/plantillas-publicas";
import { seccionesDelPedido } from "@/lib/secciones";
import type { Plan, TipoEvento } from "@/lib/tipos";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Modelo de invitación — Invifty",
  robots: { index: false, follow: false },
};

/**
 * UN DISEÑO A MEDIDA EN VIVO (una plantilla HTML aprobada por el equipo),
 * con datos de ejemplo del evento elegido y las secciones que el plan elegido
 * incluye. Solo se ve si el equipo la publicó en el catálogo; si no, 404.
 */
export default async function ModeloHtmlEnVivo({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ evento?: string; plan?: string; ag?: string }>;
}) {
  const { id } = await params;
  const q = await searchParams;
  const demo = await plantillaPublica(id);
  if (!demo) notFound();

  const evento: TipoEvento = esTipoDeEvento(q.evento) ? q.evento : (demo.tiposEvento.find(esTipoDeEvento) as TipoEvento | undefined) ?? "boda";
  // Sin ?plan=, el más completo: así se ven TODAS las secciones de la plantilla.
  const plan: Plan = planDeMuestraHtml(q.plan);

  // Los textos atados a datos del pedido toman el ejemplo del evento elegido.
  const datos = { ...datosDeModelo(evento, "editorial", plan), plantillaHtml: demo.plantillaHtml };
  const disponibles = seccionesDelPedido(contratoDePedido({ plan })).map((s) => s.id);

  return (
    <>
      <BarraDeModelo id={id} nombre={demo.nombre} evento={evento} agencia={codigoDeEnlace(q.ag)} />
      <ProveedorInvitacion slug="" esBorrador>
        <CodigoPropio
          html={demo.codigoHtml}
          datos={datos}
          fotos={fotosDeModelo(evento)}
          archivos={demo.archivos}
          seccionesDisponibles={disponibles}
        />
      </ProveedorInvitacion>
    </>
  );
}
