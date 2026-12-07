import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Users, Wallet, ExternalLink, MessageCircle, ChevronRight, CalendarClock } from "lucide-react";
import { cargarListaDelPortal } from "@/lib/cargar-lista-portal";
import { enlaceWhatsAppSoporte } from "@/config/contacto";
import { urlBase } from "@/lib/url";
import Recordatorios from "@/components/lista/Recordatorios";
import MesaRegalosAnfitrion from "@/components/lista/MesaRegalosAnfitrion";
import GaleriaAnfitrion from "@/components/lista/GaleriaAnfitrion";
import BotonInstalar from "@/components/BotonInstalar";
import { CLIENTE_EDITA_TEXTOS } from "@/config/portal";

export const dynamic = "force-dynamic";

/** Todo lo demás: recordatorios, mesa de regalos, galería, textos, pagos, personas y ayuda. */
export default async function PaginaMas({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await cargarListaDelPortal(id);
  if (!r) notFound();
  const d = r.lista;
  const wa = enlaceWhatsAppSoporte("Hola, necesito ayuda con mi portal de Invifty.");
  // La fecha, el lugar y el horario los cambia el equipo (mueven coordinación y vencimientos): se piden por aquí.
  const waCambio = enlaceWhatsAppSoporte(`Hola, quiero pedir un cambio en mi invitación${d?.titulo ? ` «${d.titulo}»` : ""}: `);
  const base = `/portal/pedidos/${id}`;

  const enlaces = [
    ...(CLIENTE_EDITA_TEXTOS ? [{ href: `${base}/contenido`, Icono: Pencil, titulo: "Textos de mi invitación", detalle: "Cambia los textos sin esperar al equipo" }] : []),
    { href: base, Icono: Wallet, titulo: "Mi plan y mis pagos", detalle: "Lo que contrataste y lo que has pagado" },
    { href: "/portal/personas", Icono: Users, titulo: "Personas con acceso", detalle: "Invita a tu pareja o a tu planner" },
  ];

  return (
    <div className="space-y-5">
      <ul className="space-y-2">
        {enlaces.map((e) => (
          <li key={e.titulo}>
            <Link href={e.href} className="flex items-center gap-3 bg-white/5 hover:bg-white/10 border border-white/10 rounded-2xl px-4 min-h-16">
              <e.Icono className="w-5 h-5 text-[#D4AF37] shrink-0" aria-hidden />
              <span className="flex-1"><span className="block text-white text-sm font-medium">{e.titulo}</span><span className="block text-white/50 text-xs">{e.detalle}</span></span>
              <ChevronRight className="w-4 h-4 text-white/30" aria-hidden />
            </Link>
          </li>
        ))}
        {d?.publicada && (
          <li>
            <a href={`${urlBase()}/i/${d.slug}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 bg-white/5 hover:bg-white/10 border border-white/10 rounded-2xl px-4 min-h-16">
              <ExternalLink className="w-5 h-5 text-[#D4AF37] shrink-0" aria-hidden />
              <span className="flex-1"><span className="block text-white text-sm font-medium">Ver mi invitación</span><span className="block text-white/50 text-xs">Como la ven tus invitados</span></span>
            </a>
          </li>
        )}
        {waCambio && (
          <li>
            <a href={waCambio} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 bg-white/5 hover:bg-white/10 border border-white/10 rounded-2xl px-4 min-h-16">
              <CalendarClock className="w-5 h-5 text-[#D4AF37] shrink-0" aria-hidden />
              <span className="flex-1"><span className="block text-white text-sm font-medium">Pedir un cambio en mi invitación</span><span className="block text-white/50 text-xs">Fecha, lugar, textos… lo hace el equipo y te confirma</span></span>
            </a>
          </li>
        )}
        {wa && (
          <li>
            <a href={wa} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 bg-white/5 hover:bg-white/10 border border-white/10 rounded-2xl px-4 min-h-16">
              <MessageCircle className="w-5 h-5 text-emerald-300 shrink-0" aria-hidden />
              <span className="flex-1"><span className="block text-white text-sm font-medium">Escribirnos por WhatsApp</span><span className="block text-white/50 text-xs">Nunca te pediremos tu contraseña</span></span>
            </a>
          </li>
        )}
      </ul>

      <BotonInstalar nombre="Invifty" oscuro />

      {d && d.incluye.recordatorios && d.publicada && (
        <Recordatorios titulo={d.titulo} slug={d.slug} fechaEvento={d.fechaEvento} fechaLimite={d.fechaLimiteRsvp} hogares={d.hogares} hogaresQueRespondieron={d.hogaresQueRespondieron} />
      )}
      {d && d.incluye.regalos && d.publicada && <MesaRegalosAnfitrion token={d.token} slug={d.slug} />}
      {d && d.incluye.galeria && <GaleriaAnfitrion token={d.token} slug={d.slug} abiertaInicial={d.incluye.galeriaAbierta} />}
    </div>
  );
}
