"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Armchair, Plus, Trash2, Copy, Check, Printer, MessageCircle, Pencil, UserPlus, X } from "lucide-react";
import type { HogarAsignable } from "@/lib/mesas";
import { planoDeMesas, planoEnTexto, etiquetaDeMesa, type MesaNumerada, type MesaConGente } from "@/lib/plano-de-mesas";
import { personasDeInvitado, type InvitadoCompleto, type RespuestaDeInvitado } from "@/lib/invitados";
import Hoja, { campoOscuro, etiquetaOscura, botonDorado, botonSuave } from "./Hoja";

/**
 * EL ORGANIZADOR DE MESAS — mesas numeradas con sus invitados, para llevarlo en el celular
 * ========================================================================================
 * Crear mesas (varias de una vez, numeradas solas), sentar hogares completos e invitados sueltos (de uno en
 * uno o varios a la vez), ver cuántas sillas quedan libres, y mandar o imprimir el plano. La ocupación
 * cuenta personas de verdad: las confirmadas, y la reserva de quien aún no responde.
 */
export default function Mesas({
  token, titulo, mesas, hogares, invitados = [], confirmadosPorHogar, respondieron, respuestas = {},
}: {
  token: string;
  titulo: string;
  mesas: MesaNumerada[];
  hogares: HogarAsignable[];
  invitados?: InvitadoCompleto[];
  confirmadosPorHogar: Record<string, number>;
  respondieron: string[];
  respuestas?: Record<string, RespuestaDeInvitado>;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [creando, setCreando] = useState(false);
  const [sentandoEn, setSentandoEn] = useState<MesaConGente | null>(null);
  const [editando, setEditando] = useState<MesaConGente | null>(null);

  const mapaRespuestas = useMemo(() => new Map(Object.entries(respuestas)), [respuestas]);
  const plano = useMemo(
    () => planoDeMesas({ mesas, hogares, invitados, confirmadosPorHogar, respondieron: new Set(respondieron), respuestas: mapaRespuestas }),
    [mesas, hogares, invitados, confirmadosPorHogar, respondieron, mapaRespuestas]
  );

  const llamar = async (init: RequestInit): Promise<boolean> => {
    setError(""); setOcupado(true);
    try {
      const r = await fetch(`/api/lista/${token}/mesas`, { headers: { "Content-Type": "application/json" }, ...init });
      const c = await r.json().catch(() => ({}));
      if (!r.ok) { setError(c.error ?? "No se pudo completar la acción."); return false; }
      router.refresh();
      return true;
    } catch { setError("No hay conexión. Inténtalo otra vez."); return false; }
    finally { setOcupado(false); }
  };

  const textoPlano = planoEnTexto(plano, titulo);
  const copiar = async () => { await navigator.clipboard.writeText(textoPlano); setCopiado(true); setTimeout(() => setCopiado(false), 2000); };
  const sentar = (e: { hogarId?: string; invitadoId?: string }, mesaId: string | null) => llamar({ method: "PATCH", body: JSON.stringify({ ...e, mesaId }) });

  const { totales } = plano;
  const pct = totales.capacidad > 0 ? Math.min(100, Math.round((totales.sentadas / totales.capacidad) * 100)) : 0;

  return (
    <div className="space-y-4">
      <div className="bg-white/5 border border-white/10 rounded-2xl p-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-white/50 font-semibold">Sentadas</p>
            <p className="font-serif text-3xl text-[#D4AF37]">{totales.sentadas}<span className="text-white/40 text-lg"> / {totales.capacidad}</span></p>
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase tracking-[0.2em] text-white/50 font-semibold">Por sentar</p>
            <p className={`font-serif text-3xl ${totales.porSentar > 0 ? "text-amber-200" : "text-emerald-300"}`}>{totales.porSentar}</p>
          </div>
        </div>
        <div className="mt-3 h-2 rounded-full bg-white/10 overflow-hidden" role="img" aria-label={`${pct}% de las sillas ocupadas`}>
          <div className="h-full bg-[#D4AF37] rounded-full" style={{ width: `${Math.max(pct, pct > 0 ? 3 : 0)}%` }} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setCreando(true)} className={botonDorado}><Plus className="w-4 h-4" aria-hidden /> Crear mesas</button>
        <button type="button" onClick={copiar} disabled={mesas.length === 0} className={botonSuave}>
          {copiado ? <Check className="w-4 h-4" aria-hidden /> : <Copy className="w-4 h-4" aria-hidden />} {copiado ? "Copiado" : "Copiar plano"}
        </button>
        {mesas.length > 0 && (
          <>
            <a href={`https://wa.me/?text=${encodeURIComponent(textoPlano)}`} target="_blank" rel="noopener noreferrer" className={`${botonSuave} text-emerald-300`}><MessageCircle className="w-4 h-4" aria-hidden /> Mandar por WhatsApp</a>
            <button type="button" onClick={() => window.print()} className={botonSuave}><Printer className="w-4 h-4" aria-hidden /> Imprimir</button>
          </>
        )}
      </div>

      {error && <p role="alert" className="text-sm text-red-300 bg-red-400/10 border border-red-400/20 rounded-xl px-4 py-3">{error}</p>}

      {mesas.length === 0 ? (
        <div className="bg-white/5 border border-dashed border-white/15 rounded-2xl p-8 text-center">
          <Armchair className="w-8 h-8 text-[#D4AF37] mx-auto mb-2" aria-hidden />
          <p className="text-white text-sm font-medium">Aún no tienes mesas</p>
          <p className="text-white/50 text-xs mt-1">Crea tus mesas (se numeran solas) y siéntalas con tus invitados.</p>
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 print:grid-cols-2">
          {plano.mesas.map((m) => {
            const libre = m.capacidad - m.personas;
            return (
              <li key={m.id} className="bg-white/5 border border-white/10 rounded-2xl p-4 print:break-inside-avoid print:border-gray-400 print:bg-white print:text-black">
                <div className="flex items-start gap-3">
                  <span className="shrink-0 w-12 h-12 rounded-full bg-[#D4AF37] text-black font-serif text-xl flex items-center justify-center print:bg-gray-200">{m.numero ?? "·"}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-white font-medium truncate print:text-black">{etiquetaDeMesa(m)}</p>
                    <p className={`text-xs ${m.sobrecupo ? "text-amber-300" : "text-white/50"} print:text-gray-700`}>
                      {m.personas}/{m.capacidad} personas · {m.sobrecupo ? `${Math.abs(libre)} de más ⚠` : libre === 0 ? "llena" : `${libre} ${libre === 1 ? "lugar libre" : "lugares libres"}`}
                    </p>
                  </div>
                  <button type="button" onClick={() => setEditando(m)} aria-label={`Editar ${etiquetaDeMesa(m)}`} className="print:hidden min-h-11 min-w-11 inline-flex items-center justify-center text-white/50 hover:text-white"><Pencil className="w-4 h-4" aria-hidden /></button>
                </div>
                {m.hogares.length + m.invitados.length > 0 && (
                  <ul className="mt-3 space-y-1.5">
                    {m.hogares.map((h) => (
                      <FilaDeMesa key={h.id} texto={h.nombre} detalle="hogar" alQuitar={() => sentar({ hogarId: h.id }, null)} ocupado={ocupado} />
                    ))}
                    {m.invitados.map((i) => (
                      <FilaDeMesa key={i.id} texto={i.nombre} detalle={`${personasDeInvitado(i, mapaRespuestas.get(i.nombre_normalizado))} ${personasDeInvitado(i, mapaRespuestas.get(i.nombre_normalizado)) === 1 ? "persona" : "personas"}`} alQuitar={() => sentar({ invitadoId: i.id }, null)} ocupado={ocupado} />
                    ))}
                  </ul>
                )}
                <button type="button" onClick={() => setSentandoEn(m)} className={`${botonSuave} w-full mt-3 min-h-11 print:hidden`}><UserPlus className="w-4 h-4" aria-hidden /> Sentar invitados</button>
              </li>
            );
          })}
        </ul>
      )}

      {(plano.hogaresSinMesa.length > 0 || plano.invitadosSinMesa.length > 0) && mesas.length > 0 && (
        <section className="bg-amber-400/5 border border-amber-400/20 rounded-2xl p-4 print:hidden">
          <h2 className="text-amber-200 text-sm font-semibold mb-2">Sin mesa todavía ({plano.hogaresSinMesa.length + plano.invitadosSinMesa.length})</h2>
          <ul className="divide-y divide-white/5">
            {plano.hogaresSinMesa.map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-white/80 text-sm truncate">{h.nombre} <span className="text-white/40 text-xs">hogar</span></span>
                <SelectorDeMesa mesas={plano.mesas} deshabilitado={ocupado} alElegir={(id) => sentar({ hogarId: h.id }, id)} />
              </li>
            ))}
            {plano.invitadosSinMesa.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-white/80 text-sm truncate">{i.nombre}{i.personas > 1 && <span className="text-white/40 text-xs"> ×{i.personas}</span>}</span>
                <SelectorDeMesa mesas={plano.mesas} deshabilitado={ocupado} alElegir={(id) => sentar({ invitadoId: i.id }, id)} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <Hoja abierta={creando} titulo="Crear mesas" alCerrar={() => setCreando(false)}>
        <FormularioCrear ocupado={ocupado} alCrear={async (cuerpo) => { if (await llamar({ method: "POST", body: JSON.stringify(cuerpo) })) setCreando(false); }} proximo={mesas.length + 1} />
      </Hoja>

      <Hoja abierta={!!sentandoEn} titulo={sentandoEn ? `Sentar en ${etiquetaDeMesa(sentandoEn)}` : ""} alCerrar={() => setSentandoEn(null)}>
        {sentandoEn && (
          <SentarVarios
            mesa={sentandoEn} hogares={plano.hogaresSinMesa} invitados={plano.invitadosSinMesa} ocupado={ocupado}
            alSentar={async (hogarIds, invitadoIds) => {
              let ok = true;
              if (invitadoIds.length) ok = await llamar({ method: "PATCH", body: JSON.stringify({ invitadoIds, mesaId: sentandoEn.id }) });
              for (const hogarId of ok ? hogarIds : []) ok = (await llamar({ method: "PATCH", body: JSON.stringify({ hogarId, mesaId: sentandoEn.id }) })) && ok;
              if (ok) setSentandoEn(null);
            }}
          />
        )}
      </Hoja>

      <Hoja abierta={!!editando} titulo={editando ? etiquetaDeMesa(editando) : ""} alCerrar={() => setEditando(null)}>
        {editando && (
          <EditarMesa
            key={editando.id} mesa={editando} ocupado={ocupado}
            alGuardar={async (cambios) => { if (await llamar({ method: "PATCH", body: JSON.stringify({ mesaId: editando.id, ...cambios }) })) setEditando(null); }}
            alEliminar={async () => { if (window.confirm(`¿Eliminar ${etiquetaDeMesa(editando)}? Quienes estaban sentados quedan sin mesa.`) && (await llamar({ method: "DELETE", body: JSON.stringify({ mesaId: editando.id }) }))) setEditando(null); }}
          />
        )}
      </Hoja>
    </div>
  );
}

function FilaDeMesa({ texto, detalle, alQuitar, ocupado }: { texto: string; detalle: string; alQuitar: () => void; ocupado: boolean }) {
  return (
    <li className="flex items-center justify-between gap-2 bg-black/20 rounded-xl pl-3 pr-1 py-1 print:bg-transparent">
      <span className="text-white/80 text-sm truncate print:text-black">{texto} <span className="text-white/40 text-xs print:text-gray-600">· {detalle}</span></span>
      <button type="button" onClick={alQuitar} disabled={ocupado} aria-label={`Levantar a ${texto} de la mesa`} className="print:hidden min-h-11 min-w-11 inline-flex items-center justify-center text-white/40 hover:text-red-300"><X className="w-4 h-4" aria-hidden /></button>
    </li>
  );
}

function SelectorDeMesa({ mesas, alElegir, deshabilitado }: { mesas: MesaConGente[]; alElegir: (id: string) => void; deshabilitado: boolean }) {
  return (
    <select aria-label="Elegir mesa" defaultValue="" disabled={deshabilitado} onChange={(e) => e.target.value && alElegir(e.target.value)}
      className="bg-black/30 border border-white/15 rounded-xl px-3 min-h-11 text-white/80 text-base sm:text-sm focus:outline-none focus:border-[#D4AF37] max-w-[9.5rem]">
      <option value="">Elegir mesa…</option>
      {mesas.map((m) => <option key={m.id} value={m.id}>{etiquetaDeMesa(m)} ({m.capacidad - m.personas} libres)</option>)}
    </select>
  );
}

function FormularioCrear({ alCrear, ocupado, proximo }: { alCrear: (c: Record<string, unknown>) => void; ocupado: boolean; proximo: number }) {
  const [cantidad, setCantidad] = useState("1");
  const [capacidad, setCapacidad] = useState("10");
  const [nombre, setNombre] = useState("");
  const una = Number(cantidad) === 1;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div><label htmlFor="cm-cant" className={etiquetaOscura}>¿Cuántas mesas?</label><input id="cm-cant" type="number" inputMode="numeric" min={1} max={60} value={cantidad} onChange={(e) => setCantidad(e.target.value)} className={campoOscuro} /></div>
        <div><label htmlFor="cm-cap" className={etiquetaOscura}>Sillas por mesa</label><input id="cm-cap" type="number" inputMode="numeric" min={1} max={100} value={capacidad} onChange={(e) => setCapacidad(e.target.value)} className={campoOscuro} /></div>
      </div>
      {una && (
        <div><label htmlFor="cm-nombre" className={etiquetaOscura}>Nombre (opcional)</label><input id="cm-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={40} placeholder="Los novios, Familia, Niños…" className={campoOscuro} /></div>
      )}
      <p className="text-xs text-white/50">Se numeran solas: la próxima será la Mesa {proximo}.</p>
      <button type="button" disabled={ocupado} onClick={() => alCrear({ cantidad: Number(cantidad), capacidad: Number(capacidad), ...(una && nombre.trim() ? { nombre: nombre.trim() } : {}) })} className={`${botonDorado} w-full`}>
        {ocupado && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />} Crear
      </button>
    </div>
  );
}

