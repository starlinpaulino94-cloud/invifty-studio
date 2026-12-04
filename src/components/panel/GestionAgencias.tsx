"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Loader2, Plus, PauseCircle, PlayCircle } from "lucide-react";
import { BotonCopiar } from "./Interactivos";
import { crearAgencia, cambiarEstadoAgencia } from "@/lib/acciones-agencias";
import { codigoDeAgencia } from "@/lib/agencias";

export interface AgenciaConResumen {
  id: string;
  nombre: string;
  codigo: string;
  contacto: string | null;
  notas: string | null;
  activa: boolean;
  enlace: string;
  pedidos: number;
  ultimos30: number;
  conFormulario: number;
  /** «hace 3 días»; lo calcula el servidor. */
  ultimo: string | null;
}

const campo =
  "w-full bg-white border border-gray-200 focus:border-[#D4AF37] rounded-lg px-3 py-2.5 text-sm text-gray-900 focus:outline-none";

export default function GestionAgencias({
  agencias,
  enlaceGeneral,
}: {
  agencias: AgenciaConResumen[];
  enlaceGeneral: string;
}) {
  const router = useRouter();
  const [pendiente, empezar] = useTransition();
  const [nombre, setNombre] = useState("");
  const [codigo, setCodigo] = useState("");
  const [contacto, setContacto] = useState("");
  const [notas, setNotas] = useState("");
  const [mensaje, setMensaje] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [ocupada, setOcupada] = useState<string | null>(null);

  const codigoSugerido = codigoDeAgencia(nombre);

  const crear = (ev: React.FormEvent) => {
    ev.preventDefault();
    setMensaje(null);
    empezar(async () => {
      const r = await crearAgencia({ nombre, codigo, contacto, notas });
      if (!r.ok) return setMensaje({ tipo: "error", texto: r.error });
      setMensaje({ tipo: "ok", texto: `Agencia creada. Su enlace usa el código «${r.codigo}».` });
      setNombre("");
      setCodigo("");
      setContacto("");
      setNotas("");
      router.refresh();
    });
  };

  const alternar = async (a: AgenciaConResumen) => {
    setOcupada(a.id);
    setMensaje(null);
    const r = await cambiarEstadoAgencia(a.id, !a.activa);
    setOcupada(null);
    if (!r.ok) return setMensaje({ tipo: "error", texto: r.error });
    router.refresh();
  };

  return (
    <div className="space-y-6">
      {mensaje && (
        <p
          role="status"
          className={`text-xs px-4 py-3 rounded-xl flex items-start gap-2 border ${
            mensaje.tipo === "ok" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-red-50 text-red-600 border-red-200"
          }`}
        >
          {mensaje.tipo === "ok" ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          {mensaje.texto}
        </p>
      )}

      <form onSubmit={crear} className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm space-y-4">
        <h2 className="font-serif text-lg text-gray-900">Nueva agencia</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="ag-nombre" className="block text-xs font-semibold text-gray-700 mb-1.5">Nombre</label>
            <input id="ag-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} placeholder="Eventos Luna" className={campo} />
          </div>
          <div>
            <label htmlFor="ag-codigo" className="block text-xs font-semibold text-gray-700 mb-1.5">
              Código del enlace <span className="font-normal text-gray-400">(opcional)</span>
            </label>
            <input id="ag-codigo" value={codigo} onChange={(e) => setCodigo(e.target.value)} maxLength={40} placeholder={codigoSugerido || "eventos-luna"} className={`${campo} font-mono`} />
          </div>
          <div>
            <label htmlFor="ag-contacto" className="block text-xs font-semibold text-gray-700 mb-1.5">
              Contacto <span className="font-normal text-gray-400">(opcional)</span>
            </label>
            <input id="ag-contacto" value={contacto} onChange={(e) => setContacto(e.target.value)} maxLength={120} placeholder="Nombre y teléfono de quien lleva la cuenta" className={campo} />
          </div>
          <div>
            <label htmlFor="ag-notas" className="block text-xs font-semibold text-gray-700 mb-1.5">
              Notas <span className="font-normal text-gray-400">(opcional)</span>
            </label>
            <input id="ag-notas" value={notas} onChange={(e) => setNotas(e.target.value)} maxLength={500} placeholder="Acuerdo, comisión, lo que haga falta recordar" className={campo} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={pendiente || nombre.trim().length < 2}
            className="inline-flex items-center gap-2 bg-[#0D0D0F] text-white text-xs font-semibold px-5 py-2.5 rounded-xl hover:bg-black disabled:opacity-50"
          >
            {pendiente ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4 text-[#D4AF37]" />}
            Crear agencia
          </button>
          {(codigo.trim() || codigoSugerido) && (
            <span className="text-[11px] text-gray-400 break-all">
              Su enlace terminará en <code className="font-mono">?ag={codigoDeAgencia(codigo.trim() || nombre) || "…"}</code>
            </span>
          )}
        </div>
      </form>

      <section aria-label="Agencias" className="space-y-3">
        {agencias.length === 0 ? (
          <div className="bg-white border border-dashed border-gray-200 rounded-2xl p-8 text-center">
            <p className="text-sm text-gray-500">Todavía no hay ninguna agencia.</p>
            <p className="text-xs text-gray-400 mt-1">
              El enlace general <code className="font-mono">{enlaceGeneral}</code> funciona sin agencia: sirve para tu propia
              promoción.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {agencias.map((a) => (
              <li key={a.id} className={`bg-white border rounded-2xl p-5 shadow-sm ${a.activa ? "border-gray-100" : "border-gray-200 opacity-70"}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-serif text-lg text-gray-900 flex items-center gap-2">
                      {a.nombre}
                      {!a.activa && (
                        <span className="text-[10px] font-sans font-semibold uppercase tracking-wide bg-gray-100 text-gray-500 rounded-full px-2 py-0.5">
                          En pausa
                        </span>
                      )}
                    </p>
                    {(a.contacto || a.notas) && (
                      <p className="text-xs text-gray-500 mt-0.5">{[a.contacto, a.notas].filter(Boolean).join(" · ")}</p>
                    )}
                  </div>
                  <button
                    onClick={() => alternar(a)}
                    disabled={ocupada === a.id}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-600 hover:text-gray-900 border border-gray-200 hover:border-gray-400 rounded-lg px-3 py-1.5 disabled:opacity-50"
                  >
                    {ocupada === a.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : a.activa ? <PauseCircle className="w-3.5 h-3.5" /> : <PlayCircle className="w-3.5 h-3.5" />}
                    {a.activa ? "Pausar" : "Reactivar"}
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <code className="text-[11px] font-mono bg-gray-50 border border-gray-100 rounded-lg px-3 py-1.5 text-gray-600 break-all">{a.enlace}</code>
                  <BotonCopiar texto={a.enlace} etiqueta="Copiar enlace" />
                </div>

                <dl className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                  {[
                    ["Clientes", a.pedidos],
                    ["Últimos 30 días", a.ultimos30],
                    ["Llenaron el formulario", a.conFormulario],
                  ].map(([etiqueta, valor]) => (
                    <div key={etiqueta as string} className="bg-gray-50 rounded-xl py-2.5">
                      <dd className="font-serif text-xl text-gray-900">{valor}</dd>
                      <dt className="text-[10px] uppercase tracking-wide text-gray-400">{etiqueta}</dt>
                    </div>
                  ))}
                  <div className="bg-gray-50 rounded-xl py-2.5">
                    <dd className="text-sm text-gray-900 pt-1">{a.ultimo ?? "—"}</dd>
                    <dt className="text-[10px] uppercase tracking-wide text-gray-400 pt-0.5">Último cliente</dt>
                  </div>
                </dl>
                {!a.activa && (
                  <p className="text-[11px] text-gray-400 mt-3">
                    Mientras esté en pausa su enlace sigue mostrando las plantillas, pero lo que elijan ya no se le atribuye.
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
