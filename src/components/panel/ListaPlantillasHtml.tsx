"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, Globe, Image as ImageIcon, Layers, Loader2, Pencil, Search, Send, Trash2, Type, Plus } from "lucide-react";
import { borrarPlantillaHtml, duplicarPlantillaHtml, type ResumenPlantillaHtml } from "@/lib/acciones-plantillas-html";
import { filtrarPlantillas, textoDeTipos } from "@/lib/plantillas-biblioteca";
import { haceTiempo } from "@/lib/tiempo";
import PortadaDePlantilla from "./PortadaDePlantilla";
import { ORDEN_TIPOS_EVENTO, TIPOS_EVENTO } from "@/lib/planes";

/**
 * MIS PLANTILLAS HTML
 * ====================
 * La biblioteca del equipo: cada tarjeta es un diseño hecho con código,
 * convertido en plantilla editable. Se abre para editarlo, se duplica para
 * partir de él y se usa desde su página en cualquier invitación.
 */

const caja = "bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-900 focus:outline-none focus:border-[#D4AF37]";

export default function ListaPlantillasHtml({ plantillas }: { plantillas: ResumenPlantillaHtml[] }) {
  const router = useRouter();
  const [pendiente, empezar] = useTransition();
  const [texto, setTexto] = useState("");
  const [tipo, setTipo] = useState("todos");
  const [estado, setEstado] = useState<"todas" | "borrador" | "lista" | "publica">("todas");
  const [ocupada, setOcupada] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);

  const visibles = useMemo(() => filtrarPlantillas(plantillas, { texto, tipo, estado }), [plantillas, texto, tipo, estado]);

  const duplicar = (p: ResumenPlantillaHtml) => {
    setAviso(null);
    setOcupada(p.id);
    empezar(async () => {
      const r = await duplicarPlantillaHtml(p.id);
      setOcupada(null);
      if (!r.ok) return setAviso({ tipo: "error", texto: r.error });
      setAviso({ tipo: "ok", texto: `Copia creada: «${r.nombre}».` });
      router.refresh();
    });
  };

  const borrar = (p: ResumenPlantillaHtml) => {
    if (!window.confirm(
      `¿Eliminar la plantilla «${p.nombre}»?` +
      (p.usos > 0 ? `\n\nSe usó en ${p.usos} invitación(es): esas NO cambian (tienen su propia copia).` : "") +
      (p.demoPublica ? "\n\nTambién desaparece del catálogo público /modelos." : "") +
      "\n\nEsto no se puede deshacer."
    )) return;
    setAviso(null);
    setOcupada(p.id);
    empezar(async () => {
      const r = await borrarPlantillaHtml(p.id);
      setOcupada(null);
      if (!r.ok) return setAviso({ tipo: "error", texto: r.error });
      setAviso({ tipo: "ok", texto: `«${p.nombre}» eliminada.` });
      router.refresh();
    });
  };

  if (plantillas.length === 0) {
    return (
      <div className="bg-white border border-dashed border-gray-300 rounded-2xl p-10 text-center">
        <Layers className="w-8 h-8 text-[#D4AF37] mx-auto mb-3" />
        <h2 className="font-serif text-xl text-gray-900">Todavía no hay plantillas HTML</h2>
        <p className="text-sm text-gray-500 mt-2 max-w-md mx-auto leading-relaxed">
          Pega el código de un diseño que hiciste, el sistema detecta sus colores, textos, imágenes y
          secciones, y queda listo para usarlo en cualquier invitación.
        </p>
        <Link
          href="/panel/plantillas/nueva"
          className="mt-5 inline-flex items-center gap-2 bg-[#0D0D0F] text-white text-xs font-semibold px-5 py-3 rounded-xl hover:bg-black"
        >
          <Plus className="w-4 h-4 text-[#D4AF37]" /> Agregar la primera plantilla
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Buscar por nombre o descripción"
            aria-label="Buscar plantillas"
            className={`${caja} w-full pl-9`}
          />
        </div>
        <select value={tipo} onChange={(e) => setTipo(e.target.value)} aria-label="Tipo de evento" className={caja}>
          <option value="todos">Todos los eventos</option>
          {ORDEN_TIPOS_EVENTO.map((t) => (
            <option key={t} value={t}>{TIPOS_EVENTO[t]}</option>
          ))}
        </select>
        <select value={estado} onChange={(e) => setEstado(e.target.value as typeof estado)} aria-label="Estado" className={caja}>
          <option value="todas">Todas</option>
          <option value="lista">Listas para usar</option>
          <option value="borrador">Borradores</option>
          <option value="publica">En el catálogo público</option>
        </select>
      </div>

      {aviso && (
        <p className={`text-xs rounded-xl px-4 py-3 border ${aviso.tipo === "ok" ? "bg-emerald-50 border-emerald-200 text-emerald-700" : "bg-red-50 border-red-200 text-red-700"}`}>
          {aviso.texto}
        </p>
      )}

      {visibles.length === 0 ? (
        <p className="text-sm text-gray-400 text-center py-10">Ninguna plantilla coincide con ese filtro.</p>
      ) : (
        <ul className="grid sm:grid-cols-2 gap-5">
          {visibles.map((p) => (
            <li key={p.id} className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm flex flex-col">
              <div className="flex gap-4">
                {/* La portada: el diseño en pequeño, y lleva a la plantilla igual que «Abrir». */}
                <Link href={`/panel/plantillas/${p.id}`} className="shrink-0 self-start" aria-label={`Abrir ${p.nombre}`}>
                  <PortadaDePlantilla id={p.id} version={p.actualizadoEn} nombre={p.nombre} colores={p.colores} />
                </Link>
                <div className="min-w-0 flex-1 flex flex-col">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-serif text-lg text-gray-900 truncate">{p.nombre}</h2>
                  <p className="text-[11px] text-[#B08D2A] font-medium mt-0.5">{textoDeTipos(p.tiposEvento)}</p>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <span className={`text-[10px] font-bold uppercase tracking-wider rounded-full px-2.5 py-0.5 ${p.estado === "lista" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
                    {p.estado === "lista" ? "Lista" : "Borrador"}
                  </span>
                  {p.demoPublica && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider rounded-full px-2.5 py-0.5 bg-sky-100 text-sky-700">
                      <Globe className="w-3 h-3" /> Pública
                    </span>
                  )}
                </div>
              </div>

              {p.descripcion && <p className="text-xs text-gray-500 leading-relaxed mt-2 line-clamp-2">{p.descripcion}</p>}

              {p.colores.length > 0 && (
                <div className="flex gap-1.5 mt-3" aria-label="Colores del diseño">
                  {p.colores.map((c, i) => (
                    <span key={i} className="w-5 h-5 rounded-full border border-gray-200" style={{ backgroundColor: c }} />
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-[11px] text-gray-400">
                <span className="inline-flex items-center gap-1"><Type className="w-3.5 h-3.5" /> {p.textos} {p.textos === 1 ? "texto" : "textos"}</span>
                <span className="inline-flex items-center gap-1"><ImageIcon className="w-3.5 h-3.5" /> {p.imagenes} {p.imagenes === 1 ? "imagen" : "imágenes"}</span>
                {p.secciones > 0 && <span className="inline-flex items-center gap-1"><Layers className="w-3.5 h-3.5" /> {p.secciones} secciones</span>}
              </div>

              <p className="text-[11px] text-gray-400 mt-2">
                {p.usos > 0 ? `Usada en ${p.usos} invitación${p.usos === 1 ? "" : "es"} · ` : "Sin usar · "}
                editada {haceTiempo(p.actualizadoEn)}
              </p>
                </div>
              </div>

              <div className="flex items-center gap-2 mt-4 pt-4 border-t border-gray-50">
                <Link
                  href={`/panel/plantillas/${p.id}`}
                  className="flex-1 inline-flex items-center justify-center gap-2 bg-[#0D0D0F] text-white text-xs font-semibold py-2.5 rounded-xl hover:bg-black transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5 text-[#D4AF37]" /> {p.estado === "lista" ? "Abrir" : "Terminar"}
                </Link>
                {p.estado === "lista" && (
                  <Link
                    href={`/panel/plantillas/${p.id}#enviar`}
                    title="Enviar el enlace"
                    aria-label={`Enviar el enlace de ${p.nombre}`}
                    className="p-2.5 rounded-xl border border-gray-200 text-gray-500 hover:text-gray-900 hover:border-gray-300"
                  >
                    <Send className="w-4 h-4" />
                  </Link>
                )}
                <button
                  onClick={() => duplicar(p)}
                  disabled={pendiente}
                  title="Duplicar"
                  aria-label={`Duplicar ${p.nombre}`}
                  className="p-2.5 rounded-xl border border-gray-200 text-gray-500 hover:text-gray-900 hover:border-gray-300 disabled:opacity-50"
                >
                  {ocupada === p.id && pendiente ? <Loader2 className="w-4 h-4 animate-spin" /> : <Copy className="w-4 h-4" />}
                </button>
                <button
                  onClick={() => borrar(p)}
                  disabled={pendiente}
                  title="Eliminar"
                  aria-label={`Eliminar ${p.nombre}`}
                  className="p-2.5 rounded-xl border border-gray-200 text-gray-400 hover:text-red-600 hover:border-red-200 disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
