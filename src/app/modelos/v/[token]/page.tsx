import { notFound } from "next/navigation";
import type { Metadata } from "next";
import CodigoPropio from "@/components/invitacion/CodigoPropio";
import { ProveedorInvitacion } from "@/components/invitacion/base/Contexto";
import RegistrarVistaEnlace from "@/components/modelos/RegistrarVistaEnlace";
import { datosDeModelo, esTipoDeEvento, fotosDeModelo } from "@/config/modelos";
import { EVENTO_EN_FRASE } from "@/config/vitrina";
import { contratoDePedido } from "@/lib/capacidades";
import { planDeMuestraHtml, plantillaPorEnlace } from "@/lib/plantillas-publicas";
import { seccionesDelPedido } from "@/lib/secciones";
import type { TipoEvento } from "@/lib/tipos";

export const dynamic = "force-dynamic";

// Un enlace privado no se indexa ni se sigue: es para quien lo recibió.
export const metadata: Metadata = {
  title: "Diseño de invitación",
  robots: { index: false, follow: false, nocache: true },
};

/**
 * UN DISEÑO ENVIADO EN PRIVADO
 * =============================
 * Lo que abre el enlace `/modelos/v/<token>` que el equipo manda a una persona
 * o agencia. Muestra el diseño de la plantilla con datos de ejemplo del evento
 * y todas sus secciones (plan más completo), solo para mirar: sin botón de
 * elegir, sin catálogo y sin precios. No hace falta que la plantilla esté
 * publicada: el token es el permiso, y el equipo puede revocarlo.
 */
export default async function DisenoEnviado({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ evento?: string; plan?: string }>;
}) {
  const { token } = await params;
  const q = await searchParams;
  const demo = await plantillaPorEnlace(token);
  if (!demo) notFound();

  const evento: TipoEvento = esTipoDeEvento(q.evento)
    ? q.evento
    : esTipoDeEvento(demo.evento ?? undefined)
      ? (demo.evento as TipoEvento)
      : ((demo.tiposEvento.find(esTipoDeEvento) as TipoEvento | undefined) ?? "boda");
  const plan = planDeMuestraHtml(q.plan);

  const datos = { ...datosDeModelo(evento, "editorial", plan), plantillaHtml: demo.plantillaHtml };
  const disponibles = seccionesDelPedido(contratoDePedido({ plan })).map((s) => s.id);

  return (
    <>
      <RegistrarVistaEnlace token={token} />
      <header className="sticky top-0 z-[200] bg-[#0B0B0C]/92 backdrop-blur-md border-b border-white/10 font-sans text-[#F6F3EC]">
        <div className="max-w-5xl mx-auto px-4 sm:px-5 py-2.5">
          <p className="text-xs text-[#A29A8A] truncate">
            <span className="font-semibold text-[#F6F3EC]">{demo.nombre}</span>
            <span> · Ejemplo de {EVENTO_EN_FRASE[evento].toLowerCase()} · Toca para abrir la invitación</span>
          </p>
        </div>
      </header>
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
