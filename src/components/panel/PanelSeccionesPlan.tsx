"use client";

import { useState } from "react";
import { otorgarCortesia, quitarCortesia } from "@/lib/acciones-cortesias";
import { estadoDeSecciones, type EstadoDeSeccion, type Seccion } from "@/lib/secciones";
import { CATALOGO, formatoDOP } from "@/lib/planes";
import type { ContratoCapacidades } from "@/lib/capacidades";
import type { Cortesia, DatosInvitacion } from "@/lib/tipos";
import { Gift, BadgeDollarSign, Lock, Loader2, CheckCircle2, AlertTriangle, Layers } from "lucide-react";

/**
 * SECCIONES DEL PLAN
 * ===================
 * Qué lleva esta invitación y por qué. Tres grupos, claros:
 *
 *  · Incluidas en el plan — van encendidas por defecto; se pueden apagar.
 *  · Cortesías — secciones que el plan no trae y se habilitaron aparte,
 *    regaladas o cobradas. Al habilitarlas se encienden al momento.
 *  · No incluidas — con el plan que las trae, para ofrecer la mejora o
 *    habilitarlas como cortesía.
 *
 * Esto es la cara del servidor: guardar rechaza encender una sección que el
 * pedido no tiene (lib/acciones-invitacion.ts), con o sin este panel.
 */

const input =
  "w-full bg-white border border-gray-200 focus:border-[#D4AF37] rounded-lg px-3 py-2 text-sm text-gray-900 focus:outline-none";

