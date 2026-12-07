"use client";

import { useRef, useState, useTransition } from "react";
import { Check, Copy, Loader2, MessageCircle, Plus } from "lucide-react";
import { nuevaVentaAgencia } from "@/lib/acciones-venta-agencia";
import { TIPOS_EVENTO, ORDEN_TIPOS_EVENTO, PLANES } from "@/lib/planes";
import type { Plan, TipoEvento } from "@/lib/tipos";

const campo = "w-full border border-gray-200 focus:border-[#D4AF37] rounded-xl px-3 py-2.5 text-base sm:text-sm bg-white focus:outline-none min-h-11";
const etiqueta = "block text-xs font-semibold text-gray-600 mb-1";

interface Resultado { enlace: string; nombre: string; aviso?: string; repetido?: boolean }

/**
 * «Nueva venta»: la agencia registra a su cliente y obtiene el enlace de su formulario
 * para mandárselo. Los planes sin cupo salen deshabilitados con su razón; el doble clic
 * no duplica nada (la misma clave por intento); el equipo recibe una novedad al instante.
 */
export default function NuevaVenta({
  planes, plantillas,
}: {
  planes: { plan: Plan; puede: boolean; disponibles: number }[];
  plantillas: Record<string, { id: string; nombre: string }[]>;
}) {
  const clave = useRef(crypto.randomUUID().replace(/-/g, ""));
  const [tipo, setTipo] = useState<TipoEvento>("boda");
  const primero = planes.find((p) => p.puede)?.plan ?? "popular";
  const [plan, setPlan] = useState<Plan>(primero);
  const [ocupado, empezar] = useTransition();
  const [error, setError] = useState("");
  const [hecho, setHecho] = useState<Resultado | null>(null);
  const [copiado, setCopiado] = useState(false);
  const ninguno = !planes.some((p) => p.puede);

  if (hecho) {
    const mensaje = `¡Hola ${hecho.nombre.split(" ")[0]}! 💛 Aquí está el formulario para tu invitación digital. Llénalo con calma y, cuando termines, nosotros nos encargamos del diseño:\n\n${hecho.enlace}`;
    return (
      <div className="bg-white border border-emerald-200 rounded-2xl p-5 shadow-sm space-y-3" role="status">
        <h2 className="font-serif text-lg text-gray-900">{hecho.repetido ? "Esta venta ya estaba registrada" : "¡Venta registrada!"}</h2>
        <p className="text-sm text-gray-600">Mándale este enlace a <strong>{hecho.nombre}</strong> para que llene su formulario. Ya avisamos al equipo de Invifty.</p>
        {hecho.aviso && <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">{hecho.aviso}</p>}
        <code className="block text-xs bg-gray-50 border border-gray-100 rounded-xl px-3 py-2.5 break-all">{hecho.enlace}</code>
        <div className="flex flex-wrap gap-2">
          <button
            type="button" className="inline-flex items-center gap-1.5 text-xs font-semibold border border-gray-200 hover:border-gray-400 rounded-xl px-3 min-h-11 bg-white"
            onClick={async () => { try { await navigator.clipboard.writeText(mensaje); setCopiado(true); setTimeout(() => setCopiado(false), 2000); } catch { /* sin permiso para copiar */ } }}
          >
            {copiado ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />} {copiado ? "Copiado" : "Copiar mensaje de WhatsApp"}
          </button>
          <a href={`https://wa.me/?text=${encodeURIComponent(mensaje)}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs font-semibold bg-[#0D0D0F] text-white rounded-xl px-3 min-h-11">
            <MessageCircle className="w-3.5 h-3.5 text-[#D4AF37]" /> Abrir WhatsApp
          </a>
          <button
            type="button" className="inline-flex items-center gap-1.5 text-xs font-semibold border border-gray-200 hover:border-gray-400 rounded-xl px-3 min-h-11 bg-white"
            onClick={() => { clave.current = crypto.randomUUID().replace(/-/g, ""); setHecho(null); }}
          >
            <Plus className="w-3.5 h-3.5" /> Registrar otra venta
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const datos = new FormData(e.currentTarget);
        datos.set("clave", clave.current);
        const nombre = String(datos.get("nombre") ?? "");
        empezar(async () => {
          setError("");
          const r = await nuevaVentaAgencia(datos);
          if (!r.ok || !r.enlace) return setError(r.error ?? "No se pudo registrar la venta.");
          setHecho({ enlace: r.enlace, nombre, aviso: r.aviso, repetido: r.repetido });
        });
      }}
    >
      {ninguno && (
        <p role="alert" className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5">
          No tienes cupos disponibles de ningún plan. Ve a «Cupos» y solicita más; cuando el equipo los apruebe podrás registrar la venta.
        </p>
      )}
      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="nv-nombre" className={etiqueta}>Nombre de tu cliente *</label>
          <input id="nv-nombre" name="nombre" required maxLength={80} autoComplete="off" className={campo} />
        </div>
        <div>
          <label htmlFor="nv-tel" className={etiqueta}>WhatsApp de tu cliente *</label>
          <input id="nv-tel" name="telefono" required inputMode="tel" maxLength={30} placeholder="809 555 0000" autoComplete="off" className={campo} />
        </div>
        <div>
          <label htmlFor="nv-evento" className={etiqueta}>Tipo de evento *</label>
          <select id="nv-evento" name="tipo_evento" value={tipo} onChange={(e) => setTipo(e.target.value as TipoEvento)} className={campo}>
            {ORDEN_TIPOS_EVENTO.map((t) => <option key={t} value={t}>{TIPOS_EVENTO[t]}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="nv-fecha" className={etiqueta}>Fecha del evento</label>
          <input id="nv-fecha" name="fecha_evento" type="date" className={campo} />
        </div>
        <div>
          <label htmlFor="nv-plan" className={etiqueta}>Plan *</label>
          <select id="nv-plan" name="plan" value={plan} onChange={(e) => setPlan(e.target.value as Plan)} className={campo}>
            {planes.map((p) => (
              <option key={p.plan} value={p.plan} disabled={!p.puede}>
                {PLANES[p.plan].nombre} — {p.puede ? (p.disponibles > 0 ? `${p.disponibles} ${p.disponibles === 1 ? "cupo" : "cupos"}` : "disponible") : "sin cupos"}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="nv-plantilla" className={etiqueta}>Plantilla que eligió</label>
          <select id="nv-plantilla" name="plantilla" defaultValue="" key={tipo} className={campo}>
            <option value="">Todavía no eligió</option>
            {(plantillas[tipo] ?? []).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="nv-precio" className={etiqueta}>Precio al que se la vendiste (RD$)</label>
          <input id="nv-precio" name="precio_venta" type="number" min={1} step="0.01" inputMode="decimal" className={`${campo} sm:w-56`} />
          <p className="text-[11px] text-gray-500 mt-1">Opcional: sirve para calcular tu ganancia. Puedes anotarlo o corregirlo después. No cambia lo que se cobra.</p>
        </div>
      </div>
      <p className="text-[11px] text-gray-500">Al registrar la venta se gasta <strong>un cupo</strong> del plan elegido, se crea el formulario de tu cliente y le avisamos al equipo de Invifty.</p>
      <div className="flex items-center gap-3 flex-wrap">
        <button type="submit" disabled={ocupado || ninguno} className="inline-flex items-center justify-center gap-2 w-full sm:w-auto text-sm font-semibold bg-[#0D0D0F] text-white px-5 min-h-12 rounded-xl hover:bg-black disabled:opacity-50">
          {ocupado && <Loader2 className="w-4 h-4 animate-spin" />} Registrar venta y obtener el formulario
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </form>
  );
}
