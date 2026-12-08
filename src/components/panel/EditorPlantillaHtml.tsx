"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle, CheckCircle2, Copy, FileUp, Globe2, Loader2, Save, Trash2, Wand2,
} from "lucide-react";
import PersonalizarPlantilla from "./PersonalizarPlantilla";
import VistaPreviaEnVivo from "./VistaPreviaEnVivo";
import UsarEnInvitacion from "./UsarEnInvitacion";
import EnviarPlantilla, { type AgenciaParaEnviar } from "./EnviarPlantilla";
import type { EnlaceFila } from "@/lib/enlaces-plantilla";
import PanelFotosPlantilla from "./PanelFotosPlantilla";
import { medirCajasDeFotos } from "./medirCajasDeFotos";
import { alojarMediosDeLaPlantilla } from "./alojarMediosCodigo";
import PanelMusicaPlantilla from "./PanelMusicaPlantilla";
import { conFotoCambiada, conMusicaCambiada } from "@/lib/fotos-codigo";
import {
  borrarPlantillaHtml, duplicarPlantillaHtml, guardarPlantillaHtml, publicarPlantillaHtml,
  type FilaPlantillaHtml,
} from "@/lib/acciones-plantillas-html";
import { MARCADORES_DISPONIBLES, PLANTILLA_CODIGO, aplicarMarcadores, errorDePesoCodigo, revisarCodigo } from "@/lib/codigo";
import { fechaLarga } from "@/lib/fechas";
import { datosDeModelo, fotosDeModelo } from "@/config/modelos";
import { contratoDePedido } from "@/lib/capacidades";
import { seccionesDelPedido } from "@/lib/secciones";
import { ORDEN_PLANES, ORDEN_TIPOS_EVENTO, PLANES, TIPOS_EVENTO } from "@/lib/planes";
import { aplicarCampos, esPlantillaHtml } from "@/lib/plantilla-html";
import { haceTiempo } from "@/lib/tiempo";
import type { DatosInvitacion, Plan, TipoEvento } from "@/lib/tipos";

const campo = "w-full bg-white border border-gray-200 focus:border-[#D4AF37] rounded-lg px-3 py-2.5 text-sm text-gray-900 focus:outline-none";
const boton = "inline-flex items-center gap-2 text-xs font-semibold px-4 py-2.5 rounded-xl border transition-colors disabled:opacity-50";

/** Las fotos y datos de muestra se piden con una plantilla del sistema cualquiera: aquí solo importa el evento y el plan. */
const BASE = "editorial";

function Tarjeta({ titulo, subtitulo, children, id }: { titulo: string; subtitulo?: string; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm">
      <h2 className="font-serif text-lg text-gray-900">{titulo}</h2>
      {subtitulo && <p className="text-xs text-gray-500 mt-1 mb-4">{subtitulo}</p>}
      {!subtitulo && <div className="mb-4" />}
      {children}
    </section>
  );
}

/**
 * EL EDITOR DE UNA PLANTILLA HTML
 * ================================
 * Una plantilla se hace aquí de principio a fin, sin pedido:
 *   1. ficha (nombre, descripción, para qué eventos sirve);
 *   2. el código: se pega o se sube el .html;
 *   3. se convierte en plantilla editable (colores, textos, imágenes, enlaces…);
 *   4. se ve con datos de muestra de un evento y un plan;
 *   5. se guarda y queda lista para usarla en cualquier invitación.
 *
 * Mientras no se guarda no cambia nada en el sistema: el borrador vive en
 * este navegador, y se avisa antes de salir con cambios sin guardar.
 */
