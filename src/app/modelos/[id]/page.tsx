import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Renderizador from "@/components/invitacion/Renderizador";
import { ProveedorInvitacion } from "@/components/invitacion/base/Contexto";
import { SelectorPlan } from "@/components/modelos/SelectorEvento";
import { datosDeModelo, esTipoDeEvento, fotosDeModelo } from "@/config/modelos";
import { PLANTILLAS } from "@/config/plantillas";
import { urlFuentes } from "@/config/diseno";
import { CATALOGO, ORDEN_PLANES, TIPOS_EVENTO } from "@/lib/planes";
import type { Plan, TipoEvento } from "@/lib/tipos";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Modelo de invitación — Invifty",
  robots: { index: false, follow: false },
};

/**
 * UN MODELO EN VIVO, con datos de ejemplo del evento elegido y las secciones
 * que el plan elegido incluye. Público y sin datos reales.
 *
 * Las confirmaciones que se envíen aquí NO se guardan: el proveedor marca la
 * invitación como vista previa (igual que la del editor).
 */
export default async function ModeloEnVivo({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ evento?: string; plan?: string }>;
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

      <header className="sticky top-0 z-[200] bg-white/95 backdrop-blur border-b border-gray-200 font-sans">
        <div className="max-w-5xl mx-auto px-5 py-2.5 flex flex-wrap items-center gap-x-5 gap-y-2">
          <Link href={`/modelos?evento=${evento}&plan=${plan}`} className="text-xs font-semibold text-gray-700 hover:text-gray-900">
            ← Modelos
          </Link>
          <p className="text-xs text-gray-500 min-w-0 truncate">
            <span className="font-semibold text-gray-900">{meta.nombre}</span> · Ejemplo: {TIPOS_EVENTO[evento]} · Plan{" "}
            {CATALOGO[plan].nombre}
          </p>
          <div className="ml-auto min-w-0 max-w-full">
            <SelectorPlan base={`/modelos/${id}`} evento={evento} plan={plan} />
          </div>
        </div>
      </header>

      <ProveedorInvitacion slug="" esBorrador>
        <Renderizador plantilla={id} datos={datos} fotos={fotos} />
      </ProveedorInvitacion>
    </>
  );
}
