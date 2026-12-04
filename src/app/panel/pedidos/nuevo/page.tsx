import { crearPedido } from "@/lib/acciones";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import CampoCliente from "@/components/panel/CampoCliente";
import SelectorCanal, { type ValoresCanal } from "@/components/panel/SelectorCanal";
import { PLATAFORMAS_ANUNCIO, canalDeEntrada, plataformaDeUtm } from "@/lib/canales";
import type { Lead } from "@/lib/tipos";
import { PLANES, EXTRAS, TIPOS_EVENTO, VIGENCIA_MESES } from "@/lib/planes";
import { Plan, TipoEvento } from "@/lib/tipos";
import { Sparkles } from "lucide-react";

export const dynamic = "force-dynamic";

const inputBase =
  "w-full bg-white border border-gray-200 focus:border-[#D4AF37] rounded-xl px-4 py-3 text-sm text-gray-900 focus:outline-none transition-colors";
const labelBase = "block text-xs font-semibold text-gray-600 mb-1.5";

export default async function CrearPedido({
  searchParams,
}: {
  searchParams: Promise<{ lead?: string }>;
}) {
  const { lead: leadId } = await searchParams;
  const supabase = await crearClienteServidor();

  const [{ data: agencias }, { data: leadFila }] = await Promise.all([
    supabase.from("agencias").select("id, nombre").eq("activa", true).order("nombre"),
    leadId && /^[0-9a-f-]{36}$/i.test(leadId)
      ? supabase.from("leads").select("*").eq("id", leadId).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const lead = (leadFila ?? null) as Lead | null;

  // Si viene de un lead de la web, el canal ya se sabe: se propone, y el
  // equipo puede cambiarlo si la conversación reveló otra cosa.
  let canalInicial: ValoresCanal | undefined;
  if (lead) {
    const deUtm = canalDeEntrada({ utm: lead.utm, sinSenal: "web" });
    const canal = lead.canal && lead.canal !== "sin_clasificar" ? lead.canal : deUtm.canal;
    const plataforma = plataformaDeUtm(deUtm.utm);
    canalInicial = {
      canal,
      agenciaId: lead.agencia_id ?? null,
      plataforma: plataforma && (PLATAFORMAS_ANUNCIO as readonly string[]).includes(plataforma) ? plataforma : null,
      campana: deUtm.utm.campaign ?? null,
    };
  }

  return (
    <div className="max-w-2xl">
      <h1 className="font-serif text-3xl text-gray-900 mb-1">Crear pedido</h1>
      <p className="text-sm text-gray-500 mb-8">
        Al guardar, el sistema genera el formulario del cliente y el mensaje de WhatsApp
        listo para copiar.
      </p>

      <form action={crearPedido} className="space-y-8">
        {lead && <input type="hidden" name="lead_id" value={lead.id} />}
        {lead && (
          <p className="text-xs bg-[#FBF6E6] text-[#7A5F14] rounded-xl px-4 py-3">
            Viene del lead de <strong>{lead.nombre}</strong> (formulario de la web). Se propone su canal y su UTM.
          </p>
        )}

        {/* Cliente: avisa si el WhatsApp ya tiene ficha (components/panel/CampoCliente) */}
        <CampoCliente nombreInicial={lead?.nombre ?? ""} telefonoInicial={lead?.telefono ?? ""} />

        {/* De dónde vino: obligatorio, y cada canal pide su dato (agencia, plataforma, quién refirió) */}
        <section className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm space-y-4">
          <h2 className="font-serif text-lg text-gray-900">Origen del cliente</h2>
          <SelectorCanal agencias={(agencias ?? []) as { id: string; nombre: string }[]} inicial={canalInicial} />
        </section>

        {/* Evento y plan */}
        <section className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm space-y-4">
          <h2 className="font-serif text-lg text-gray-900">El evento</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="tipo_evento" className={labelBase}>Tipo de evento *</label>
              <select id="tipo_evento" name="tipo_evento" required defaultValue={lead?.tipo_evento} className={inputBase}>
                {(Object.keys(TIPOS_EVENTO) as TipoEvento[]).map((t) => (
                  <option key={t} value={t}>{TIPOS_EVENTO[t]}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="plan" className={labelBase}>Plan *</label>
              <select id="plan" name="plan" required defaultValue={lead?.plan_id ?? "popular"} className={inputBase}>
                {(Object.keys(PLANES) as Plan[]).map((p) => (
                  <option key={p} value={p}>
                    {PLANES[p].nombre} — RD$ {PLANES[p].precioDOP.toLocaleString()} ·{" "}
                    {VIGENCIA_MESES[p]} meses en línea
                  </option>
                ))}
              </select>
              {/* La vigencia se ve aquí para que nadie tenga que abrir el código
                  ni prometerle al cliente un plazo distinto del que se aplica. */}
              <p className="text-[11px] text-gray-400 mt-1.5">
                La invitación queda en línea los meses que indica el plan, contados
                desde la entrega.
              </p>
            </div>
            <div>
              <label htmlFor="fecha_evento" className={labelBase}>Fecha del evento</label>
              <input id="fecha_evento" name="fecha_evento" type="date" defaultValue={lead?.fecha_evento ?? undefined} className={inputBase} />
            </div>
            <div>
              <label htmlFor="precio" className={labelBase}>Precio acordado (RD$) *</label>
              <input
                id="precio" name="precio" type="number" min="0" step="50" required
                placeholder="Ej. 2500" className={inputBase}
              />
            </div>
          </div>

          <div>
            <span className={labelBase}>Extras contratados</span>
            <div className="flex flex-wrap gap-2 mt-1">
              {EXTRAS.map((extra) => (
                <label
                  key={extra.id}
                  className="inline-flex items-center gap-2 bg-gray-50 border border-gray-200 has-checked:border-[#D4AF37] has-checked:bg-[#D4AF37]/10 rounded-xl px-3.5 py-2.5 text-xs font-medium text-gray-700 cursor-pointer transition-colors"
                >
                  <input type="checkbox" name="extras" value={extra.id} className="accent-[#D4AF37]" />
                  {extra.nombre}
                  <span className="text-gray-400">+RD$ {extra.precioDOP.toLocaleString()}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="notas" className={labelBase}>Notas internas (opcional)</label>
            <textarea id="notas" name="notas" rows={2} className={`${inputBase} resize-none`} />
          </div>
        </section>

        <button
          type="submit"
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#0D0D0F] text-white text-sm font-semibold px-8 py-4 rounded-xl hover:bg-black transition-all active:scale-[0.98]"
        >
          <Sparkles className="w-4 h-4 text-[#D4AF37]" />
          Guardar y generar formulario
        </button>
      </form>
    </div>
  );
}
