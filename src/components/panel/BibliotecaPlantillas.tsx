"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  borrarPlantillaHtml, guardarComoPlantillaHtml, listarPlantillasHtml, publicarPlantillaHtml, usarPlantillaHtml,
  type ResumenPlantillaHtml,
} from "@/lib/acciones-plantillas-html";
import { ORDEN_TIPOS_EVENTO, TIPOS_EVENTO } from "@/lib/planes";
import type { PlantillaHtml } from "@/lib/plantilla-html";
import { Library, Save, Trash2, Loader2, AlertTriangle, CheckCircle2, Globe } from "lucide-react";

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
  const [tipos, setTipos] = useState<string[]>([]);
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

  // Aquí solo sirven las ya convertidas: los borradores se terminan en el módulo de Plantillas.
  const cargar = useCallback(async () => mostrar(await listarPlantillasHtml({ soloListas: true })), [mostrar]);

  // La primera carga: el resultado llega después de la petición, no durante el render.
  useEffect(() => {
    let vigente = true;
    void listarPlantillasHtml({ soloListas: true }).then((r) => {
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
      const r = await guardarComoPlantillaHtml(invitacionId, nombre, descripcion, tipos);
      if (!r.ok) {
        setAviso({ tipo: "error", texto: r.error });
        return;
      }
      setNombre("");
      setDescripcion("");
      setTipos([]);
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

  const publicar = async (p: ResumenPlantillaHtml) => {
    if (!p.demoPublica && !window.confirm(
      `«${p.nombre}» se verá en el catálogo público /modelos, con un enlace que se le puede mandar a cualquier cliente.\n\n` +
      "Antes de publicarla, confirma que NO contiene nombres, fechas, teléfonos, direcciones ni fotos de ningún cliente: " +
      "los textos que no están atados a datos del pedido se muestran tal cual se guardaron. ¿La publicas?"
    )) return;
    setAviso(null);
    setOcupado(p.id);
    try {
      const r = await publicarPlantillaHtml(p.id, !p.demoPublica);
      if (!r.ok) setAviso({ tipo: "error", texto: r.error });
      else {
        setAviso({ tipo: "ok", texto: p.demoPublica ? "Retirada del catálogo público." : "Publicada en el catálogo público." });
        await cargar();
      }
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
        Parte de un diseño que ya hiciste: elígelo, cambia lo que haga falta y es la invitación de este pedido.{" "}
        <Link href="/panel/plantillas" className="text-[#B08D2A] font-medium hover:underline">
          Agregar o editar plantillas
        </Link>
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
            Todavía no hay ninguna lista. Agrégala en el módulo de Plantillas, o convierte un código en plantilla editable y guárdalo aquí abajo.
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
                {p.tiposEvento.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {p.tiposEvento.map((t) => (
                      <span key={t} className="text-[10px] text-gray-600 bg-gray-100 rounded-full px-2 py-0.5">
                        {TIPOS_EVENTO[t as keyof typeof TIPOS_EVENTO] ?? t}
                      </span>
                    ))}
                  </div>
                )}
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
                <button
                  type="button"
                  onClick={() => void publicar(p)}
                  disabled={ocupado !== null}
                  className={`inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold rounded-lg px-3 py-1.5 border transition-colors disabled:opacity-50 ${
                    p.demoPublica
                      ? "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                      : "border-gray-200 text-gray-600 hover:border-gray-900"
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  {p.demoPublica ? "En el catálogo público · Retirar" : "Publicar en el catálogo"}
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
          <div className="mt-3">
            <p className="text-[11px] font-semibold text-gray-600 mb-1.5">¿Para qué eventos sirve este diseño?</p>
            <div className="flex flex-wrap gap-2">
              {ORDEN_TIPOS_EVENTO.map((t) => {
                const activo = tipos.includes(t);
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTipos((a) => (activo ? a.filter((x) => x !== t) : [...a, t]))}
                    aria-pressed={activo}
                    className={`text-[11px] font-semibold rounded-full px-3 py-1.5 border transition-colors ${
                      activo ? "bg-[#0D0D0F] border-[#0D0D0F] text-white" : "bg-white border-gray-200 text-gray-600 hover:border-gray-900"
                    }`}
                  >
                    {TIPOS_EVENTO[t]}
                  </button>
                );
              })}
            </div>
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