function SentarVarios({
  mesa, hogares, invitados, ocupado, alSentar,
}: { mesa: MesaConGente; hogares: HogarAsignable[]; invitados: InvitadoCompleto[]; ocupado: boolean; alSentar: (hogarIds: string[], invitadoIds: string[]) => void }) {
  const [hogarIds, setHogarIds] = useState<string[]>([]);
  const [invitadoIds, setInvitadoIds] = useState<string[]>([]);
  const alternar = (lista: string[], poner: (l: string[]) => void, id: string) => poner(lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id]);
  const total = hogarIds.length + invitadoIds.length;
  if (hogares.length + invitados.length === 0) return <p className="text-sm text-white/60">Todos tus invitados ya tienen mesa. 🎉</p>;
  const fila = (id: string, texto: string, detalle: string, marcado: boolean, cambiar: () => void) => (
    <li key={id}>
      <label className="flex items-center gap-3 min-h-12 px-3 rounded-xl bg-white/5 border border-white/10 cursor-pointer has-[:checked]:border-[#D4AF37] has-[:checked]:bg-[#D4AF37]/10">
        <input type="checkbox" checked={marcado} onChange={cambiar} className="w-5 h-5 accent-[#D4AF37]" />
        <span className="text-white text-sm flex-1 truncate">{texto}</span><span className="text-white/40 text-xs">{detalle}</span>
      </label>
    </li>
  );
  return (
    <div className="space-y-4">
      <p className="text-xs text-white/50">Quedan {Math.max(0, mesa.capacidad - mesa.personas)} lugares libres. Marca a quién sentar:</p>
      <ul className="space-y-2">
        {hogares.map((h) => fila(`h${h.id}`, h.nombre, `hogar · ${h.cupo}`, hogarIds.includes(h.id), () => alternar(hogarIds, setHogarIds, h.id)))}
        {invitados.map((i) => fila(`i${i.id}`, i.nombre, `${i.personas} ${i.personas === 1 ? "persona" : "personas"}`, invitadoIds.includes(i.id), () => alternar(invitadoIds, setInvitadoIds, i.id)))}
      </ul>
      <button type="button" disabled={ocupado || total === 0} onClick={() => alSentar(hogarIds, invitadoIds)} className={`${botonDorado} w-full`}>
        {ocupado && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />} Sentar {total > 0 ? `(${total})` : ""}
      </button>
    </div>
  );
}

