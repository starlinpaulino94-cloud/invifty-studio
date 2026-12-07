import { notFound } from "next/navigation";
import type { Metadata } from "next";
import PanelInvitados from "@/components/lista/PanelInvitados";
import { cargarLista } from "@/lib/cargar-lista";
import { urlBase } from "@/lib/url";

/**
 * EL PANEL DEL ANFITRIÓN
 * =======================
 * Lo que el cliente que pagó la invitación quiere ver: quién viene, quién
 * no, y —lo que más pregunta— a quién le falta contestar.
 *
 * Entra con un enlace secreto, sin cuenta ni contraseña, igual que el
 * formulario en /f/<token>. El anfitrión no es usuario del sistema: es el
 * cliente, y pedirle que se registre para ver su propia boda sobraría.
 *
 * `noindex` y sin caché: es la lista de invitados de una persona.
 */

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tus confirmaciones — Invifty",
  description: "Quién ha confirmado su asistencia a tu evento.",
  robots: { index: false, follow: false },
};

export default async function PaginaLista({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const d = await cargarLista(token);

  // Un token que no existe se trata como página inexistente, sin decir "ese
  // enlace no vale": no hay por qué confirmarle nada a quien esté probando.
  if (!d) notFound();

  return (
    <PanelInvitados
      token={token}
      galeria={d.incluye.galeria ? { abierta: d.incluye.galeriaAbierta } : null}
      mesaRegalos={d.incluye.regalos}
      qrIncluido={d.incluye.qr}
      mesas={d.mesas}
      recordatorios={
        d.incluye.recordatorios
          ? { fechaLimite: d.fechaLimiteRsvp, hogaresQueRespondieron: d.hogaresQueRespondieron }
          : null
      }
      titulo={d.titulo}
      fechaEvento={d.fechaEvento}
      publicada={d.publicada}
      invitados={d.invitados}
      invitadosCompletos={d.invitadosCompletos}
      respuestas={d.respuestas}
      hogaresAsignables={d.hogaresAsignables}
      cruce={d.cruce}
      slug={d.slug}
      urlInvitacion={`${urlBase()}/i/${d.slug}`}
      hogares={d.hogares}
      entradas={d.entradas}
      confirmadosPorHogar={d.confirmadosPorHogar}
      respuestasPorInvitado={d.respuestasPorInvitado}
      etiquetasRsvp={d.etiquetasRsvp}
    />
  );
}