export default function PanelSeccionesPlan({
  soloLista = false,
  pedidoId,
  contrato,
  cortesias,
  datos,
  alCambiarSeccion,
  alCambiarCortesias,
}: {
  /**
   * Para invitaciones de código propio: las secciones las pone el HTML, no
   * estos interruptores. Aquí solo se ve qué incluye el pedido y se habilitan
   * cortesías; en «Personalizar» se liga cada parte del diseño a una sección.
   */
  soloLista?: boolean;
  pedidoId: string;
  contrato: ContratoCapacidades;
  cortesias: Cortesia[];
  datos: DatosInvitacion;
  /** Enciende o apaga una sección en el editor. */
  alCambiarSeccion: (s: Seccion, encendida: boolean) => void;
  alCambiarCortesias: (c: Cortesia[]) => void;
}) {
  const [abierta, setAbierta] = useState<string | null>(null);
  const [origen, setOrigen] = useState<"regalo" | "cobrada">("regalo");
  const [monto, setMonto] = useState("");
  const [nota, setNota] = useState("");
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);

  const estados = estadoDeSecciones(contrato, cortesias, datos);
  const incluidas = estados.filter((e) => e.origen === "plan");
  const deCortesia = estados.filter((e) => e.origen === "cortesia");
  const noIncluidas = estados.filter((e) => e.origen === null);
  const nombrePlan = CATALOGO[contrato.plan].nombre;

  const abrir = (id: string) => {
    setAbierta(abierta === id ? null : id);
    setOrigen("regalo");
    setMonto("");
    setNota("");
    setAviso(null);
  };

  const habilitar = async (e: EstadoDeSeccion) => {
    setAviso(null);
    setOcupado(e.seccion.id);
    try {
      const r = await otorgarCortesia(pedidoId, e.seccion.id, origen, origen === "cobrada" ? Number(monto) : null, nota);
      if (!r.ok) {
        setAviso({ tipo: "error", texto: r.error });
        return;
      }
      alCambiarCortesias(r.cortesias);
      // El servidor ya la encendió en la invitación guardada; se refleja aquí.
      alCambiarSeccion(e.seccion, true);
      setAbierta(null);
      setAviso({
        tipo: "ok",
        texto:
          `«${e.seccion.nombre}» habilitada y encendida.` +
          (origen === "cobrada" ? ` Se sumaron ${formatoDOP(Number(monto))} al precio del pedido (ahora ${formatoDOP(r.precio)}).` : "") +
          (r.formularioReabierto
            ? " El cliente ya había completado su formulario: se reabrió para que responda solo lo nuevo. Mándale otra vez el mismo enlace del formulario."
            : "") +
          (r.aviso ? ` ${r.aviso}` : ""),
      });
    } finally {
      setOcupado(null);
    }
  };

  const quitar = async (e: EstadoDeSeccion) => {
    if (!window.confirm(`¿Quitar la cortesía «${e.seccion.nombre}»? La sección dejará de estar disponible para este pedido.`)) return;
    setAviso(null);
    setOcupado(e.seccion.id);
    try {
      const r = await quitarCortesia(pedidoId, e.seccion.id);
      if (!r.ok) {
        setAviso({ tipo: "error", texto: r.error });
        return;
      }
      alCambiarCortesias(r.cortesias);
      setAviso({ tipo: "ok", texto: `Cortesía «${e.seccion.nombre}» quitada.${r.aviso ? ` ${r.aviso}` : ""}` });
    } finally {
      setOcupado(null);
    }
  };

  return (
    <section id="tarjeta-secciones-plan" className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm scroll-mt-24">
      <h2 className="font-serif text-lg text-gray-900 flex items-center gap-2">
        <Layers className="w-4 h-4 text-[#D4AF37]" /> Secciones del plan
      </h2>
      <p className="text-[11px] text-gray-400 mt-0.5">
        {soloLista
          ? `Plan ${nombrePlan}. En una invitación de código propio, cada parte del diseño se muestra según esta lista: ligas cada una en «Personalizar». Lo que no esté incluido se oculta; se habilita como cortesía.`
          : `Plan ${nombrePlan}. Lo que incluye ya viene encendido; lo demás se habilita como cortesía y se enciende al momento. Se guarda con «Guardar cambios».`}
      </p>

      {aviso && (
        <p
          className={`mt-4 text-xs font-medium px-4 py-3 rounded-xl flex items-start gap-2 ${
            aviso.tipo === "ok"
              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
              : "bg-red-50 text-red-600 border border-red-200"
          }`}
        >
          {aviso.tipo === "ok" ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          {aviso.texto}
        </p>
      )}

      <div className="mt-5 space-y-6">
        <Grupo titulo={`Incluidas en el plan ${nombrePlan}`} vacio="Este plan no incluye secciones opcionales." filas={incluidas}>
          {(e) => (
            <Fila key={e.seccion.id} seccion={e.seccion}>
              {!soloLista && <Interruptor e={e} alCambiar={alCambiarSeccion} />}
            </Fila>
          )}
        </Grupo>

        {deCortesia.length > 0 && (
          <Grupo titulo="Cortesías" filas={deCortesia} vacio="">
            {(e) => (
              <Fila
                key={e.seccion.id}
                seccion={e.seccion}
                etiqueta={
                  e.cortesia?.origen === "cobrada" ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                      <BadgeDollarSign className="w-3 h-3" /> Cobrada · {formatoDOP(e.cortesia.monto ?? 0)}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                      <Gift className="w-3 h-3" /> Regalo
                    </span>
                  )
                }
                detalle={e.cortesia?.nota || undefined}
              >
                {!soloLista && <Interruptor e={e} alCambiar={alCambiarSeccion} />}
                <button
                  type="button"
                  onClick={() => void quitar(e)}
                  disabled={ocupado !== null || e.activa}
                  title={e.activa ? "Apágala y guarda antes de quitar la cortesía" : "Quitar la cortesía"}
                  className="text-[10px] text-gray-400 hover:text-red-600 disabled:opacity-40 disabled:hover:text-gray-400"
                >
                  Quitar
                </button>
              </Fila>
            )}
          </Grupo>
        )}

        {noIncluidas.length > 0 && (
          <Grupo titulo="No incluidas en este plan" filas={noIncluidas} vacio="">
            {(e) => (
              <div key={e.seccion.id} className="border border-gray-100 rounded-xl">
                <Fila
                  seccion={e.seccion}
                  etiqueta={
                    <span className="inline-flex items-center gap-1 text-[10px] text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                      <Lock className="w-3 h-3" /> Desde {CATALOGO[e.desdePlan].nombre}
                    </span>
                  }
                  sinBorde
                >
                  <button
                    type="button"
                    onClick={() => abrir(e.seccion.id)}
                    className="text-[11px] font-semibold text-[#8A6D1F] hover:underline shrink-0"
                  >
                    {abierta === e.seccion.id ? "Cancelar" : "Habilitar…"}
                  </button>
                </Fila>

                {abierta === e.seccion.id && (
                  <div className="px-4 pb-4 space-y-3 border-t border-gray-100 pt-3">
                    <div className="flex flex-wrap gap-4 text-xs text-gray-700">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input type="radio" checked={origen === "regalo"} onChange={() => setOrigen("regalo")} className="accent-[#D4AF37]" />
                        <Gift className="w-3.5 h-3.5 text-emerald-600" /> Regalo de Invifty
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input type="radio" checked={origen === "cobrada"} onChange={() => setOrigen("cobrada")} className="accent-[#D4AF37]" />
                        <BadgeDollarSign className="w-3.5 h-3.5 text-amber-600" /> Se cobra aparte
                      </label>
                    </div>
                    {origen === "cobrada" && (
                      <div>
                        <input
                          type="number"
                          min={1}
                          value={monto}
                          onChange={(ev) => setMonto(ev.target.value)}
                          placeholder="Monto en pesos (ej. 500)"
                          className={input}
                        />
                        <p className="text-[10px] text-gray-400 mt-1">
                          Se suma al precio del pedido, para que el saldo por cobrar sea el verdadero.
                        </p>
                      </div>
                    )}
                    <input
                      value={nota}
                      onChange={(ev) => setNota(ev.target.value)}
                      maxLength={200}
                      placeholder="Nota (opcional): por qué, o qué se acordó"
                      className={input}
                    />
                    <button
                      type="button"
                      onClick={() => void habilitar(e)}
                      disabled={ocupado !== null || (origen === "cobrada" && !(Number(monto) > 0))}
                      className="inline-flex items-center gap-2 bg-[#D4AF37] hover:bg-[#F2D06B] text-black text-xs font-bold px-5 py-2.5 rounded-xl transition-colors disabled:opacity-50"
                    >
                      {ocupado === e.seccion.id && <Loader2 className="w-4 h-4 animate-spin" />}
                      Habilitar y encender
                    </button>
                  </div>
                )}
              </div>
            )}
          </Grupo>
        )}
      </div>
    </section>
  );
}

