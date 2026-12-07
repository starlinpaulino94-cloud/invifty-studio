import { notFound } from "next/navigation";
import { headers } from "next/headers";
import type { Metadata } from "next";
import Renderizador from "@/components/invitacion/Renderizador";
import CodigoPropio from "@/components/invitacion/CodigoPropio";
import { ProveedorInvitacion } from "@/components/invitacion/base/Contexto";
import { datosDeModelo, esTipoDeEvento, fotosDeModelo } from "@/config/modelos";
import { PLANTILLAS } from "@/config/plantillas";
import { demoDeAgencia } from "@/config/demos-agencias";
import { urlFuentes } from "@/config/diseno";
import { FOTOS_DEMO_LUJO, htmlDemoLujo, limpiarPara } from "@/lib/demo-lujo";

export const dynamic = "force-dynamic";

/** Sin la plataforma en el título ni en la descripción, y sin índice: solo para quien tiene el enlace. */
export async function generateMetadata({ params }: { params: Promise<{ agencia: string }> }): Promise<Metadata> {
  const { agencia } = await params;
  const demo = demoDeAgencia(agencia);
  return {
    title: demo
      ? demo.diseno === "lujo"
        ? "Isabella & Mateo — Nos casamos"
        : `Invitación de muestra — ${demo.creditos.nombre}`
      : "Invitación de muestra",
    // Sin esto heredaría la descripción del layout, que nombra a la plataforma.
    description: "Invitación digital de muestra.",
    robots: { index: false, follow: false },
  };
}

/** El origen de esta misma petición, para que las fotos del iframe aislado lleven dirección absoluta. */
async function origenDePeticion(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/**
 * LA DEMO DE UNA AGENCIA: una invitación de muestra, con datos inventados,
 * que cierra con los créditos de la agencia (logo y contacto). Pública para
 * quien tiene el enlace; no lleva barra del catálogo, aviso de borrador ni
 * mención de la plataforma. Las confirmaciones que se envíen aquí NO se
 * guardan (la vista previa las descarta).
 *
 * Diseño "lujo" (el que se manda): la invitación a medida de lib/demo-lujo.
 * `?para=Familia Pérez` la personaliza con el nombre del invitado.
 *
 * Diseño "plantilla": una plantilla del catálogo; ?plantilla= y ?evento=
 * permiten enseñar otro diseño sin tocar nada.
 */
export default async function DemoDeAgencia({
  params,
  searchParams,
}: {
  params: Promise<{ agencia: string }>;
  searchParams: Promise<{ plantilla?: string; evento?: string; para?: string }>;
}) {
  const { agencia } = await params;
  const q = await searchParams;
  const demo = demoDeAgencia(agencia);
  if (!demo) notFound();

  if (demo.diseno === "lujo") {
    const origen = await origenDePeticion();
    const html = htmlDemoLujo({ creditos: demo.creditos, logoDataUri: demo.logoDataUri, para: limpiarPara(q.para) });
    const datos = { ...datosDeModelo("boda", "editorial", "popular"), titulo: "Isabella & Mateo" };
    const fotos = FOTOS_DEMO_LUJO.map((n) => ({ nombre: `${n}.webp`, url: `${origen}/muestra/${n}.webp` }));
    return (
      <ProveedorInvitacion slug="" esBorrador>
        <CodigoPropio html={html} datos={datos} fotos={fotos} />
      </ProveedorInvitacion>
    );
  }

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
