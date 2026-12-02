"use client";

import { useCallback, useEffect, useState } from "react";
import {
  borrarPlantillaHtml, guardarComoPlantillaHtml, listarPlantillasHtml, usarPlantillaHtml,
  type ResumenPlantillaHtml,
} from "@/lib/acciones-plantillas-html";
import type { PlantillaHtml } from "@/lib/plantilla-html";
import { Library, Save, Trash2, Loader2, AlertTriangle, CheckCircle2 } from "lucide-react";

/**
 * PLANTILLAS GUARDADAS
 * =====================
 * Las invitaciones de código propio ya convertidas en plantilla editable se
 * guardan aquí y se reutilizan: se elige una, se cambia lo que haga falta
 * (colores, textos, imágenes…) y es la invitación del pedido nuevo.
 *
 * Usar una plantilla NO guarda nada por sí sola: el editor muestra el
 * resultado, el equipo lo revisa y pulsa «Guardar cambios».
 */

const input =
  "w-full bg-white border border-gray-200 focus:border-[#D4AF37] rounded-lg px-3 py-2 text-sm text-gray-900 focus:outline-none";

export interface PlantillaAplicada {
  nombre: string;
  codigoHtml: string;
  plantillaHtml: PlantillaHtml;
  archivos: Record<string, string>;
  textosPorRevisar: number;
}

