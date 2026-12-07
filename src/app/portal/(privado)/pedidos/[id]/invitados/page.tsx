import { notFound } from "next/navigation";
import { cargarListaDelPortal } from "@/lib/cargar-lista-portal";
import { urlBase } from "@/lib/url";
import ListaInvitados from "@/components/lista/ListaInvitados";
import SinLista from "@/components/portal/SinLista";

export const dynamic = "force-dynamic";

/** Los participantes: lista, respuestas, teléfonos, notas y mesa de cada uno. */
export default async function PaginaInvitados({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await cargarListaDelPortal(id);
  if (!r) notFound();
  if (!r.lista) return <SinLista />;
  const d = r.lista;
  return (
    <div className="space-y-5">
      {!d.publicada && (
        <p className="bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs rounded-xl px-4 py-3">
          Tu invitación todavía no está publicada. Puedes ir cargando tu lista; las confirmaciones llegan en cuanto se publique.
        </p>
      )}
      <ListaInvitados
        token={d.token} invitados={d.invitadosCompletos} respuestas={d.respuestas} mesas={d.mesas} hogares={d.hogaresAsignables}
        titulo={d.titulo} urlInvitacion={`${urlBase()}/i/${d.slug}`} publicada={d.publicada}
      />
      {d.cruce.inesperados.length > 0 && (
        <section className="bg-white/5 border border-white/10 rounded-2xl p-4">
          <h2 className="text-white text-sm font-medium">Confirmaron sin estar en tu lista</h2>
          <p className="text-white/50 text-xs mt-1 mb-2">Pasa cuando alguien reenvía la invitación. Ya están contados en el total.</p>
          <ul className="divide-y divide-white/5">
            {d.cruce.inesperados.map((p) => (
              <li key={p.nombre} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                <span className="text-white/80 truncate">{p.nombre}</span>
                <span className="text-[11px] text-white/50 shrink-0">{p.asiste ? `viene${p.cantidad > 1 ? ` · ${p.cantidad}` : ""}` : "no viene"}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
