"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, ExternalLink, Link2, Loader2, MessageCircle, Plus, Send, Trash2 } from "lucide-react";
import { BotonCopiar } from "./Interactivos";
import { crearEnlacePlantilla, revocarEnlacePlantilla } from "@/lib/acciones-enlaces-plantilla";
import {
  enlaceDeWhatsApp, estaVigente, mensajeParaEnviar, ordenarEnlaces, textoDeAperturas, urlDeEnlacePrivado,
  urlPublicaDePlantilla, type EnlaceFila,
} from "@/lib/enlaces-plantilla";
import { ORDEN_TIPOS_EVENTO, TIPOS_EVENTO } from "@/lib/planes";
import { haceTiempo } from "@/lib/tiempo";
import type { TipoEvento } from "@/lib/tipos";

const campo =
  "w-full bg-white border border-gray-200 focus:border-[#D4AF37] rounded-lg px-3 py-2.5 text-sm text-gray-900 focus:outline-none";
const etiquetaCampo = "block text-xs font-semibold text-gray-700 mb-1.5";

export interface AgenciaParaEnviar {
  id: string;
  nombre: string;
  codigo: string;
}

/** Copiar, mandar por WhatsApp y abrir un enlace. */
function AccionesDeEnlace({ url, mensaje }: { url: string; mensaje: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <BotonCopiar texto={url} etiqueta="Copiar enlace" />
      <a
        href={enlaceDeWhatsApp(mensaje)}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border bg-white border-gray-200 text-gray-600 hover:border-gray-400"
      >
        <MessageCircle className="w-3.5 h-3.5 text-emerald-600" /> Enviar por WhatsApp
      </a>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border bg-white border-gray-200 text-gray-600 hover:border-gray-400"
      >
        <ExternalLink className="w-3.5 h-3.5" /> Abrir
      </a>
    </div>
  );
}

function CajaDeEnlace({ url }: { url: string }) {
  return (
    <input
      readOnly
      value={url}
      onFocus={(e) => e.currentTarget.select()}
      aria-label="Enlace"
      className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-xs font-mono text-gray-700 focus:outline-none"
    />
  );
}

/**
 * ENVIAR UNA PLANTILLA
 * =====================
 * Dos maneras de que alguien vea el diseño:
 *  · el enlace del CATÁLOGO PÚBLICO (solo si la plantilla está publicada), que
 *    puede llevar el código de una agencia para atribuirle lo que elijan;
 *  · un enlace PRIVADO por destinatario, que sirve aunque la plantilla no esté
 *    publicada, se puede revocar y cuenta cuántas veces lo abrieron.
 */