function Interruptor({
  e, alCambiar,
}: { e: EstadoDeSeccion; alCambiar: (s: Seccion, encendida: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 cursor-pointer shrink-0">
      <input
        type="checkbox"
        checked={e.activa}
        onChange={(ev) => alCambiar(e.seccion, ev.target.checked)}
        className="w-4 h-4 accent-[#D4AF37]"
        aria-label={`Mostrar «${e.seccion.nombre}»`}
      />
      <span className="text-[10px] text-gray-400 w-12">{e.activa ? "Visible" : "Oculta"}</span>
    </label>
  );
}

function Grupo({
  titulo, filas, vacio, children,
}: {
  titulo: string;
  filas: EstadoDeSeccion[];
  vacio: string;
  children: (e: EstadoDeSeccion) => React.ReactNode;
}) {
  return (
    <div>
      <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-3">{titulo}</h3>
      {filas.length === 0 ? (
        vacio ? <p className="text-xs text-gray-400">{vacio}</p> : null
      ) : (
        <div className="space-y-2">{filas.map(children)}</div>
      )}
    </div>
  );
}

function Fila({
  seccion, etiqueta, detalle, sinBorde, children,
}: {
  seccion: Seccion;
  etiqueta?: React.ReactNode;
  detalle?: string;
  sinBorde?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={`flex items-center gap-3 px-4 py-3 ${sinBorde ? "" : "border border-gray-100 rounded-xl"}`}>
      <div className="min-w-0 flex-1">
        <p className="text-sm text-gray-900 flex items-center gap-2 flex-wrap">
          {seccion.nombre}
          {etiqueta}
        </p>
        <p className="text-[11px] text-gray-400 leading-snug mt-0.5">{detalle ?? seccion.descripcion}</p>
      </div>
      <div className="flex items-center gap-3">{children}</div>
    </div>
  );
}