export default function EditorPlantillaHtml({
  plantillaInicial,
  archivosIniciales,
  envio,
}: {
  plantillaInicial: FilaPlantillaHtml;
  archivosIniciales: Record<string, string>;
  /** Lo necesario para el bloque «Enviar»: agencias, enlaces ya creados y la dirección base. */
  envio?: { agencias: AgenciaParaEnviar[]; enlaces: EnlaceFila[]; urlBase: string };
}) {
  const router = useRouter();
  const id = plantillaInicial.id;

  /* ---- Lo que se edita ---- */
  const [nombre, setNombre] = useState(plantillaInicial.nombre);
  const [descripcion, setDescripcion] = useState(plantillaInicial.descripcion ?? "");
  const [tipos, setTipos] = useState<string[]>(plantillaInicial.tiposEvento);
  const [codigo, setCodigo] = useState(plantillaInicial.codigoHtml);
  const [archivos, setArchivos] = useState<Record<string, string>>(archivosIniciales);
  const [demoPublica, setDemoPublica] = useState(plantillaInicial.demoPublica);
  const [actualizadoEn, setActualizadoEn] = useState(plantillaInicial.actualizadoEn);

  /* ---- Datos de muestra para la vista previa ---- */
  const eventosPosibles = useMemo(
    () => (tipos.length ? ORDEN_TIPOS_EVENTO.filter((t) => tipos.includes(t)) : ORDEN_TIPOS_EVENTO),
    [tipos]
  );
  const [evento, setEvento] = useState<TipoEvento>(() => (eventosPosibles[0] ?? "boda") as TipoEvento);
  const [plan, setPlan] = useState<Plan>("popular");
  const eventoEfectivo = eventosPosibles.includes(evento) ? evento : eventosPosibles[0] ?? "boda";

  const [datos, setDatos] = useState<DatosInvitacion>(() => ({
    ...datosDeModelo(eventoEfectivo, BASE, plan),
    plantillaHtml: plantillaInicial.plantillaHtml ?? undefined,
  }));
  const fotos = useMemo(() => fotosDeModelo(eventoEfectivo, BASE), [eventoEfectivo]);
  const idsDelPlan = useMemo(
    () => seccionesDelPedido(contratoDePedido({ plan, capacidades_contratadas: null }), []).map((s) => s.id),
    [plan]
  );

  const cambiarMuestra = (nuevoEvento: TipoEvento, nuevoPlan: Plan) => {
    setEvento(nuevoEvento);
    setPlan(nuevoPlan);
    // Se regeneran los datos de muestra pero se conserva lo que se editó de la plantilla.
    setDatos((d) => ({ ...datosDeModelo(nuevoEvento, BASE, nuevoPlan), plantillaHtml: d.plantillaHtml }));
  };

  /* ---- Estado de la sesión de edición ---- */
  const [sucio, setSucio] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: "ok" | "error" | "aviso"; texto: string } | null>(null);
  const [guardando, guardarTransicion] = useTransition();
  const [ocupado, setOcupado] = useState<null | "publicar" | "duplicar" | "borrar">(null);
  const entrada = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!sucio) return;
    const avisar = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [sucio]);

  const cambiarCodigo = (html: string) => {
    setCodigo(html);
    setSucio(true);
  };
  const cambiarDatos = (f: (d: DatosInvitacion) => DatosInvitacion) => {
    setDatos(f);
    setSucio(true);
  };

  const convertida = esPlantillaHtml(datos.plantillaHtml);
  const avisos = codigo.trim() ? revisarCodigo(codigo) : [];
  const errorPeso = codigo.trim() ? errorDePesoCodigo(codigo, { contandoMedios: true }) : null;

  /* ---- Subir el .html ---- */
  const leerArchivo = async (archivo: File | undefined) => {
    if (!archivo) return;
    if (!/\.html?$/i.test(archivo.name) && archivo.type !== "text/html") {
      setMensaje({ tipo: "error", texto: "Sube un archivo .html." });
      return;
    }
    if (
      codigo.trim() &&
      !window.confirm("Ya hay código en esta plantilla. Si subes este archivo se reemplaza y hay que volver a convertirlo en plantilla editable. ¿Lo reemplazas?")
    ) return;
    const texto = await archivo.text();
    setCodigo(texto);
    setDatos((d) => ({ ...d, plantillaHtml: undefined }));
    setSucio(true);
    setMensaje({ tipo: "ok", texto: `«${archivo.name}» cargado. Conviértelo en plantilla editable más abajo.` });
  };

  /* ---- Alojar imágenes y videos del código en la carpeta de la plantilla ---- */
  const alojar = async (html: string): Promise<{ ok: true; html: string } | { ok: false; error: string }> => {
    try {
      const r = await alojarMediosDeLaPlantilla(id, html, (texto) => setMensaje({ tipo: "ok", texto }));
      setMensaje(null);
      if (!r.ok) return r;
      setArchivos((previos) => ({ ...previos, ...r.archivos }));
      return { ok: true, html: r.html };
    } catch (e) {
      setMensaje(null);
      return { ok: false, error: `No se pudo subir el archivo: ${(e instanceof Error ? e.message : String(e)).slice(0, 160)}.` };
    }
  };

  /* ---- La forma del marco de cada foto, medida en el propio diseño ---- */
  const medirMarcos = () => {
    const html = aplicarMarcadores(
      aplicarCampos(codigo, datos.plantillaHtml, datos, { seccionDisponible: (sid) => (idsDelPlan as string[]).includes(sid) }),
      {
        fotos,
        archivos,
        titulo: datos.titulo,
        fecha: datos.fechaEvento ? fechaLarga(datos.fechaEvento) : "",
      }
    );
    return medirCajasDeFotos(html);
  };

  /* ---- Cambiar una foto del bloque __xvFotos ---- */
  const cambiarFoto = async (clave: string, dataUri: string): Promise<string | null> => {
    const conFoto = conFotoCambiada(codigo, clave, dataUri);
    if (!conFoto) return "No se encontró esa foto en el código. Revisa que el bloque __xvFotos siga completo.";
    // El mismo camino que al pegar código: sube directo al almacenamiento y deja un marcador.
    const alojado = await alojar(conFoto);
    if (!alojado.ok) return alojado.error;
    setCodigo(alojado.html);
    setSucio(true);
    // Ámbar y sin desaparecer: subir la foto NO guarda la plantilla, y un verde se confunde con «guardado».
    setMensaje({
      tipo: "aviso",
      texto: `Foto ${clave} cambiada, pero TODAVÍA NO está guardada. Cuando termines, pulsa «Guardar plantilla» (botón negro, arriba): debe salir «Plantilla guardada.»`,
    });
    return null;
  };

  /* ---- Cambiar la canción del bloque __xvMusica ---- */
  const cambiarMusica = async (dataUri: string): Promise<string | null> => {
    const conCancion = conMusicaCambiada(codigo, dataUri);
    if (!conCancion) return "No se encontró la canción en el código. Revisa que el bloque __xvMusica siga completo.";
    const alojado = await alojar(conCancion);
    if (!alojado.ok) return alojado.error;
    setCodigo(alojado.html);
    setSucio(true);
    setMensaje({
      tipo: "aviso",
      texto: "Canción cambiada, pero TODAVÍA NO está guardada. Cuando termines, pulsa «Guardar plantilla» (botón negro, arriba): debe salir «Plantilla guardada.»",
    });
    return null;
  };

  /* ---- Guardar ---- */
  const guardarSeguro = async (): Promise<{ ok: boolean; error?: string; retirada?: boolean }> => {
    let html = codigo;
    if (html.trim()) {
      const alojado = await alojar(html);
      if (!alojado.ok) return { ok: false, error: alojado.error };
      if (alojado.html !== html) {
        html = alojado.html;
        setCodigo(html);
      }
    }
    const peso = errorDePesoCodigo(html, { contandoMedios: true });
    if (peso) return { ok: false, error: peso };

    try {
      const r = await guardarPlantillaHtml(id, {
        nombre, descripcion, tiposEvento: tipos, codigoHtml: html,
        plantillaHtml: datos.plantillaHtml ?? null,
      });
      if (!r.ok) return { ok: false, error: r.error };
      if (r.retiradaDelCatalogo) setDemoPublica(false);
      setActualizadoEn(new Date().toISOString());
      setSucio(false);
      return { ok: true, retirada: r.retiradaDelCatalogo };
    } catch (e) {
      return {
        ok: false,
        error:
          "La petición no llegó al servidor o se cortó por el camino" +
          ` («${(e instanceof Error ? e.message : String(e)).slice(0, 160)}»). Tu código sigue aquí: reintenta.`,
      };
    }
  };

  const guardar = () =>
    guardarTransicion(async () => {
      const r = await guardarSeguro();
      setMensaje(
        r.ok
          ? {
              tipo: "ok",
              texto:
                "Plantilla guardada." +
                (r.retirada ? " Como cambió su contenido, se retiró del catálogo público: vuelve a aprobarla." : ""),
            }
          : { tipo: "error", texto: r.error ?? "No se pudo guardar." }
      );
      setTimeout(() => setMensaje(null), r.ok ? 6000 : 14000);
    });

  /* ---- Publicar, duplicar, borrar ---- */
  const publicar = async () => {
    if (!demoPublica && !window.confirm(
      `«${nombre}» se verá en el catálogo público /modelos, con un enlace que se le puede mandar a cualquier cliente.\n\n` +
      "Antes de publicarla, confirma que NO contiene nombres, fechas, teléfonos, direcciones ni fotos de ningún cliente: " +
      "los textos que no están atados a datos del pedido se muestran tal cual se guardaron. ¿La publicas?"
    )) return;
    setOcupado("publicar");
    setMensaje(null);
    const r = await publicarPlantillaHtml(id, !demoPublica);
    setOcupado(null);
    if (!r.ok) return setMensaje({ tipo: "error", texto: r.error });
    setDemoPublica(!demoPublica);
    setMensaje({ tipo: "ok", texto: demoPublica ? "Retirada del catálogo público." : "Publicada en el catálogo público." });
  };

  const duplicar = async () => {
    if (sucio && !window.confirm("Hay cambios sin guardar: la copia saldrá de la última versión guardada. ¿Continúas?")) return;
    setOcupado("duplicar");
    setMensaje(null);
    const r = await duplicarPlantillaHtml(id);
    if (!r.ok) {
      setOcupado(null);
      return setMensaje({ tipo: "error", texto: r.error });
    }
    setSucio(false);
    router.push(`/panel/plantillas/${r.id}`);
  };

  const borrar = async () => {
    if (!window.confirm(
      `¿Eliminar «${nombre}»? Las invitaciones que ya la usaron no cambian, pero la plantilla y sus archivos se pierden.` +
      (demoPublica ? "\n\nTambién desaparece del catálogo público /modelos." : "")
    )) return;
    setOcupado("borrar");
    setMensaje(null);
    const r = await borrarPlantillaHtml(id);
    if (!r.ok) {
      setOcupado(null);
      return setMensaje({ tipo: "error", texto: r.error });
    }
    setSucio(false);
    router.push("/panel/plantillas");
  };

  const alternarTipo = (t: string) => {
    setTipos((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
    setSucio(true);
  };

  const lista = convertida && !!codigo.trim();
  const motivoNoUsar = sucio
    ? "Guarda los cambios para poder usarla en una invitación."
    : !lista
      ? "Convierte el código en plantilla editable y guarda para poder usarla."
      : "";

  return (
    <div className="space-y-6">
      {/* Barra de acciones */}
      <div className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm flex flex-wrap items-center gap-3 sticky top-2 z-20">
        <button
          onClick={guardar}
          disabled={guardando || ocupado !== null}
          className={`${boton} bg-[#0D0D0F] text-white border-[#0D0D0F] hover:bg-black px-5`}
        >
          {guardando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4 text-[#D4AF37]" />}
          Guardar plantilla
        </button>
        <span
          className={`text-[11px] font-semibold px-2.5 py-1 rounded-full ${
            sucio ? "bg-amber-50 text-amber-700" : lista ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-600"
          }`}
        >
          {sucio ? "Cambios sin guardar" : lista ? "Lista para usar" : "Borrador"}
        </span>
        {demoPublica && (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#D4AF37]/15 text-[#8a6d12]">
            <Globe2 className="w-3 h-3" /> Pública
          </span>
        )}
        <span className="text-[11px] text-gray-400 ml-auto">Editada {haceTiempo(actualizadoEn)}</span>
        {mensaje && (
          <p
            role="status"
            className={`basis-full text-xs flex items-start gap-1.5 ${
              mensaje.tipo === "ok" ? "text-emerald-700" : mensaje.tipo === "aviso" ? "text-amber-700 font-semibold" : "text-red-600"
            }`}
          >
            {mensaje.tipo === "ok" ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-px" /> : <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />}
            {mensaje.texto}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_auto] gap-6 items-start">
        <div className="space-y-6 min-w-0">
          {/* 1. Ficha */}
          <Tarjeta titulo="1 · Ficha de la plantilla" subtitulo="Cómo se llama y para qué eventos sirve. Con esto la encuentra el equipo al armar una invitación.">
            <div className="space-y-4">
              <div>
                <label htmlFor="pl-nombre" className="block text-xs font-semibold text-gray-700 mb-1.5">Nombre</label>
                <input id="pl-nombre" value={nombre} maxLength={80} onChange={(e) => { setNombre(e.target.value); setSucio(true); }} className={campo} />
              </div>
              <div>
                <label htmlFor="pl-desc" className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Descripción <span className="font-normal text-gray-400">(opcional)</span>
                </label>
                <textarea id="pl-desc" value={descripcion} maxLength={300} rows={2} onChange={(e) => { setDescripcion(e.target.value); setSucio(true); }} className={`${campo} resize-y`} />
              </div>
              <div>
                <p className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Eventos para los que sirve <span className="font-normal text-gray-400">(sin marcar = sirve para todos)</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {ORDEN_TIPOS_EVENTO.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => alternarTipo(t)}
                      aria-pressed={tipos.includes(t)}
                      className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                        tipos.includes(t) ? "bg-[#0D0D0F] text-white border-[#0D0D0F]" : "bg-white text-gray-600 border-gray-200 hover:border-gray-400"
                      }`}
                    >
                      {TIPOS_EVENTO[t]}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </Tarjeta>

          {/* 2. Código */}
          <Tarjeta titulo="2 · El código" subtitulo="Pega el HTML completo o sube el archivo .html. Imágenes, videos, música y tipografías metidos dentro se suben aparte al guardar.">
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <input ref={entrada} type="file" accept=".html,.htm,text/html" className="hidden" onChange={(e) => { void leerArchivo(e.target.files?.[0]); e.target.value = ""; }} />
              <button type="button" onClick={() => entrada.current?.click()} className={`${boton} bg-white text-gray-700 border-gray-200 hover:border-gray-400`}>
                <FileUp className="w-4 h-4 text-[#B08D2A]" /> Subir archivo .html
              </button>
              <span className="text-[11px] text-gray-400">{codigo.trim() ? `${(codigo.length / 1024).toFixed(0)} KB de código` : "Aún sin código"}</span>
            </div>
            <textarea
              aria-label="Código HTML de la plantilla"
              value={codigo}
              onChange={(e) => cambiarCodigo(e.target.value)}
              rows={14}
              spellCheck={false}
              placeholder={"<!doctype html>\n<html>\n  …\n</html>"}
              className={`${campo} font-mono text-xs leading-relaxed resize-y`}
            />
            {errorPeso && (
              <p className="text-xs text-red-600 mt-2 flex items-start gap-1.5"><AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />{errorPeso}</p>
            )}
            {avisos.length > 0 && (
              <ul className="mt-3 space-y-1.5">
                {avisos.map((a, i) => (
                  <li key={i} className={`text-xs flex items-start gap-1.5 ${a.tipo === "error" ? "text-red-600" : "text-amber-700"}`}>
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />{a.texto}
                  </li>
                ))}
              </ul>
            )}
            <details className="mt-4 rounded-xl bg-gray-50 p-4">
              <summary className="text-xs font-semibold text-gray-700 cursor-pointer">Marcadores: el sistema pone el dato real de cada invitación</summary>
              <ul className="space-y-1 mt-3">
                {MARCADORES_DISPONIBLES.map((m) => (
                  <li key={m.marcador} className="text-[11px] text-gray-500">
                    <code className="text-[#B08D2A] font-mono">{m.marcador}</code> — {m.descripcion}
                  </li>
                ))}
              </ul>
              <p className="text-[11px] text-gray-500 mt-3 leading-relaxed">
                Para que las confirmaciones lleguen al panel, marca el formulario con{" "}
                <code className="text-[#B08D2A] font-mono">data-invifty-rsvp</code> y nombra sus campos{" "}
                <code className="font-mono">nombre</code>, <code className="font-mono">asiste</code>,{" "}
                <code className="font-mono">cantidad</code> y <code className="font-mono">nota</code>.
              </p>
            </details>
          </Tarjeta>

          {/* Fotos del diseño (solo si el HTML las reparte con __xvFotos) */}
          <PanelFotosPlantilla codigo={codigo} archivos={archivos} medirCajas={medirMarcos} alCambiar={cambiarFoto} />

          {/* Música del diseño (solo si el HTML la carga con __xvMusica) */}
          <PanelMusicaPlantilla codigo={codigo} archivos={archivos} alCambiar={cambiarMusica} />

          {/* 3. Datos de muestra */}
          <Tarjeta titulo="3 · Probarla con datos de muestra" subtitulo="La vista previa usa una invitación de ejemplo. Cambia el evento y el plan para ver cómo se comporta con cada uno.">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="pl-evento" className="block text-xs font-semibold text-gray-700 mb-1.5">Evento</label>
                <select id="pl-evento" value={eventoEfectivo} onChange={(e) => cambiarMuestra(e.target.value as TipoEvento, plan)} className={campo}>
                  {eventosPosibles.map((t) => <option key={t} value={t}>{TIPOS_EVENTO[t]}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="pl-plan" className="block text-xs font-semibold text-gray-700 mb-1.5">Plan</label>
                <select id="pl-plan" value={plan} onChange={(e) => cambiarMuestra(eventoEfectivo, e.target.value as Plan)} className={campo}>
                  {ORDEN_PLANES.map((p) => <option key={p} value={p}>{PLANES[p].nombre}</option>)}
                </select>
              </div>
            </div>
          </Tarjeta>

          {/* 4. Convertir en plantilla editable */}
          {codigo.trim() ? (
            <div>
              <h2 className="font-serif text-lg text-gray-900 mb-3 flex items-center gap-2">
                <Wand2 className="w-4 h-4 text-[#D4AF37]" /> 4 · Lo que se puede cambiar
              </h2>
              <PersonalizarPlantilla
                datos={datos}
                setDatos={cambiarDatos}
                codigoHtml={codigo}
                setCodigoHtml={cambiarCodigo}
                fotos={fotos}
                archivos={archivos}
                alojarMedios={alojar}
                seccionesDelPlan={idsDelPlan}
              />
            </div>
          ) : (
            <Tarjeta titulo="4 · Lo que se puede cambiar">
              <p className="text-xs text-gray-500">Pega o sube el código y aquí se detectan colores, tipografías, textos, imágenes, enlaces y secciones.</p>
            </Tarjeta>
          )}

          {/* 5. Usar */}
          <Tarjeta titulo="5 · Usarla en una invitación" subtitulo="Abre el editor de la invitación con esta plantilla ya puesta. Nada se guarda hasta que lo revises y pulses guardar allá.">
            <UsarEnInvitacion plantillaId={id} motivo={motivoNoUsar} />
          </Tarjeta>

          {/* Enviar el diseño a alguien */}
          {envio && (
            <Tarjeta
              id="enviar"
              titulo="6 · Enviar este diseño"
              subtitulo="Copia el enlace o mándalo por WhatsApp para que alguien vea el diseño. Uno por persona o agencia, para saber quién lo abrió."
            >
              <EnviarPlantilla
                plantillaId={id}
                nombre={nombre}
                lista={lista}
                sucio={sucio}
                publica={demoPublica}
                tiposEvento={tipos}
                agencias={envio.agencias}
                enlacesIniciales={envio.enlaces}
                urlBase={envio.urlBase}
              />
            </Tarjeta>
          )}

          {/* Catálogo y gestión */}
          <Tarjeta titulo="Catálogo público y gestión">
            <div className="space-y-4">
              <div className="rounded-xl bg-gray-50 p-4">
                <p className="text-xs font-semibold text-gray-700 mb-1">Catálogo público (/modelos)</p>
                <p className="text-[11px] text-gray-500 leading-relaxed mb-3">
                  Publícala para poder mandarle al cliente un enlace donde la ve con datos de ejemplo. Si cambias lo que se ve, se retira sola y hay que aprobarla de nuevo.
                </p>
                <button
                  onClick={publicar}
                  disabled={ocupado !== null || sucio || (!demoPublica && !lista) || (!demoPublica && tipos.length === 0)}
                  className={`${boton} ${demoPublica ? "bg-[#D4AF37]/15 text-[#8a6d12] border-[#D4AF37]/40" : "bg-white text-gray-700 border-gray-200 hover:border-gray-400"}`}
                >
                  {ocupado === "publicar" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Globe2 className="w-4 h-4" />}
                  {demoPublica ? "En el catálogo público · Retirar" : "Publicar en el catálogo"}
                </button>
                {!demoPublica && (sucio || !lista || tipos.length === 0) && (
                  <p className="text-[11px] text-gray-400 mt-2">
                    {sucio ? "Guarda los cambios primero." : !lista ? "Conviértela en plantilla editable y guárdala." : "Marca para qué eventos sirve."}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <button onClick={duplicar} disabled={ocupado !== null} className={`${boton} bg-white text-gray-700 border-gray-200 hover:border-gray-400`}>
                  {ocupado === "duplicar" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Copy className="w-4 h-4" />} Duplicar
                </button>
                <button onClick={borrar} disabled={ocupado !== null} className={`${boton} bg-white text-red-600 border-red-200 hover:bg-red-50`}>
                  {ocupado === "borrar" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />} Eliminar
                </button>
              </div>
            </div>
          </Tarjeta>
        </div>

        {/* Vista previa */}
        {codigo.trim() ? (
          <VistaPreviaEnVivo
            plantilla={PLANTILLA_CODIGO}
            datos={datos}
            fotos={fotos}
            codigoHtml={codigo}
            archivosCodigo={archivos}
            seccionesDisponibles={idsDelPlan}
          />
        ) : (
          <div className="hidden xl:flex w-[320px] h-[420px] items-center justify-center text-center text-xs text-gray-400 border border-dashed border-gray-200 rounded-2xl p-6">
            La vista previa aparece aquí cuando pegues el código.
          </div>
        )}
      </div>
    </div>
  );
}
