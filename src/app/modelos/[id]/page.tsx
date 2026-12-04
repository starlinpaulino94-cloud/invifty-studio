import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Renderizador from "@/components/invitacion/Renderizador";
import { ProveedorInvitacion } from "@/components/invitacion/base/Contexto";
import BarraDeModelo from "@/components/modelos/BarraDeModelo";
import { datosDeModelo, esTipoDeEvento, fotosDeModelo } from "@/config/modelos";
import { PLANTILLAS } from "@/config/plantillas";
import { urlFuentes } from "@/config/diseno";
import { ORDEN_PLANES } from "@/lib/planes";
import { codigoDeEnlace } from "@/lib/agencias";
import type { Plan, TipoEvento } from "@/lib/tipos";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Modelo de invitación — Invifty",
  robots: { index: false, follow: false },
};

/**
 * UN MODELO EN VIVO, con datos de ejemplo del evento elegido. Público y sin
 * datos reales ni precios. (Los enlaces viejos con ?plan= siguen funcionando:
 * el plan solo decide qué secciones de ejemplo se ven.)
 *
 * Las confirmaciones que se envíen aquí NO se guardan: el proveedor marca la
 * invitación como vista previa (igual que la del editor).
 */
export default async function ModeloEnVivo({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ evento?: string; plan?: string; ag?: string }>;
}) {
  const { id } = await params;
  const q = await searchParams;
  const meta = PLANTILLAS.find((p) => p.id === id);
  if (!meta) notFound();

  const evento: TipoEvento = esTipoDeEvento(q.evento) ? q.evento : "boda";
  const plan: Plan = (ORDEN_PLANES as string[]).includes(q.plan ?? "") ? (q.plan as Plan) : "popular";

  const datos = datosDeModelo(evento, id, plan);
  const fotos = fotosDeModelo(evento, id);

  return (
    <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      <link rel="stylesheet" href={urlFuentes(datos.tipografia)} />

      <BarraDeModelo id={id} nombre={meta.nombre} evento={evento} agencia={codigoDeEnlace(q.ag)} />

      <ProveedorInvitacion slug="" esBorrador>
        <Renderizador plantilla={id} datos={datos} fotos={fotos} />
      </ProveedorInvitacion>
    </>
  );
}
