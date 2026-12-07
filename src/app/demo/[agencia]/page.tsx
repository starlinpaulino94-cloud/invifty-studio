import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Renderizador from "@/components/invitacion/Renderizador";
import { ProveedorInvitacion } from "@/components/invitacion/base/Contexto";
import { datosDeModelo, esTipoDeEvento, fotosDeModelo } from "@/config/modelos";
import { PLANTILLAS } from "@/config/plantillas";
import { demoDeAgencia } from "@/config/demos-agencias";
import { urlFuentes } from "@/config/diseno";

export const dynamic = "force-dynamic";

/** Sin Invifty en el título: la demo es de la agencia. Y sin índice: solo para quien tiene el enlace. */
export async function generateMetadata({ params }: { params: Promise<{ agencia: string }> }): Promise<Metadata> {
  const { agencia } = await params;
  const demo = demoDeAgencia(agencia);
  return {
    title: demo ? `Invitación de muestra — ${demo.creditos.nombre}` : "Invitación de muestra",
    // Sin esto heredaría la descripción del layout, que nombra a la plataforma.
    description: "Invitación digital de muestra.",
    robots: { index: false, follow: false },
  };
}

/**
 * LA DEMO DE UNA AGENCIA: una invitación de muestra, con datos de ejemplo,
 * que cierra con los créditos de la agencia (logo y contacto). Pública para
 * quien tiene el enlace; no lleva barra del catálogo, aviso de borrador ni
 * mención de la plataforma.
 *
 * Por defecto usa la plantilla y el evento que le tocan a esa agencia
 * (config/demos-agencias.ts); ?plantilla= y ?evento= permiten enseñarle
 * otro diseño sin tocar nada. Las confirmaciones que se envíen aquí NO se
 * guardan (la vista previa las descarta).
 */
export default async function DemoDeAgencia({
  params,
  searchParams,
}: {
  params: Promise<{ agencia: string }>;
  searchParams: Promise<{ plantilla?: string; evento?: string }>;
}) {
  const { agencia } = await params;
  const q = await searchParams;
  const demo = demoDeAgencia(agencia);
  if (!demo) notFound();

  const id = PLANTILLAS.some((p) => p.id === q.plantilla) ? (q.plantilla as string) : demo.plantilla;
  const evento = esTipoDeEvento(q.evento) ? q.evento : demo.evento;

  // Plan completo: así la muestra enseña todas las secciones.
  const datos = datosDeModelo(evento, id, "popular");
  const fotos = fotosDeModelo(evento, id);

  return (
    <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      <link rel="stylesheet" href={urlFuentes(datos.tipografia)} />

      <ProveedorInvitacion slug="" esBorrador creditos={demo.creditos}>
        <Renderizador plantilla={id} datos={datos} fotos={fotos} />
      </ProveedorInvitacion>
    </>
  );
}
