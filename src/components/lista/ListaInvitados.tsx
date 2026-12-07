"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Search, Download, MessageCircle, Trash2, Users, Pencil } from "lucide-react";
import {
  filtrarInvitados, estadoDeInvitado, personasDeInvitado, enlaceWhatsApp, csvDeInvitados, ETIQUETA_ESTADO,
  type FiltroDeInvitados, type InvitadoCompleto, type RespuestaDeInvitado,
} from "@/lib/invitados";
import { etiquetaDeMesa, type MesaNumerada } from "@/lib/plano-de-mesas";
import type { HogarAsignable } from "@/lib/mesas";
import Hoja, { campoOscuro, etiquetaOscura, botonDorado, botonSuave } from "./Hoja";

/**
 * LA LISTA DE PARTICIPANTES — para llevarla en el celular
 * ========================================================
 * Cada fila: quién es, cuántas personas representa, si ya respondió y en qué mesa va. Se busca, se filtra
 * (vienen / sin responder / no vienen / sin mesa), se toca para editar (teléfono, nota, grupo, mesa), se
 * le recuerda por WhatsApp a quien no ha respondido y se descarga en Excel. Agregar: uno por uno o pegando
 * una lista («Familia Pérez x4», «Juan (3)», «María +2»).
 */

const FILTROS: { id: FiltroDeInvitados; texto: string }[] = [
  { id: "todos", texto: "Todos" }, { id: "viene", texto: "Vienen" }, { id: "sin_responder", texto: "Sin responder" },
  { id: "no_viene", texto: "No vienen" }, { id: "sin_mesa", texto: "Sin mesa" },
];
const COLOR: Record<string, string> = { viene: "text-emerald-300 bg-emerald-400/10 border-emerald-400/20", no_viene: "text-red-300 bg-red-400/10 border-red-400/20", sin_responder: "text-amber-200 bg-amber-400/10 border-amber-400/20" };