export default function EnviarPlantilla({
  plantillaId,
  nombre,
  lista,
  sucio,
  publica,
  tiposEvento,
  agencias,
  enlacesIniciales,
  urlBase,
}: {
  plantillaId: string;
  nombre: string;
  /** Convertida en plantilla editable y guardada: sin eso el enlace se vería vacío. */
  lista: boolean;
  /** Hay cambios sin guardar: el enlace mostraría la última versión GUARDADA. */
  sucio: boolean;
  publica: boolean;
  tiposEvento: string[];
  agencias: AgenciaParaEnviar[];
  enlacesIniciales: EnlaceFila[];
  urlBase: string;
}) {
  const [pendiente, empezar] = useTransition();
  const [enlaces, setEnlaces] = useState<EnlaceFila[]>(() => ordenarEnlaces(enlacesIniciales));
  const [paraQuien, setParaQuien] = useState("");
  const [agenciaId, setAgenciaId] = useState("");
  const [evento, setEvento] = useState("");
  const [eventoPublico, setEventoPublico] = useState("");
  const [agenciaPublica, setAgenciaPublica] = useState("");
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);

  const eventos = ORDEN_TIPOS_EVENTO.filter((t) => tiposEvento.length === 0 || tiposEvento.includes(t));
  const nombreAgencia = (id: string | null) => agencias.find((a) => a.id === id)?.nombre ?? null;

  const urlPublica = urlPublicaDePlantilla(urlBase, plantillaId, {
    evento: eventoPublico || null,
    agencia: agencias.find((a) => a.id === agenciaPublica)?.codigo ?? null,
  });

  const elegirAgencia = (id: string) => {
    setAgenciaId(id);
    // Si no se escribió para quién es, se propone la agencia: es lo más común.
    if (id && !paraQuien.trim()) setParaQuien(nombreAgencia(id) ?? "");
  };

  const crear = (ev: React.FormEvent) => {
    ev.preventDefault();
    setMensaje(null);
    empezar(async () => {
      const r = await crearEnlacePlantilla(plantillaId, { etiqueta: paraQuien, agencia_id: agenciaId, evento });
      if (!r.ok) return setMensaje({ tipo: "error", texto: r.error });
      setEnlaces((prev) => ordenarEnlaces([r.enlace, ...prev]));
      setParaQuien("");
      setMensaje({ tipo: "ok", texto: "Enlace creado. Cópialo o mándalo por WhatsApp." });
    });
  };

  const revocar = async (e: EnlaceFila) => {
    if (!window.confirm(`¿Revocar el enlace de «${e.etiqueta}»?\n\nDeja de funcionar en el acto: quien lo abra verá «no encontrado». No se puede deshacer (puedes crear otro).`)) return;
    setMensaje(null);
    setOcupado(e.id);
    const r = await revocarEnlacePlantilla(e.id);
    setOcupado(null);
    if (!r.ok) return setMensaje({ tipo: "error", texto: r.error });
    setEnlaces((prev) => ordenarEnlaces(prev.map((x) => (x.id === e.id ? { ...x, revocado_en: new Date().toISOString() } : x))));
    setMensaje({ tipo: "ok", texto: "Enlace revocado." });
  };

  return (
    <div className="space-y-6">
      {sucio && (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          Hay cambios sin guardar: quien abra un enlace verá la última versión GUARDADA. Pulsa «Guardar plantilla» antes de mandarlo.
        </p>
      )}

      {/* ---- Catálogo público ---- */}
      <div className="rounded-xl bg-gray-50 p-4 space-y-3">
        <p className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
          <Link2 className="w-3.5 h-3.5 text-[#B08D2A]" /> Enlace del catálogo público
        </p>
        {publica ? (
          <>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="env-evento-pub" className={etiquetaCampo}>Ejemplo de evento</label>
                <select id="env-evento-pub" value={eventoPublico} onChange={(e) => setEventoPublico(e.target.value)} className={campo}>
                  <option value="">El del diseño</option>
                  {eventos.map((t) => <option key={t} value={t}>{TIPOS_EVENTO[t as TipoEvento]}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="env-agencia-pub" className={etiquetaCampo}>De parte de la agencia <span className="font-normal text-gray-400">(opcional)</span></label>
                <select id="env-agencia-pub" value={agenciaPublica} onChange={(e) => setAgenciaPublica(e.target.value)} className={campo}>
                  <option value="">Ninguna</option>
                  {agencias.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
                </select>
              </div>
            </div>
            <CajaDeEnlace url={urlPublica} />
            <AccionesDeEnlace url={urlPublica} mensaje={mensajeParaEnviar(nombre, urlPublica, nombreAgencia(agenciaPublica))} />
            <p className="text-[11px] text-gray-500 leading-relaxed">
              Quien lo abre puede ver el catálogo completo y elegir la plantilla. Con una agencia elegida, lo que elijan queda atribuido a ella.
            </p>
          </>
        ) : (
          <p className="text-[11px] text-gray-500 leading-relaxed">
            Esta plantilla <strong>no está publicada</strong> en el catálogo, así que este enlace no funcionaría. Para mandarla sin publicarla, crea un
            enlace privado aquí abajo; o publícala en «Catálogo público y gestión» si quieres que la vea cualquiera.
          </p>
        )}
      </div>

      {/* ---- Enlaces privados ---- */}
      <div className="space-y-4">
        <p className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
          <Send className="w-3.5 h-3.5 text-[#B08D2A]" /> Enlaces privados (uno por persona o agencia)
        </p>

        {!lista ? (
          <p className="text-[11px] text-gray-500">Convierte el código en plantilla editable y guarda para poder crear enlaces.</p>
        ) : (
          <form onSubmit={crear} className="rounded-xl border border-gray-100 p-4 space-y-3">
            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="env-quien" className={etiquetaCampo}>Para quién es</label>
                <input id="env-quien" value={paraQuien} onChange={(e) => setParaQuien(e.target.value)} maxLength={80} placeholder="Eventos Soleil" className={campo} />
              </div>
              <div>
                <label htmlFor="env-agencia" className={etiquetaCampo}>Agencia <span className="font-normal text-gray-400">(opcional)</span></label>
                <select id="env-agencia" value={agenciaId} onChange={(e) => elegirAgencia(e.target.value)} className={campo}>
                  <option value="">Ninguna</option>
                  {agencias.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="env-evento" className={etiquetaCampo}>Ejemplo de evento</label>
                <select id="env-evento" value={evento} onChange={(e) => setEvento(e.target.value)} className={campo}>
                  <option value="">El del diseño</option>
                  {eventos.map((t) => <option key={t} value={t}>{TIPOS_EVENTO[t as TipoEvento]}</option>)}
                </select>
              </div>
            </div>
            <button
              type="submit"
              disabled={pendiente}
              className="inline-flex items-center gap-2 text-xs font-semibold px-4 py-2.5 rounded-xl border bg-[#0D0D0F] text-white border-[#0D0D0F] hover:bg-black disabled:opacity-50"
            >
              {pendiente ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4 text-[#D4AF37]" />}
              Crear enlace
            </button>
            <p className="text-[11px] text-gray-500 leading-relaxed">
              Quien lo abre ve el diseño con datos de ejemplo, solo para mirar (sin catálogo ni botón de elegir), aunque la plantilla no esté publicada.
              Antes de mandarlo, comprueba que el diseño no trae nombres, fotos ni teléfonos de ningún cliente.
            </p>
          </form>
        )}

        {mensaje && (
          <p
            role={mensaje.tipo === "error" ? "alert" : "status"}
            className={`text-xs px-4 py-3 rounded-xl border ${mensaje.tipo === "ok" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-red-50 text-red-600 border-red-200"}`}
          >
            {mensaje.texto}
          </p>
        )}

        {enlaces.length === 0 ? (
          <p className="text-[11px] text-gray-400">Todavía no has creado enlaces privados para esta plantilla.</p>
        ) : (
          <ul className="space-y-3">
            {enlaces.map((e) => {
              const url = urlDeEnlacePrivado(urlBase, e.token);
              const vigente = estaVigente(e);
              const agencia = nombreAgencia(e.agencia_id);
              return (
                <li key={e.id} className={`rounded-xl border p-4 space-y-2.5 ${vigente ? "border-gray-100 bg-white" : "border-gray-100 bg-gray-50/60 opacity-70"}`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-900 truncate">{e.etiqueta}</p>
                      <p className="text-[11px] text-gray-500">
                        {agencia && agencia !== e.etiqueta ? `${agencia} · ` : ""}creado {haceTiempo(e.creado_en)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className={`text-[11px] font-semibold ${!vigente ? "text-red-600" : e.vistas > 0 ? "text-emerald-700" : "text-gray-500"}`}>
                        {vigente ? textoDeAperturas(e.vistas) : "Revocado"}
                      </p>
                      {vigente && e.ultima_vista_en && <p className="text-[11px] text-gray-400">última vez {haceTiempo(e.ultima_vista_en)}</p>}
                    </div>
                  </div>
                  {vigente && (
                    <>
                      <CajaDeEnlace url={url} />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <AccionesDeEnlace url={url} mensaje={mensajeParaEnviar(nombre, url, e.etiqueta)} />
                        <button
                          type="button"
                          onClick={() => void revocar(e)}
                          disabled={ocupado === e.id}
                          className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border bg-white border-gray-200 text-red-600 hover:bg-red-50 disabled:opacity-50"
                        >
                          {ocupado === e.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />} Revocar
                        </button>
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
