import { notFound } from "next/navigation";
import { cargarListaDelPortal } from "@/lib/cargar-lista-portal";
import Hogares from "@/components/lista/Hogares";
import Recepcion from "@/components/lista/Recepcion";
import SinLista from "@/components/portal/SinLista";

export const dynamic = "force-dynamic";

/** La puerta el día del evento: familias con su enlace y código, y el registro de entrada. */
export default async function PaginaPuerta({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await cargarListaDelPortal(id);
  if (!r) notFound();
  if (!r.lista) return <SinLista />;
  const d = r.lista;
  const mesaDeHogar = Object.fromEntries(
    d.hogaresAsignables
      .map((h) => {
        const mesa = h.mesa_id ? d.mesas?.find((m) => m.id === h.mesa_id) : null;
        return [h.id, mesa ? (mesa.numero ? `Mesa ${mesa.numero}` : mesa.nombre) : ""] as const;
      })
      .filter(([, nombre]) => nombre)
  );
  return (
    <div className="space-y-4">
      <p className="text-white/50 text-sm">Cada familia (hogar) tiene su enlace personal y su código. El día del evento, quien recibe registra la entrada aquí.</p>
      <Hogares token={d.token} slug={d.slug} hogares={d.hogares} confirmadosPorHogar={d.confirmadosPorHogar} qrIncluido={d.incluye.qr} />
      {d.incluye.qr && d.hogares.length + d.entradas.length > 0 && (
        <Recepcion token={d.token} hogares={d.hogares} entradas={d.entradas} confirmadosPorHogar={d.confirmadosPorHogar} mesaDeHogar={mesaDeHogar} />
      )}
      {!d.incluye.qr && (
        <p className="text-white/40 text-xs bg-white/5 border border-white/10 rounded-2xl p-4">El registro de entrada con QR viene con los planes Premium y Luxury.</p>
      )}
    </div>
  );
}