function EditarMesa({
  mesa, ocupado, alGuardar, alEliminar,
}: { mesa: MesaConGente; ocupado: boolean; alGuardar: (c: Record<string, unknown>) => void; alEliminar: () => void }) {
  const [numero, setNumero] = useState(String(mesa.numero ?? ""));
  const [nombre, setNombre] = useState(mesa.nombre);
  const [capacidad, setCapacidad] = useState(String(mesa.capacidad));
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div><label htmlFor="em-num" className={etiquetaOscura}>Número</label><input id="em-num" type="number" inputMode="numeric" min={1} max={999} value={numero} onChange={(e) => setNumero(e.target.value)} className={campoOscuro} /></div>
        <div><label htmlFor="em-cap" className={etiquetaOscura}>Sillas</label><input id="em-cap" type="number" inputMode="numeric" min={1} max={100} value={capacidad} onChange={(e) => setCapacidad(e.target.value)} className={campoOscuro} /></div>
      </div>
      <div><label htmlFor="em-nombre" className={etiquetaOscura}>Nombre</label><input id="em-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={40} className={campoOscuro} /></div>
      <div className="flex gap-2">
        <button type="button" disabled={ocupado} onClick={() => alGuardar({ ...(numero ? { numero: Number(numero) } : {}), nombre, capacidad: Number(capacidad) })} className={`${botonDorado} flex-1`}>
          {ocupado && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />} Guardar
        </button>
        <button type="button" disabled={ocupado} onClick={alEliminar} aria-label={`Eliminar ${etiquetaDeMesa(mesa)}`} className={`${botonSuave} text-red-300 px-4`}><Trash2 className="w-4 h-4" aria-hidden /></button>
      </div>
    </div>
  );
}