export default function BibliotecaPlantillas({
  invitacionId,
  convertida,
  hayCodigo,
  guardarAntes,
  alAplicar,
}: {
  invitacionId: string;
  /** ¿La invitación actual ya es una plantilla editable? (si no, no se puede guardar) */
  convertida: boolean;
  /** ¿Ya hay código? (usar una plantilla lo reemplazaría) */
  hayCodigo: boolean;
  /** Guarda la invitación tal como está: se guarda como plantilla lo que está guardado. */
  guardarAntes: () => Promise<{ ok: boolean; error?: string }>;
  alAplicar: (p: PlantillaAplicada) => void;
}) {
  const [lista, setLista] = useState<ResumenPlantillaHtml[] | null>(null);
  const [errorLista, setErrorLista] = useState("");
  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);

  const mostrar = useCallback((r: Awaited<ReturnType<typeof listarPlantillasHtml>>) => {
    if (r.ok) {
      setLista(r.plantillas);
      setErrorLista("");
    } else {
      setLista([]);
      setErrorLista(r.error);
    }
  }, []);

  const cargar = useCallback(async () => mostrar(await listarPlantillasHtml()), [mostrar]);

  // La primera carga: el resultado llega después de la petición, no durante el render.
  useEffect(() => {
    let vigente = true;
    void listarPlantillasHtml().then((r) => {
      if (vigente) mostrar(r);
    });
    return () => {
      vigente = false;
    };
  }, [mostrar]);

  const guardarPlantilla = async () => {
    setAviso(null);
    setOcupado("guardar");
    try {
      const guardada = await guardarAntes();
      if (!guardada.ok) {
        setAviso({ tipo: "error", texto: guardada.error ?? "No se pudo guardar la invitación antes de crear la plantilla." });
        return;
      }
      const r = await guardarComoPlantillaHtml(invitacionId, nombre, descripcion);
      if (!r.ok) {
        setAviso({ tipo: "error", texto: r.error });
        return;
      }
      setNombre("");
      setDescripcion("");
      setAviso({ tipo: "ok", texto: "Plantilla guardada. Ya está disponible para otros pedidos." });
      await cargar();
    } finally {
      setOcupado(null);
    }
  };

  const usar = async (p: ResumenPlantillaHtml) => {
    if (hayCodigo && !window.confirm(
      `Esto reemplaza el código y la personalización actuales de esta invitación por la plantilla «${p.nombre}». ` +
      "No se guarda hasta que pulses «Guardar cambios». ¿Continuar?"
    )) return;

    setAviso(null);
    setOcupado(p.id);
    try {
      const r = await usarPlantillaHtml(invitacionId, p.id);
      if (!r.ok) {
        setAviso({ tipo: "error", texto: r.error });
        return;
      }
      alAplicar(r);
      setAviso({
        tipo: "ok",
        texto:
          `Plantilla «${r.nombre}» aplicada. ` +
          (r.textosPorRevisar > 0
            ? `${r.textosPorRevisar} textos vienen de la plantilla original: revísalos en «Personalizar». `
            : "") +
          "Pulsa «Guardar cambios» para conservarla.",
      });
    } finally {
      setOcupado(null);
    }
  };

  const borrar = async (p: ResumenPlantillaHtml) => {
    if (!window.confirm(
      `¿Borrar la plantilla «${p.nombre}»? Las invitaciones que ya la usaron no cambian.`
    )) return;
    setAviso(null);
    setOcupado(p.id);
    try {
      const r = await borrarPlantillaHtml(p.id);
      if (!r.ok) setAviso({ tipo: "error", texto: r.error });
      else await cargar();
    } finally {
      setOcupado(null);
    }
  };

  return (
    <section className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm">
      <h2 className="font-serif text-lg text-gray-900 flex items-center gap-2">
        <Library className="w-4 h-4 text-[#D4AF37]" /> Plantillas guardadas
      </h2>
      <p className="text-[11px] text-gray-400 mt-0.5">
        Parte de un diseño que ya hiciste: elígelo, cambia lo que haga falta y es la invitación de este pedido.
      </p>

      {aviso && (
        <p
          className={`mt-4 text-xs font-medium px-4 py-3 rounded-xl flex items-start gap-2 ${
            aviso.tipo === "ok"
              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
              : "bg-red-50 text-red-600 border border-red-200"
          }`}
        >
          {aviso.tipo === "ok"
            ? <CheckCircle2 className="w-4 h-4 shrink-0" />
            : <AlertTriangle className="w-4 h-4 shrink-0" />}
          {aviso.texto}
        </p>
      )}

      <div className="mt-4">
        {lista === null ? (
          <p className="text-xs text-gray-400 flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Cargando…
          </p>
        ) : errorLista ? (
          <p className="text-xs text-amber-700 flex items-start gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
            {errorLista}
          </p>
        ) : lista.length === 0 ? (
          <p className="text-xs text-gray-400">
            Todavía no hay ninguna. Convierte un código en plantilla editable y guárdalo aquí abajo.
          </p>
        ) : (
          <ul className="grid sm:grid-cols-2 gap-3">
            {lista.map((p) => (
              <li key={p.id} className="border border-gray-200 rounded-xl p-4 flex flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-gray-900 truncate">{p.nombre}</p>
                    {p.descripcion && (
                      <p className="text-[11px] text-gray-500 leading-snug mt-0.5 line-clamp-2">{p.descripcion}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void borrar(p)}
                    disabled={ocupado !== null}
                    aria-label={`Borrar la plantilla ${p.nombre}`}
                    className="text-gray-300 hover:text-red-600 shrink-0 disabled:opacity-40"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <span className="flex">
                    {p.colores.map((c, i) => (
                      <span
                        key={i}
                        className="w-5 h-5 rounded-full border border-white shadow-sm"
                        style={{ backgroundColor: c, marginLeft: i ? -6 : 0 }}
                      />
                    ))}
                  </span>
                  <span className="text-[10px] text-gray-400">
                    {p.textos} textos · {p.imagenes} imágenes
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void usar(p)}
                  disabled={ocupado !== null}
                  className="mt-1 inline-flex items-center justify-center gap-2 bg-[#0D0D0F] text-white text-xs font-semibold px-4 py-2 rounded-lg hover:bg-black transition-colors disabled:opacity-50"
                >
                  {ocupado === p.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Usar esta plantilla
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {convertida && (
        <div className="mt-6 pt-5 border-t border-gray-100">
          <p className="text-xs font-semibold text-gray-700 mb-3">Guardar esta invitación como plantilla</p>
          <div className="grid sm:grid-cols-2 gap-3">
            <input
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              maxLength={80}
              placeholder="Nombre (ej. XV años dorado y negro)"
              className={input}
            />
            <input
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              maxLength={300}
              placeholder="Para qué eventos sirve (opcional)"
              className={input}
            />
          </div>
          <button
            type="button"
            onClick={() => void guardarPlantilla()}
            disabled={ocupado !== null || nombre.trim().length < 2}
            className="mt-3 inline-flex items-center gap-2 bg-[#D4AF37] hover:bg-[#F2D06B] text-black text-xs font-bold px-5 py-2.5 rounded-xl transition-colors disabled:opacity-50"
          >
            {ocupado === "guardar" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Guardar como plantilla
          </button>
          <p className="text-[11px] text-gray-400 mt-2 leading-relaxed">
            Antes se guardan los cambios de esta invitación. Los textos atados a datos del pedido
            (nombres, fecha, lugar) tomarán los del pedido nuevo; los demás se copian tal cual y
            conviene revisarlos al usarla.
          </p>
        </div>
      )}
    </section>
  );
}