export default function ListaInvitados({
  token, invitados, respuestas, mesas, hogares, titulo, urlInvitacion, publicada,
}: {
  token: string;
  invitados: InvitadoCompleto[];
  respuestas: Record<string, RespuestaDeInvitado>;
  /** null = migración de mesas sin correr. */
  mesas: MesaNumerada[] | null;
  hogares: HogarAsignable[];
  titulo: string;
  /** La invitación pública, para el recordatorio por WhatsApp. */
  urlInvitacion: string;
  publicada: boolean;
}) {
  const router = useRouter();
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState<FiltroDeInvitados>("todos");
  const [editando, setEditando] = useState<InvitadoCompleto | null>(null);
  const [agregando, setAgregando] = useState(false);

  const mapaRespuestas = useMemo(() => new Map(Object.entries(respuestas)), [respuestas]);
  const mesaPorId = useMemo(() => new Map((mesas ?? []).map((m) => [m.id, m])), [mesas]);
  const mesaDeHogar = (hogarId: string) => hogares.find((h) => h.id === hogarId)?.mesa_id ?? null;
  const etiquetaMesa = (i: InvitadoCompleto): string | null => {
    const id = i.mesa_id ?? (i.hogar_id ? mesaDeHogar(i.hogar_id) : null);
    const m = id ? mesaPorId.get(id) : null;
    return m ? etiquetaDeMesa(m) : null;
  };

  const visibles = filtrarInvitados(invitados, { filtro, busqueda, respuestas: mapaRespuestas, mesaDeHogar });
  const resumen = useMemo(() => {
    let vienen = 0, sin = 0, no = 0, personas = 0;
    for (const i of invitados) {
      const e = estadoDeInvitado(mapaRespuestas.get(i.nombre_normalizado));
      if (e === "viene") vienen++; else if (e === "no_viene") no++; else sin++;
      personas += personasDeInvitado(i, mapaRespuestas.get(i.nombre_normalizado));
    }
    return { vienen, sin, no, personas };
  }, [invitados, mapaRespuestas]);

  const descargar = () => {
    const csv = csvDeInvitados(invitados.map((i) => {
      const r = mapaRespuestas.get(i.nombre_normalizado);
      return { nombre: i.nombre, personas: i.personas, estado: estadoDeInvitado(r), confirmadas: r ? (r.asiste ? r.cantidad : 0) : null, mesa: etiquetaMesa(i) ?? "", grupo: i.grupo, telefono: i.telefono, nota: i.nota };
    }));
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = `invitados-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-2 text-center">
        {[["Personas", resumen.personas, "text-[#D4AF37]"], ["Vienen", resumen.vienen, "text-emerald-300"], ["Sin responder", resumen.sin, "text-amber-200"], ["No vienen", resumen.no, "text-red-300"]].map(([t, n, c]) => (
          <div key={t as string} className="bg-white/5 border border-white/10 rounded-2xl py-3 px-1">
            <p className={`text-2xl font-serif ${c}`}>{n}</p>
            <p className="text-[10px] text-white/50 leading-tight">{t}</p>
          </div>
        ))}
      </div>

      <div className="flex gap-2">
        <label className="relative flex-1">
          <span className="sr-only">Buscar invitado</span>
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" aria-hidden />
          <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar por nombre o grupo" className={`${campoOscuro} pl-10`} />
        </label>
        <button type="button" onClick={() => setAgregando(true)} className={`${botonDorado} px-4`} aria-label="Agregar invitados"><Plus className="w-5 h-5" aria-hidden /></button>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1" role="tablist" aria-label="Filtrar">
        {FILTROS.filter((f) => f.id !== "sin_mesa" || mesas).map((f) => (
          <button key={f.id} type="button" onClick={() => setFiltro(f.id)} aria-pressed={filtro === f.id}
            className={`shrink-0 min-h-10 px-4 rounded-full text-xs font-semibold border ${filtro === f.id ? "bg-[#D4AF37] text-black border-[#D4AF37]" : "bg-white/5 text-white/70 border-white/10"}`}>{f.texto}</button>
        ))}
      </div>

      {invitados.length === 0 ? (
        <div className="bg-white/5 border border-dashed border-white/15 rounded-2xl p-8 text-center">
          <Users className="w-8 h-8 text-[#D4AF37] mx-auto mb-2" aria-hidden />
          <p className="text-white text-sm font-medium">Todavía no has cargado a nadie</p>
          <p className="text-white/50 text-xs mt-1 mb-4">Pega tu lista de invitados y sabrás a quién le falta responder.</p>
          <button type="button" onClick={() => setAgregando(true)} className={botonDorado}><Plus className="w-4 h-4" aria-hidden /> Agregar invitados</button>
        </div>
      ) : visibles.length === 0 ? (
        <p className="text-center text-white/50 text-sm py-8">Nadie coincide con ese filtro.</p>
      ) : (
        <ul className="space-y-2">
          {visibles.map((i) => {
            const r = mapaRespuestas.get(i.nombre_normalizado);
            const e = estadoDeInvitado(r);
            const mesa = etiquetaMesa(i);
            return (
              <li key={i.id}>
                <button type="button" onClick={() => setEditando(i)} className="w-full text-left bg-white/5 hover:bg-white/10 border border-white/10 rounded-2xl p-4 min-h-16">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-white font-medium truncate">{i.nombre}</p>
                      <p className="text-white/50 text-xs mt-0.5 truncate">
                        {r?.asiste ? `${r.cantidad} ${r.cantidad === 1 ? "persona" : "personas"}` : i.personas > 1 ? `${i.personas} personas` : "1 persona"}
                        {i.grupo ? ` · ${i.grupo}` : ""}
                      </p>
                    </div>
                    <span className={`shrink-0 text-[11px] font-medium border rounded-full px-2.5 py-0.5 ${COLOR[e]}`}>{ETIQUETA_ESTADO[e]}</span>
                  </div>
                  <div className="mt-2 flex items-center gap-3 text-[11px] text-white/50">
                    <span className={mesa ? "text-[#D4AF37]" : ""}>{mesa ?? (i.hogar_id ? "Con su hogar" : "Sin mesa")}</span>
                    {i.nota && <span className="truncate">📝 {i.nota}</span>}
                    <Pencil className="w-3 h-3 ml-auto shrink-0" aria-hidden />
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {invitados.length > 0 && (
        <button type="button" onClick={descargar} className={`${botonSuave} w-full`}><Download className="w-4 h-4" aria-hidden /> Descargar la lista para Excel</button>
      )}

      <Hoja abierta={agregando} titulo="Agregar invitados" alCerrar={() => setAgregando(false)}>
        <FormularioAgregar token={token} alTerminar={() => { setAgregando(false); router.refresh(); }} />
      </Hoja>

      <Hoja abierta={!!editando} titulo={editando?.nombre ?? ""} alCerrar={() => setEditando(null)}>
        {editando && (
          <FormularioEditar
            key={editando.id} token={token} inv={editando} mesas={mesas} respuesta={mapaRespuestas.get(editando.nombre_normalizado)}
            titulo={titulo} urlInvitacion={urlInvitacion} publicada={publicada}
            alTerminar={() => { setEditando(null); router.refresh(); }}
          />
        )}
      </Hoja>
    </div>
  );
}

/* ---------------- Agregar ---------------- */

function FormularioAgregar({ token, alTerminar }: { token: string; alTerminar: () => void }) {
  const [modo, setModo] = useState<"uno" | "lista">("uno");
  const [nombre, setNombre] = useState("");
  const [personas, setPersonas] = useState("1");
  const [lista, setLista] = useState("");
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const enviar = async () => {
    setError(""); setOcupado(true);
    try {
      const texto = modo === "uno" ? `${nombre.trim()} x${Math.max(1, Number(personas) || 1)}` : lista;
      const r = await fetch(`/api/lista/${token}/invitados`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texto }) });
      const c = await r.json().catch(() => ({}));
      if (!r.ok) return setError(c.error ?? "No se pudo guardar.");
      alTerminar();
    } finally { setOcupado(false); }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2" role="tablist">
        {(["uno", "lista"] as const).map((m) => (
          <button key={m} type="button" onClick={() => setModo(m)} aria-pressed={modo === m}
            className={`min-h-11 rounded-xl text-sm font-semibold border ${modo === m ? "bg-[#D4AF37] text-black border-[#D4AF37]" : "bg-white/5 text-white/70 border-white/10"}`}>{m === "uno" ? "Uno solo" : "Pegar una lista"}</button>
        ))}
      </div>
      {modo === "uno" ? (
        <>
          <div><label htmlFor="ag-nombre" className={etiquetaOscura}>Nombre *</label><input id="ag-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} autoComplete="off" className={campoOscuro} /></div>
          <div><label htmlFor="ag-personas" className={etiquetaOscura}>¿Cuántas personas son? (con acompañantes)</label><input id="ag-personas" type="number" inputMode="numeric" min={1} max={20} value={personas} onChange={(e) => setPersonas(e.target.value)} className={campoOscuro} /></div>
        </>
      ) : (
        <div>
          <label htmlFor="ag-lista" className={etiquetaOscura}>Un nombre por línea (o separados por coma)</label>
          <textarea id="ag-lista" value={lista} onChange={(e) => setLista(e.target.value)} rows={7} placeholder={"María Pérez\nFamilia Gómez x4\nJuan Díaz (3)\nAna López +2"} className={`${campoOscuro} resize-none`} />
          <p className="text-[11px] text-white/40 mt-1.5">Agrega «x4», «(4)» o «+3» para decir cuántas personas son. Lo repetido se ignora.</p>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <button type="button" onClick={enviar} disabled={ocupado || (modo === "uno" ? nombre.trim().length < 2 : lista.trim().length < 2)} className={`${botonDorado} w-full`}>
        {ocupado && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />} Guardar
      </button>
    </div>
  );
}

/* ---------------- Editar ---------------- */

function FormularioEditar({
  token, inv, mesas, respuesta, titulo, urlInvitacion, publicada, alTerminar,
}: {
  token: string; inv: InvitadoCompleto; mesas: MesaNumerada[] | null; respuesta: RespuestaDeInvitado | undefined;
  titulo: string; urlInvitacion: string; publicada: boolean; alTerminar: () => void;
}) {
  const [v, setV] = useState({ nombre: inv.nombre, personas: String(inv.personas), telefono: inv.telefono ?? "", grupo: inv.grupo ?? "", nota: inv.nota ?? "", mesaId: inv.mesa_id ?? "" });
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const conHogar = Boolean(inv.hogar_id);
  const poner = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value });

  const llamar = async (init: RequestInit) => {
    setError(""); setOcupado(true);
    try {
      const r = await fetch(`/api/lista/${token}/invitados`, { headers: { "Content-Type": "application/json" }, ...init });
      const c = await r.json().catch(() => ({}));
      if (!r.ok) return setError(c.error ?? "No se pudo guardar.");
      alTerminar();
    } finally { setOcupado(false); }
  };

  const guardar = () => llamar({
    method: "PATCH",
    body: JSON.stringify({ id: inv.id, nombre: v.nombre, personas: Number(v.personas), telefono: v.telefono, grupo: v.grupo, nota: v.nota, ...(conHogar || !mesas ? {} : { mesaId: v.mesaId }) }),
  });

  const mensaje = `Hola ${inv.nombre.split(" ")[0]} 💛 Te esperamos en ${titulo}. Confirma tu asistencia aquí: ${urlInvitacion}`;
  const wa = !respuesta && publicada ? enlaceWhatsApp(inv.telefono, mensaje) : null;

  return (
    <div className="space-y-4">
      {respuesta && (
        <p className={`text-sm rounded-xl px-4 py-3 border ${respuesta.asiste ? COLOR.viene : COLOR.no_viene}`}>
          {respuesta.asiste ? `Confirmó: ${respuesta.cantidad} ${respuesta.cantidad === 1 ? "persona" : "personas"}.` : "Respondió que no puede asistir."}
        </p>
      )}
      {wa && (
        <a href={wa} target="_blank" rel="noopener noreferrer" className={`${botonSuave} w-full text-emerald-300`}><MessageCircle className="w-4 h-4" aria-hidden /> Recordárselo por WhatsApp</a>
      )}
      {!respuesta && publicada && !inv.telefono && <p className="text-[11px] text-white/40">Agrega su teléfono para recordarle por WhatsApp con un toque.</p>}
      <div><label htmlFor="ed-nombre" className={etiquetaOscura}>Nombre</label><input id="ed-nombre" value={v.nombre} onChange={poner("nombre")} maxLength={80} className={campoOscuro} /></div>
      <div className="grid grid-cols-2 gap-3">
        <div><label htmlFor="ed-personas" className={etiquetaOscura}>Personas</label><input id="ed-personas" type="number" inputMode="numeric" min={1} max={20} value={v.personas} onChange={poner("personas")} className={campoOscuro} /></div>
        <div><label htmlFor="ed-tel" className={etiquetaOscura}>Teléfono</label><input id="ed-tel" type="tel" inputMode="tel" value={v.telefono} onChange={poner("telefono")} maxLength={30} placeholder="809 555 1234" className={campoOscuro} /></div>
      </div>
      <div><label htmlFor="ed-grupo" className={etiquetaOscura}>Grupo</label><input id="ed-grupo" value={v.grupo} onChange={poner("grupo")} maxLength={40} placeholder="Familia de la novia, Trabajo…" className={campoOscuro} /></div>
      <div><label htmlFor="ed-nota" className={etiquetaOscura}>Nota</label><input id="ed-nota" value={v.nota} onChange={poner("nota")} maxLength={200} placeholder="Sin gluten, silla de ruedas…" className={campoOscuro} /></div>
      {mesas && (
        <div>
          <label htmlFor="ed-mesa" className={etiquetaOscura}>Mesa</label>
          {conHogar ? (
            <p className="text-xs text-white/50 bg-white/5 border border-white/10 rounded-xl px-4 py-3">Va con su hogar: cambia la mesa del hogar en la pestaña Mesas.</p>
          ) : (
            <select id="ed-mesa" value={v.mesaId} onChange={poner("mesaId")} className={campoOscuro}>
              <option value="">Sin mesa</option>
              {mesas.map((m) => <option key={m.id} value={m.id}>{etiquetaDeMesa(m)}</option>)}
            </select>
          )}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={guardar} disabled={ocupado} className={`${botonDorado} flex-1`}>{ocupado && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />} Guardar</button>
        <button type="button" disabled={ocupado} aria-label={`Quitar a ${inv.nombre}`}
          onClick={() => { if (window.confirm(`¿Quitar a ${inv.nombre} de la lista?`)) void llamar({ method: "DELETE", body: JSON.stringify({ id: inv.id }) }); }}
          className={`${botonSuave} text-red-300 px-4`}><Trash2 className="w-4 h-4" aria-hidden /></button>
      </div>
    </div>
  );
}
