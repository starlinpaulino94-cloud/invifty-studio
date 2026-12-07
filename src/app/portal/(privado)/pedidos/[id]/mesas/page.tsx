import { notFound } from "next/navigation";
import { cargarListaDelPortal } from "@/lib/cargar-lista-portal";
import Mesas from "@/components/lista/Mesas";
import SinLista from "@/components/portal/SinLista";

export const dynamic = "force-dynamic";

/** Las mesas numeradas con sus invitados. */
export default async function PaginaMesas({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await cargarListaDelPortal(id);
  if (!r) notFound();
  if (!r.lista) return <SinLista />;
  const d = r.lista;
  if (!d.mesas) {
    return <p className="text-white/60 text-sm bg-white/5 border border-white/10 rounded-2xl p-5">Las mesas todavía no están disponibles. Escríbenos y las activamos.</p>;
  }
  return (
    <Mesas
      token={d.token} titulo={d.titulo} mesas={d.mesas} hogares={d.hogaresAsignables} invitados={d.invitadosCompletos}
      confirmadosPorHogar={d.confirmadosPorHogar} respondieron={d.hogaresQueRespondieron} respuestas={d.respuestas}
    />
  );
}
