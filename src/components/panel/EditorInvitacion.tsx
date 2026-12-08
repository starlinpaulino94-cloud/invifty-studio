"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { EFECTOS_POR_DEFECTO } from "@/lib/tipos";
import type { Cortesia, DatosInvitacion, EstadoInvitacion, FotoInvitacion } from "@/lib/tipos";
import GestorFotos from "./GestorFotos";
import VistaPreviaEnVivo from "./VistaPreviaEnVivo";
import ConceptosIA from "./ConceptosIA";
import ArteIA from "./ArteIA";
import PersonalizarPlantilla from "./PersonalizarPlantilla";
import MusicaDeLaInvitacion from "./MusicaDeLaInvitacion";
import { BotonesPlegarTodo, Flecha, usePlegable } from "./Plegable";
import PanelMusicaPlantilla from "./PanelMusicaPlantilla";
import NumerosDeConfirmacion from "./NumerosDeConfirmacion";
import ImagenParaCompartir from "./ImagenParaCompartir";
import { conMusicaCambiada, musicaDelCodigo } from "@/lib/fotos-codigo";
import { tieneMusicaPropia } from "@/lib/codigo";
import { esMarcadorDeMedio } from "@/lib/codigo-medios";
import BibliotecaPlantillas, { type PlantillaAplicada } from "./BibliotecaPlantillas";
import PanelSeccionesPlan from "./PanelSeccionesPlan";
import { contratoDePedido } from "@/lib/capacidades";
import { CATALOGO } from "@/lib/planes";
import { conSeccion, seccionDisponible, seccionPorId, seccionesDelPedido, type SeccionId } from "@/lib/secciones";
import { esPlantillaHtml } from "@/lib/plantilla-html";
import PreguntasRsvp from "./PreguntasRsvp";
import { PALETAS, TIPOGRAFIAS, DENSIDADES, DENSIDAD_POR_DEFECTO } from "@/config/diseno";
import { COLORES_VESTIMENTA, sanearColoresVestimenta } from "@/config/vestimenta";
import { PLANTILLAS } from "@/config/plantillas";
import { escribirEnRuta } from "@/lib/rutas";
import { alojarMediosDelCodigo } from "./alojarMediosCodigo";
import { usarPlantillaHtml } from "@/lib/acciones-plantillas-html";
import { slugConSufijo, tieneSufijo } from "@/lib/slug";
import { normalizarDominio } from "@/lib/dominios";
import {
  PLANTILLA_CODIGO, esInvitacionDeCodigo, revisarCodigo, errorDePesoCodigo, MARCADORES_DISPONIBLES,
} from "@/lib/codigo";
import {
  guardarInvitacion, publicarInvitacion, despublicarInvitacion,
} from "@/lib/acciones-invitacion";
import {
  Save, Eye, Globe, Loader2, Plus, Trash2, CheckCircle2, EyeOff, Mail, Sparkles, Music,
  ClipboardList, ClipboardCheck, Code2, AlertTriangle, Clapperboard, Link2, ShieldCheck, ShieldAlert, Dices,
} from "lucide-react";

const input =
  "w-full bg-white border border-gray-200 focus:border-[#D4AF37] rounded-xl px-4 py-2.5 text-sm text-gray-900 focus:outline-none";
const label = "block text-xs font-semibold text-gray-600 mb-1.5";

export default function EditorInvitacion({
  plantillaAUsar,
  invitacionId,
  slugInicial,
  dominioInicial,
  plantillaInicial,
  datosIniciales,
  estado,
  urlPublica,
  fotos,
  video,
  codigoInicial,
  archivosCodigoIniciales,
  pedidoId,
  pedidoPlan,
  capacidadesContratadas,
  cortesiasIniciales,
}: {
  /** Plantilla de la biblioteca que el equipo eligió en el módulo de Plantillas: se aplica al abrir. */
  plantillaAUsar?: string;
  invitacionId: string;
  slugInicial: string;
  /** Dominio propio del cliente, si compró el extra. */
  dominioInicial: string | null;
  plantillaInicial: string;
  datosIniciales: DatosInvitacion;
  estado: EstadoInvitacion;
  urlPublica: string;
  /** Fotos que subió el cliente, sin ordenar ni filtrar. */
  fotos: FotoInvitacion[];
  /** Video del cliente, si subió uno. Va de portada. */
  video?: FotoInvitacion;
  /** HTML guardado si la invitación se hizo fuera del sistema. */
  codigoInicial: string | null;
  /** Archivos del código alojados aparte (id → dirección firmada), para la vista previa. */
  archivosCodigoIniciales?: Record<string, string>;
  /** El pedido: de su plan y sus cortesías depende qué secciones puede llevar. */
  pedidoId: string;
  pedidoPlan: string;
  capacidadesContratadas: unknown;
  cortesiasIniciales: Cortesia[];
}) {
  const [datos, setDatos] = useState<DatosInvitacion>({
    ...datosIniciales,
    padrinos: datosIniciales.padrinos ?? [],
    notas: datosIniciales.notas ?? [],
    notasEquipo: datosIniciales.notasEquipo ?? [],
    ordenFotos: datosIniciales.ordenFotos ?? [],
    fotosOcultas: datosIniciales.fotosOcultas ?? [],
    efectos: { ...EFECTOS_POR_DEFECTO, ...(datosIniciales.efectos ?? {}) },
    secciones: {
      padrinos: false,
      notas: false,
      ...datosIniciales.secciones,
    },
  });
  const [slug, setSlug] = useState(slugInicial);
  const [dominio, setDominio] = useState(dominioInicial ?? "");

  /**
   * Le pone sufijo al azar a una dirección que no lo tiene. Solo se ofrece a
   * mano: las invitaciones que ya estaban publicadas antes de esto conservan
   * su enlace, porque el cliente ya lo repartió entre sus invitados.
   */
  const ponerSufijo = () => setSlug((actual) => slugConSufijo(actual || datos.titulo));
  const [plantilla, setPlantilla] = useState(
    plantillaInicial === "clasica" ? "editorial" : plantillaInicial
  );
  const [codigoHtml, setCodigoHtml] = useState(codigoInicial ?? "");
  const [archivosCodigo, setArchivosCodigo] = useState<Record<string, string>>(
    archivosCodigoIniciales ?? {}
  );
  const [mensaje, setMensaje] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [guardando, startGuardar] = useTransition();
  const [publicando, startPublicar] = useTransition();

  const set = <K extends keyof DatosInvitacion>(campo: K, valor: DatosInvitacion[K]) =>
    setDatos((d) => ({ ...d, [campo]: valor }));

  // Lo que el pedido tiene derecho a llevar: su plan (la foto del contrato)
  // más las cortesías que se le hayan habilitado.
  const [cortesias, setCortesias] = useState<Cortesia[]>(cortesiasIniciales);
  const contrato = contratoDePedido({ plan: pedidoPlan, capacidades_contratadas: capacidadesContratadas });

  // Las secciones del plan que el pedido tiene (plan + cortesías): rige también
  // lo que enseña un HTML de código propio.
  const idsDisponibles = seccionesDelPedido(contrato, cortesias).map((s) => s.id);

  /**
   * Encender algo que el pedido no tiene se frena aquí con un mensaje que
   * dice qué hacer. Es comodidad: quien manda es el servidor, que rechaza
   * guardar una sección fuera del plan aunque este aviso no exista.
   */
  const puedeEncender = (id: SeccionId, valor: boolean): boolean => {
    if (!valor || seccionDisponible(contrato, id, cortesias)) return true;
    const nombre = seccionPorId(id)?.nombre ?? id;
    setMensaje({
      tipo: "error",
      texto: `«${nombre}» no está incluida en el plan ${CATALOGO[contrato.plan].nombre}. Habilítala como cortesía en «Secciones del plan».`,
    });
    setTimeout(() => setMensaje(null), 8000);
    return false;
  };

  const setSeccion = (clave: keyof DatosInvitacion["secciones"], valor: boolean) => {
    // Las claves de `secciones` son los mismos ids del catálogo de secciones.
    if (!puedeEncender(clave as SeccionId, valor)) return;
    setDatos((d) => ({ ...d, secciones: { ...d.secciones, [clave]: valor } }));
  };

  const ID_DE_EFECTO: Partial<Record<keyof typeof EFECTOS_POR_DEFECTO, SeccionId>> = {
    sobre: "sobre", musica: "musica", videoPortada: "video_portada",
  };

  const setEfecto = (clave: keyof typeof EFECTOS_POR_DEFECTO, valor: boolean) => {
    const id = ID_DE_EFECTO[clave]; // la textura es estilo, no una sección del plan
    if (id && !puedeEncender(id, valor)) return;
    setDatos((d) => ({
      ...d,
      efectos: { ...EFECTOS_POR_DEFECTO, ...(d.efectos ?? {}), [clave]: valor },
    }));
  };

  /** Al cambiar de plantilla se sugieren su paleta y tipografía. */
  const cambiarPlantilla = (id: string) => {
    setPlantilla(id);
    if (id === PLANTILLA_CODIGO) return; // el diseño viene del código pegado
    const meta = PLANTILLAS.find((p) => p.id === id);
    if (meta) {
      setDatos((d) => ({ ...d, paleta: meta.paletaSugerida, tipografia: meta.tipografiaSugerida }));
    }
  };

  /**
   * Guardar nunca debe tumbar el editor. Si la acción de servidor lanza
   * (cuerpo demasiado grande, corte de red, un 500), la promesa rechazada
   * dentro de una transición sube al límite de error de Next y el equipo
   * ve «This page couldn't load», con el trabajo sin guardar y sin saber
   * por qué. Aquí se atrapa y se dice en el propio editor.
   */
  const guardarSeguro = async (): Promise<{ ok: boolean; error?: string }> => {
    let html = codigoHtml;

    // Imágenes, videos, música y tipografías pegados dentro del HTML: se
    // sacan y se suben directo al almacenamiento ANTES de enviar nada, y el
    // HTML viaja ya liviano (lib/codigo-medios.ts).
    if (esInvitacionDeCodigo(plantilla)) {
      let alojado: Awaited<ReturnType<typeof alojarMediosDelCodigo>>;
      try {
        alojado = await alojarMediosDelCodigo(invitacionId, html, (texto) =>
          setMensaje({ tipo: "ok", texto })
        );
      } catch (e) {
        return {
          ok: false,
          error:
            "No se pudieron mover las imágenes y videos del código: " +
            `${(e instanceof Error ? e.message : String(e)).slice(0, 160)}. ` +
            "Tu código sigue aquí en el editor.",
        };
      }
      if (!alojado.ok) return { ok: false, error: alojado.error };
      if (alojado.html !== html) {
        html = alojado.html;
        setCodigoHtml(html);
        setArchivosCodigo((previos) => ({ ...previos, ...alojado.archivos }));
      }
    }

    const errorPeso = errorDePesoCodigo(html, { contandoMedios: true });
    if (errorPeso) return { ok: false, error: errorPeso };
    try {
      return await guardarInvitacion(invitacionId, datos, slug, plantilla, html, dominio);
    } catch (e) {
      // La acción ya no lanza, así que llegar aquí es un fallo de TRANSPORTE
      // (petición cortada, demasiado grande para la plataforma, 5xx). El
      // texto del error ayuda a distinguirlo.
      const detalle = (e instanceof Error ? e.message : String(e)).slice(0, 160);
      return {
        ok: false,
        error:
          "La petición no llegó al servidor o se cortó por el camino" +
          ` («${detalle}»). Tu código sigue aquí en el editor: cópialo por si acaso y reintenta.`,
      };
    }
  };

  /**
   * Aloja aparte lo que traiga un HTML con archivos embebidos y registra las
   * direcciones nuevas para la vista previa. Lo usa el panel «Personalizar»
   * al convertir el código y al subir una imagen para un campo.
   */
  const alojarParaCampo = async (
    html: string
  ): Promise<{ ok: true; html: string } | { ok: false; error: string }> => {
    try {
      const r = await alojarMediosDelCodigo(invitacionId, html, (texto) =>
        setMensaje({ tipo: "ok", texto })
      );
      setMensaje(null);
      if (!r.ok) return r;
      setArchivosCodigo((previos) => ({ ...previos, ...r.archivos }));
      return { ok: true, html: r.html };
    } catch (e) {
      setMensaje(null);
      return {
        ok: false,
        error: `No se pudo subir el archivo: ${(e instanceof Error ? e.message : String(e)).slice(0, 160)}.`,
      };
    }
  };

  /**
   * Sube la canción elegida desde la computadora para toda invitación: queda alojada
   * aparte y en `datos.musicaUrl` solo su marcador. Devuelve el error, o null si salió bien.
   */
  const subirMusica = async (dataUri: string): Promise<string | null> => {
    if (!puedeEncender("musica", true)) return "La música de fondo no está incluida en este plan.";
    const r = await alojarParaCampo(`<audio src="${dataUri}"></audio>`);
    if (!r.ok) return r.error;
    const marcador = /\{\{\s*MEDIO_[0-9A-F]{16}\s*\}\}/.exec(r.html)?.[0];
    if (!marcador) {
      return "El audio es demasiado corto o pequeño para subirse como canción. Prueba con la pista completa.";
    }
    set("musicaUrl", marcador.replace(/\s/g, ""));
    setEfecto("musica", true);
    return null;
  };

  /** Sube la imagen elegida para compartir el enlace (vista previa de WhatsApp): queda alojada y en los datos solo su marcador. */
  const subirImagenCompartir = async (dataUri: string): Promise<string | null> => {
    const r = await alojarParaCampo(`<img src="${dataUri}">`);
    if (!r.ok) return r.error;
    const marcador = /\{\{\s*MEDIO_[0-9A-F]{16}\s*\}\}/.exec(r.html)?.[0];
    if (!marcador) return "La imagen es demasiado pequeña (menos de 6 KB) para subirse. Usa una más grande.";
    set("imagenCompartir", marcador.replace(/\s/g, ""));
    return null;
  };

  /** Cambia la canción de un HTML que ya la carga con `__xvMusica("…")`. */
  const cambiarMusicaDelCodigo = async (dataUri: string): Promise<string | null> => {
    const r = await alojarParaCampo(`<audio src="${dataUri}"></audio>`);
    if (!r.ok) return r.error;
    const marcador = /\{\{\s*MEDIO_[0-9A-F]{16}\s*\}\}/.exec(r.html)?.[0]?.replace(/\s/g, "");
    if (!marcador) return "El audio es demasiado corto o pequeño para subirse como canción.";
    const nuevo = conMusicaCambiada(codigoHtml, marcador);
    if (!nuevo) return "No se pudo cambiar la canción en el código de la invitación.";
    setCodigoHtml(nuevo);
    return null;
  };

  const [enlaceCopiado, setEnlaceCopiado] = useState(false);
  /**
   * WhatsApp guarda la vista previa de cada enlace por su dirección completa y no la refresca sola. Con una
   * marca de versión nueva (`?v=…`) lo trata como un enlace distinto y vuelve a leer la imagen y el título.
   */
  const copiarEnlaceParaCompartir = async () => {
    const marca = Date.now().toString(36);
    try {
      await navigator.clipboard.writeText(`${urlPublica}${urlPublica.includes("?") ? "&" : "?"}v=${marca}`);
      setEnlaceCopiado(true);
      setTimeout(() => setEnlaceCopiado(false), 2500);
    } catch {
      setMensaje({ tipo: "error", texto: "No se pudo copiar el enlace. Cópialo a mano desde «Vista previa»." });
    }
  };

  /** Una plantilla guardada, aplicada al editor: se revisa y se guarda como siempre. */
  const aplicarPlantillaGuardada = (p: PlantillaAplicada) => {
    setCodigoHtml(p.codigoHtml);
    setDatos((d) => ({ ...d, plantillaHtml: p.plantillaHtml }));
    setArchivosCodigo((previos) => ({ ...previos, ...p.archivos }));
  };

  /**
   * Llegar desde «Usar en una invitación» (módulo de Plantillas): se aplica la
   * plantilla elegida al abrir. Igual que desde la biblioteca, NO se guarda
   * nada: el equipo la revisa y pulsa «Guardar cambios». Una sola vez, aunque
   * React monte el efecto dos veces en desarrollo.
   */
  const yaAplicada = useRef(false);
  useEffect(() => {
    if (!plantillaAUsar || yaAplicada.current) return;
    yaAplicada.current = true;
    if (
      codigoInicial?.trim() &&
      !window.confirm(
        "Esta invitación ya tiene código. Si sigues, la plantilla elegida lo reemplaza " +
        "(no se guarda hasta que pulses «Guardar cambios»). ¿Continuar?"
      )
    ) return;
    void usarPlantillaHtml(invitacionId, plantillaAUsar).then((r) => {
      if (!r.ok) {
        setMensaje({ tipo: "error", texto: r.error });
        return;
      }
      setPlantilla(PLANTILLA_CODIGO);
      setCodigoHtml(r.codigoHtml);
      setDatos((d) => ({ ...d, plantillaHtml: r.plantillaHtml }));
      setArchivosCodigo((previos) => ({ ...previos, ...r.archivos }));
      setMensaje({
        tipo: "ok",
        texto:
          `Plantilla «${r.nombre}» aplicada. ` +
          (r.textosPorRevisar > 0 ? `${r.textosPorRevisar} textos vienen de la plantilla original: revísalos en «Personalizar». ` : "") +
          "Pulsa «Guardar cambios» para conservarla.",
      });
    });
  }, [plantillaAUsar, invitacionId, codigoInicial]);

  const guardar = () =>
    startGuardar(async () => {
      const res = await guardarSeguro();
      setMensaje(
        res.ok
          ? { tipo: "ok", texto: "Cambios guardados. Abre la vista previa para verlos." }
          : { tipo: "error", texto: res.error ?? "Error al guardar" }
      );
      setTimeout(() => setMensaje(null), res.ok ? 4000 : 12000);
    });

  const publicar = () =>
    startPublicar(async () => {
      const res = await guardarSeguro();
      if (!res.ok) {
        setMensaje({ tipo: "error", texto: res.error ?? "Error al guardar" });
        return;
      }
      await publicarInvitacion(invitacionId);
    });

  const despublicar = () => startPublicar(() => despublicarInvitacion(invitacionId));

  /**
   * Qué tarjeta del editor controla cada bloque de la invitación. Los
   * bloques se marcan en Secciones.tsx, común a las diez plantillas.
   */
  const TARJETA_DE_CAMPO: Record<string, string> = {
    portada: "portada",
    lugares: "lugares",
    dresscode: "lugares", // el código de vestimenta se edita junto a los lugares
    historia: "historia",
    cronograma: "cronograma",
    padrinos: "padrinos",
    galeria: "galeria",
    regalos: "regalos",
    notas: "notas",
    rsvp: "rsvp",
    cierre: "cierre",
  };

  /** Tarjeta a la que saltó la vista previa; se resalta un momento. */
  const [resaltada, setResaltada] = useState<string | null>(null);

  const irACampo = (campo: string) => {
    const id = TARJETA_DE_CAMPO[campo] ?? "portada";
    document.getElementById(`tarjeta-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    setResaltada(id);
    setTimeout(() => setResaltada((actual) => (actual === id ? null : actual)), 2000);
  };

  /**
   * Un texto cambiado encima del diseño. La ruta la pone el propio texto en
   * la invitación ("titulo", "lugares.0.nombre"…) y aquí solo se aplica.
   *
   * Queda igual que si se hubiera escrito en la tarjeta: el campo del
   * formulario se actualiza solo y hay que darle a Guardar. Escribir encima
   * es otra forma de llenar el mismo formulario, no un atajo que se salta
   * el guardado.
   */
  const editarTexto = (ruta: string, valor: string) =>
    setDatos((d) => escribirEnRuta(d, ruta, valor));
  const efectos = { ...EFECTOS_POR_DEFECTO, ...(datos.efectos ?? {}) };
  const esCodigo = esInvitacionDeCodigo(plantilla);
  const avisosCodigo = esCodigo ? revisarCodigo(codigoHtml) : [];

  return (
    <div className="space-y-6">
      {/* Barra de acciones */}
      <div className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm flex flex-wrap items-center gap-3 sticky top-2 z-20">
        <button
          onClick={guardar}
          disabled={guardando}
          className="inline-flex items-center gap-2 bg-[#0D0D0F] text-white text-xs font-semibold px-5 py-2.5 rounded-xl hover:bg-black transition-colors disabled:opacity-60"
        >
          {guardando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4 text-[#D4AF37]" />}
          Guardar cambios
        </button>

        <a
          href={urlPublica}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 bg-white border border-gray-200 hover:border-gray-900 text-gray-800 text-xs font-semibold px-5 py-2.5 rounded-xl transition-colors"
        >
          <Eye className="w-4 h-4 text-[#D4AF37]" />
          Vista previa
        </a>

        <BotonesPlegarTodo />

        {estado === "publicada" && (
          <button
            type="button"
            onClick={copiarEnlaceParaCompartir}
            title="Copia el enlace con una marca de versión nueva, para que WhatsApp muestre la vista previa actual"
            className="inline-flex items-center gap-1.5 bg-white border border-gray-200 hover:border-gray-900 text-gray-700 text-xs font-semibold px-3 py-2.5 rounded-xl transition-colors"
          >
            <Link2 className="w-4 h-4 text-[#D4AF37]" /> {enlaceCopiado ? "¡Copiado!" : "Copiar enlace para compartir"}
          </button>
        )}

        {estado === "publicada" ? (
          <>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-2 rounded-xl">
              <CheckCircle2 className="w-4 h-4" /> Publicada
            </span>
            <button
              onClick={despublicar}
              disabled={publicando}
              className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-red-600 font-medium ml-auto"
            >
              <EyeOff className="w-3.5 h-3.5" /> Despublicar
            </button>
          </>
        ) : (
          <button
            onClick={publicar}
            disabled={publicando}
            className="inline-flex items-center gap-2 bg-[#D4AF37] hover:bg-[#F2D06B] text-black text-xs font-bold px-5 py-2.5 rounded-xl transition-colors disabled:opacity-60 ml-auto"
          >
            {publicando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Globe className="w-4 h-4" />}
            Publicar invitación
          </button>
        )}
      </div>

      {mensaje && (
        <p
          className={`text-xs font-medium px-4 py-3 rounded-xl ${
            mensaje.tipo === "ok"
              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
              : "bg-red-50 text-red-600 border border-red-200"
          }`}
        >
          {mensaje.texto}
        </p>
      )}

      {/* ---------- ANTES DE PUBLICAR ----------
          Un error de fecha o de nombre no es un bug: es un problema el día
          del evento. La lista vive junto al botón de publicar para que
          repasarla sea parte del gesto, no un documento que nadie abre. */}
      {estado !== "publicada" && (
        <details className="bg-white border border-gray-100 rounded-2xl px-5 py-4 shadow-sm group">
          <summary className="text-sm font-semibold text-gray-900 cursor-pointer list-none flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-[#D4AF37]" />
            Antes de publicar: el repaso
            <span className="text-xs font-normal text-gray-400 ml-1 group-open:hidden">
              — ábrelo, son dos minutos que evitan un mal día
            </span>
          </summary>
          <ul className="mt-4 space-y-1.5 text-[13px] text-gray-600 list-disc pl-5 marker:text-[#D4AF37]">
            <li><strong className="text-gray-800">Nombres y título</strong> sin errores: es lo primero que ven todos.</li>
            <li><strong className="text-gray-800">Fecha y hora</strong> confirmadas con el cliente, no con la memoria.</li>
            <li><strong className="text-gray-800">Dirección probada</strong>: toca Google Maps y Waze y comprueba que llevan al sitio.</li>
            <li><strong className="text-gray-800">RSVP probado</strong> en la vista previa: un &quot;sí&quot; y un &quot;no&quot;, y la fecha límite puesta.</li>
            <li><strong className="text-gray-800">Fotos</strong>: la portada es la buena y no sale ninguna que el cliente no quiera.</li>
            <li><strong className="text-gray-800">Cuentas y enlaces de regalos</strong> letra por letra: un dígito mal manda el dinero a otro sitio.</li>
            <li><strong className="text-gray-800">Textos leídos completos</strong>, historia y notas incluidas.</li>
            <li><strong className="text-gray-800">Abierta en un teléfono real</strong>, no solo en la vista previa del panel.</li>
            <li><strong className="text-gray-800">Guardar la fecha</strong>: prueba los dos botones de calendario.</li>
            <li><strong className="text-gray-800">El cliente aprobó esta versión.</strong> La palabra final es suya, no nuestra.</li>
            <li>Al publicar, <strong className="text-gray-800">mándale su panel de confirmaciones</strong> (el enlace está en la ficha del pedido).</li>
          </ul>
        </details>
      )}

      {/* En pantallas anchas el formulario va a la izquierda y la vista
          previa fija a la derecha; en pantallas estrechas se apila. */}
      <div className="grid xl:grid-cols-[minmax(0,1fr)_auto] gap-6 items-start">
        <div className="space-y-6 min-w-0">

      {/* ---------- LO QUE PIDIÓ EL CLIENTE ----------
          Respuestas del formulario que el sistema no puede aplicar solo.
          No se publican: son instrucciones para el equipo. */}
      {(datos.notasEquipo?.length ?? 0) > 0 && (
        <div className="bg-[#FFFBF0] border border-[#E8D9A8] rounded-2xl p-5">
          <h3 className="text-sm font-bold text-[#8A6D1F] flex items-center gap-2 mb-1">
            <ClipboardList className="w-4 h-4" />
            Lo que pidió el cliente
          </h3>
          <p className="text-xs text-[#A08A4F] mb-4">
            Esto no se publica. Son los detalles que hay que aplicar a mano antes de publicar.
          </p>
          <ul className="space-y-3">
            {datos.notasEquipo!.map((nota, i) => (
              <li key={i} className="border-l-2 border-[#D4AF37] pl-3">
                <p className="text-xs font-semibold text-gray-800">{nota.titulo}</p>
                <p className="text-sm text-gray-600 whitespace-pre-line mt-0.5">{nota.texto}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ---------- SECCIONES DEL PLAN ----------
          Qué lleva esta invitación y por qué: incluidas, cortesías y no
          incluidas. Las invitaciones de código propio llevan sus secciones
          dentro del HTML. */}
      {(
        <PanelSeccionesPlan
          soloLista={esCodigo}
          pedidoId={pedidoId}
          contrato={contrato}
          cortesias={cortesias}
          datos={datos}
          alCambiarSeccion={(seccion, encendida) => setDatos((d) => conSeccion(d, seccion, encendida))}
          alCambiarCortesias={setCortesias}
        />
      )}

      {/* ---------- IMAGEN AL COMPARTIR EL ENLACE ---------- */}
      <Tarjeta
        titulo="Imagen al compartir el enlace"
        subtitulo="Lo que ven los invitados en WhatsApp, Instagram o Facebook antes de abrir la invitación."
        id="compartir"
      >
        <ImagenParaCompartir
          valor={datos.imagenCompartir}
          archivos={archivosCodigo}
          alSubir={subirImagenCompartir}
          alQuitar={() => set("imagenCompartir", "")}
        />
      </Tarjeta>

      {/* ---------- DISEÑO ---------- */}
      <Tarjeta titulo="Plantilla" subtitulo="Cada una tiene su propia portada, ornamentos y ritmo.">
        <div className="grid sm:grid-cols-2 gap-3">
          {PLANTILLAS.map((p) => {
            const activa = plantilla === p.id;
            const pal = PALETAS[p.paletaSugerida];
            return (
              <button
                key={p.id}
                onClick={() => cambiarPlantilla(p.id)}
                className={`text-left rounded-2xl border p-4 transition-all ${
                  activa
                    ? "border-[#D4AF37] ring-2 ring-[#D4AF37]/25 bg-[#D4AF37]/5"
                    : "border-gray-200 hover:border-gray-400"
                }`}
              >
                <div className="flex items-start gap-3">
                  {/* Miniatura de la paleta sugerida */}
                  <span
                    className="w-12 h-16 rounded-lg shrink-0 flex flex-col items-center justify-center gap-1 border"
                    style={{ backgroundColor: pal.fondo, borderColor: pal.acento }}
                  >
                    <span className="w-6 h-px" style={{ backgroundColor: pal.acento }} />
                    <span className="text-[9px]" style={{ color: pal.acento }}>Aa</span>
                    <span className="w-4 h-px" style={{ backgroundColor: pal.acento }} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-gray-900">{p.nombre}</span>
                    <span className="block text-[11px] text-gray-500 leading-snug mt-0.5">{p.descripcion}</span>
                    <span className="block text-[10px] text-[#B08D2A] mt-1.5">{p.ideal}</span>
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Invitación hecha fuera del sistema */}
        <button
          onClick={() => cambiarPlantilla(PLANTILLA_CODIGO)}
          className={`mt-3 w-full text-left rounded-xl border-2 p-4 transition-all flex items-start gap-3 ${
            esCodigo
              ? "border-[#D4AF37] bg-[#FFFBF0]"
              : "border-dashed border-gray-200 hover:border-gray-400"
          }`}
        >
          <Code2 className={`w-5 h-5 shrink-0 mt-0.5 ${esCodigo ? "text-[#B08D2A]" : "text-gray-400"}`} />
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-gray-900">Código propio</span>
            <span className="block text-[11px] text-gray-500 leading-snug mt-0.5">
              Para invitaciones hechas fuera del sistema, por ejemplo con IA. Pegas el
              HTML y se publica igual que las demás: misma dirección, misma vista previa
              al compartir y mismo contador de visitas.
            </span>
          </span>
        </button>
      </Tarjeta>

      {/* ---------- CONCEPTOS CON IA ----------
          Propone tres direcciones dentro del sistema de diseño (nunca HTML
          libre). Aplicar cambia el estado local: la vista previa enseña el
          antes y el después, y nada se guarda hasta «Guardar cambios». */}
      {!esCodigo && (
        <Tarjeta
          titulo="Conceptos con IA"
          subtitulo="Tres direcciones distintas para elegir con criterio. La palabra final es del equipo."
        >
          <ConceptosIA
            invitacionId={invitacionId}
            datos={datos}
            onAplicar={(nuevosDatos, nuevaPlantilla) => {
              setDatos(nuevosDatos);
              if (nuevaPlantilla) setPlantilla(nuevaPlantilla);
            }}
          />
        </Tarjeta>
      )}

      {/* ---------- ARTE A MEDIDA ----------
          Los conceptos ELIGEN del catálogo; esto DIBUJA. Monograma trazado,
          divisor y esquina, hechos para este evento y con su paleta. El SVG
          pasa por la aduana (lib/ia/svg.ts) antes de pintarse, y se aplica
          al estado local como todo lo demás. */}
      {!esCodigo && (
        <Tarjeta
          titulo="Arte a medida"
          subtitulo="Monograma, divisor y esquina dibujados para este evento. Sustituyen al ornamento de la plantilla."
        >
          <ArteIA
            invitacionId={invitacionId}
            datos={datos}
            onAplicar={(nuevosDatos) => setDatos(nuevosDatos)}
          />
        </Tarjeta>
      )}

      {/* Partir de una plantilla ya hecha, o guardar esta para otros pedidos. */}
      {esCodigo && (
        <BibliotecaPlantillas
          invitacionId={invitacionId}
          convertida={esPlantillaHtml(datos.plantillaHtml)}
          hayCodigo={codigoHtml.trim().length > 0}
          guardarAntes={guardarSeguro}
          alAplicar={aplicarPlantillaGuardada}
        />
      )}

      {esCodigo && (
        <Tarjeta
          titulo="Código de la invitación"
          subtitulo="Pega aquí el HTML completo. Se guarda al pulsar «Guardar cambios»."
          id="codigo"
          resaltada={resaltada === "codigo"}
        >
          <p className="text-xs text-gray-500 -mt-1 mb-3">
            ¿Lo vas a generar con IA? Usa el prompt de{" "}
            <code className="text-[#B08D2A] font-mono">PROMPT-GENERADOR.md</code> (en el
            repositorio): sale con los marcadores puestos, el RSVP conectado y sin los
            arreglos de siempre.
          </p>
          <textarea
            value={codigoHtml}
            onChange={(e) => setCodigoHtml(e.target.value)}
            rows={14}
            spellCheck={false}
            placeholder={"<!doctype html>\n<html>\n  …\n</html>"}
            className={`${input} font-mono text-xs leading-relaxed resize-y`}
          />

          {avisosCodigo.length > 0 && (
            <ul className="mt-3 space-y-1.5">
              {avisosCodigo.map((aviso, i) => (
                <li
                  key={i}
                  className={`text-xs flex items-start gap-1.5 ${
                    aviso.tipo === "error" ? "text-red-600" : "text-amber-700"
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
                  {aviso.texto}
                </li>
              ))}
            </ul>
          )}

          <p className="text-[11px] text-gray-500 mt-3 leading-relaxed">
            Puedes pegar el HTML con sus imágenes, videos, música y tipografías metidos dentro
            (<code className="font-mono">data:…;base64</code>): al guardar se suben aparte solos
            y el código queda liviano. Máximo por archivo: imagen 15 MB, video 50 MB, música 20 MB.
          </p>

          <div className="mt-4 rounded-xl bg-gray-50 p-4">
            <p className="text-xs font-semibold text-gray-700 mb-2">
              Marcadores: escríbelos en el código y el sistema pone el dato real
            </p>
            <ul className="space-y-1">
              {MARCADORES_DISPONIBLES.map((m) => (
                <li key={m.marcador} className="text-[11px] text-gray-500">
                  <code className="text-[#B08D2A] font-mono">{m.marcador}</code> — {m.descripcion}
                </li>
              ))}
            </ul>
            <p className="text-[11px] text-gray-400 mt-3 leading-relaxed">
              El código se muestra aislado del resto del sistema por seguridad, así que
              no puede usar rutas relativas: las direcciones tienen que ir completas.
              El título y la fecha de la tarjeta «Portada» siguen usándose para la vista
              previa al compartir por WhatsApp.
            </p>
          </div>

          <div className="mt-3 rounded-xl bg-gray-50 p-4">
            <p className="text-xs font-semibold text-gray-700 mb-2">
              Confirmaciones: para que lleguen al panel como las demás
            </p>
            <p className="text-[11px] text-gray-500 leading-relaxed mb-2">
              Marca el formulario con <code className="text-[#B08D2A] font-mono">data-invifty-rsvp</code> y
              nombra sus campos <code className="font-mono">nombre</code>,{" "}
              <code className="font-mono">asiste</code>, <code className="font-mono">cantidad</code> y{" "}
              <code className="font-mono">nota</code>. No hace falta escribir JavaScript.
            </p>
            <pre className="text-[10px] font-mono text-gray-600 bg-white rounded-lg p-3 overflow-x-auto leading-relaxed">{`<form data-invifty-rsvp>
  <input name="nombre" required>
  <select name="asiste">
    <option value="si">Sí asistiré</option>
    <option value="no">No podré ir</option>
  </select>
  <input name="cantidad" type="number" value="1">
  <textarea name="nota"></textarea>
  <button>Confirmar</button>
  <p data-invifty-mensaje></p>
</form>`}</pre>
            <p className="text-[11px] text-gray-400 mt-2 leading-relaxed">
              El aviso aparece dentro del elemento con{" "}
              <code className="font-mono">data-invifty-mensaje</code>. Para flujos propios,
              también existe <code className="font-mono">invifty.confirmar({"{…}"})</code>,
              que devuelve una promesa.
            </p>
          </div>
        </Tarjeta>
      )}

      {/* Convierte el HTML pegado en una plantilla editable: colores,
          tipografías, textos, imágenes y enlaces desde un formulario. */}
      {esCodigo && (
        <PersonalizarPlantilla
          datos={datos}
          setDatos={setDatos}
          codigoHtml={codigoHtml}
          setCodigoHtml={setCodigoHtml}
          fotos={fotos}
          video={video}
          archivos={archivosCodigo}
          alojarMedios={alojarParaCampo}
          seccionesDelPlan={idsDisponibles}
        />
      )}

      {/* La canción también se sube desde la computadora en una invitación de código propio. */}
      {esCodigo &&
        (musicaDelCodigo(codigoHtml) ? (
          <PanelMusicaPlantilla codigo={codigoHtml} archivos={archivosCodigo} alCambiar={cambiarMusicaDelCodigo} />
        ) : (
          !tieneMusicaPropia(codigoHtml) && (
            <Tarjeta titulo="Música de fondo">
              <p className="text-xs text-gray-500 mb-3">
                Este diseño no trae música. Si subes una canción, se le añade un botón flotante ♪ para que el invitado la active.
              </p>
              <Interruptor
                icono={<Music className="w-4 h-4 text-[#D4AF37]" />}
                titulo="Música de fondo"
                detalle="Botón flotante para activar el sonido."
                activo={efectos.musica}
                onChange={(v) => setEfecto("musica", v)}
              />
              {efectos.musica && (
                <div className="mt-3">
                  <MusicaDeLaInvitacion
                    musicaUrl={datos.musicaUrl}
                    archivos={archivosCodigo}
                    alSubir={subirMusica}
                    alQuitar={() => set("musicaUrl", "")}
                  />
                </div>
              )}
            </Tarjeta>
          )
        ))}

      {/* En una invitación de código propio el formulario de confirmación lo trae el HTML: aquí solo va
          adónde llegan los avisos y hasta cuándo se puede confirmar. */}
      {esCodigo && (
        <Tarjeta
          titulo="Confirmaciones de asistencia"
          subtitulo="Las respuestas de los invitados quedan guardadas en el panel del cliente. Con un número de WhatsApp, además, se les ofrece avisar por ahí."
          id="rsvp"
          resaltada={resaltada === "rsvp"}
        >
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className={label}>WhatsApp que recibe confirmaciones</label>
              <input
                value={datos.rsvp.whatsapp}
                onChange={(e) => set("rsvp", { ...datos.rsvp, whatsapp: e.target.value.replace(/\D/g, "") })}
                className={input}
                placeholder="18091234567"
                inputMode="tel"
              />
              <p className="text-[11px] text-gray-400 mt-1.5">Solo números, con el código del país (809… → 1809…). Vacío = sin aviso por WhatsApp.</p>
            </div>
            <div>
              <label className={label}>Fecha límite para confirmar</label>
              <input
                type="date"
                value={datos.rsvp.fechaLimite}
                onChange={(e) => set("rsvp", { ...datos.rsvp, fechaLimite: e.target.value })}
                className={input}
              />
              <p className="text-[11px] text-gray-400 mt-1.5">Pasada esa fecha el servidor ya no recibe confirmaciones.</p>
            </div>
          </div>

          <NumerosDeConfirmacion
            principal={datos.rsvp.whatsapp}
            adicionales={datos.rsvp.whatsappAdicionales ?? []}
            alCambiar={(nuevos) => set("rsvp", { ...datos.rsvp, whatsappAdicionales: nuevos })}
            etiqueta={label}
            campo={input}
          />
        </Tarjeta>
      )}

      {!esCodigo && (<>
      <Tarjeta titulo="Paleta de colores">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {Object.entries(PALETAS).map(([id, p]) => (
            <button
              key={id}
              onClick={() => set("paleta", id)}
              className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all ${
                datos.paleta === id
                  ? "border-[#D4AF37] ring-2 ring-[#D4AF37]/25"
                  : "border-gray-200 hover:border-gray-400"
              }`}
            >
              <span className="flex shrink-0">
                {[p.fondo, p.acento, p.tarjeta].map((c, i) => (
                  <span
                    key={i}
                    className="w-5 h-8 border border-gray-200"
                    style={{ backgroundColor: c, marginLeft: i ? -6 : 0, borderRadius: 4 }}
                  />
                ))}
              </span>
              <span className="text-[11px] font-medium text-gray-700 leading-tight">{p.nombre}</span>
            </button>
          ))}
        </div>
      </Tarjeta>

      <Tarjeta
        titulo="Cuánto adorno"
        subtitulo="El mismo diseño puede salir limpio o cargado de flores."
      >
        <div className="grid sm:grid-cols-3 gap-3">
          {DENSIDADES.map((d) => {
            const activa = (datos.densidad ?? DENSIDAD_POR_DEFECTO) === d.id;
            return (
              <button
                key={d.id}
                onClick={() => set("densidad", d.id)}
                className={`text-left rounded-xl border-2 p-4 transition-all ${
                  activa ? "border-[#D4AF37] bg-[#FFFBF0]" : "border-gray-200 hover:border-gray-400"
                }`}
              >
                <span className="text-xl block mb-1.5">{d.emoji}</span>
                <span className="block text-sm font-semibold text-gray-900">{d.nombre}</span>
                <span className="block text-[11px] text-gray-500 leading-snug mt-0.5">
                  {d.descripcion}
                </span>
              </button>
            );
          })}
        </div>
      </Tarjeta>

      <Tarjeta titulo="Tipografía">
        <div className="grid sm:grid-cols-2 gap-2.5">
          {Object.entries(TIPOGRAFIAS).map(([id, t]) => (
            <button
              key={id}
              onClick={() => set("tipografia", id)}
              className={`text-left rounded-xl border px-4 py-3 transition-all ${
                (datos.tipografia ?? "clasica_real") === id
                  ? "border-[#D4AF37] ring-2 ring-[#D4AF37]/25 bg-[#D4AF37]/5"
                  : "border-gray-200 hover:border-gray-400"
              }`}
            >
              <span className="block text-sm font-semibold text-gray-900">{t.nombre}</span>
              <span className="block text-[11px] text-gray-500 mt-0.5">{t.descripcion}</span>
            </button>
          ))}
        </div>
      </Tarjeta>

      <Tarjeta titulo="Experiencia de apertura">
        <div className="space-y-3">
          <Interruptor
            icono={<Mail className="w-4 h-4 text-[#D4AF37]" />}
            titulo="Sobre lacrado"
            detalle="El invitado ve un sobre cerrado con el monograma y lo toca para abrir la invitación."
            activo={efectos.sobre}
            onChange={(v) => setEfecto("sobre", v)}
          />
          <Interruptor
            icono={<Sparkles className="w-4 h-4 text-[#D4AF37]" />}
            titulo="Textura de papel"
            detalle="Grano sutil y viñeta que dan sensación de pieza impresa."
            activo={efectos.textura}
            onChange={(v) => setEfecto("textura", v)}
          />
          {video && (
            <Interruptor
              icono={<Clapperboard className="w-4 h-4 text-[#D4AF37]" />}
              titulo="Video en la portada"
              detalle="El video que subió el cliente se ve en bucle y sin sonido detrás de la portada, por delante de las fotos. Es lo que promete el plan Luxury."
              activo={efectos.videoPortada}
              onChange={(v) => setEfecto("videoPortada", v)}
            />
          )}
          <Interruptor
            icono={<Music className="w-4 h-4 text-[#D4AF37]" />}
            titulo="Música de fondo"
            detalle="Botón flotante para activar el sonido. Requiere el enlace del audio."
            activo={efectos.musica}
            onChange={(v) => setEfecto("musica", v)}
          />
          {efectos.musica && (
            <div className="pl-1">
              <MusicaDeLaInvitacion
                musicaUrl={datos.musicaUrl}
                archivos={archivosCodigo}
                alSubir={subirMusica}
                alQuitar={() => set("musicaUrl", "")}
              />
              {!esMarcadorDeMedio(datos.musicaUrl) && (
                <>
                  <label className={`${label} mt-4`}>…o pega un enlace directo al audio (.mp3)</label>
                  <input
                    value={datos.musicaUrl ?? ""}
                    onChange={(e) => set("musicaUrl", e.target.value)}
                    className={input}
                    placeholder="https://…/cancion.mp3"
                  />
                </>
              )}
            </div>
          )}
        </div>
      </Tarjeta>

      {/* ---------- CONTENIDO ---------- */}
      </>)}

      {/* La portada sigue visible con código propio: de aquí salen el
          título y la fecha de la vista previa al compartir, y la
          dirección web de la invitación. */}
      <Tarjeta titulo="Portada" id="portada" resaltada={resaltada === "portada"}>
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className={label}>Título principal</label>
            <input value={datos.titulo} onChange={(e) => set("titulo", e.target.value)} className={input} />
          </div>
          <div>
            <label className={label}>Subtítulo</label>
            <input
              value={datos.subtitulo}
              onChange={(e) => set("subtitulo", e.target.value)}
              className={input}
              placeholder="Ej. Nos casamos"
            />
          </div>
          <div>
            <label className={label}>Monograma (iniciales)</label>
            <input
              value={datos.monograma ?? ""}
              onChange={(e) => set("monograma", e.target.value)}
              className={input}
              placeholder="Se calcula solo: C & L"
            />
          </div>
          <div className="sm:col-span-2">
            <label className={label}>Frase o versículo de portada</label>
            <input value={datos.frase} onChange={(e) => set("frase", e.target.value)} className={input} />
          </div>
          <div>
            <label className={label}>Fecha del evento</label>
            <input type="date" value={datos.fechaEvento} onChange={(e) => set("fechaEvento", e.target.value)} className={input} />
          </div>
          <div>
            <label className={label}>Hora</label>
            <input type="time" value={datos.horaEvento} onChange={(e) => set("horaEvento", e.target.value)} className={input} />
          </div>
          <div className="sm:col-span-2">
            <label className={label}>Dirección web (slug): tu-dominio/i/…</label>
            <input value={slug} onChange={(e) => setSlug(e.target.value)} className={`${input} font-mono`} />

            {/* El sufijo al azar es lo que impide adivinar la dirección
                probando nombres. Ver `slugConSufijo` en lib/slug.ts. */}
            {tieneSufijo(slug) ? (
              <p className="text-[11px] text-emerald-700 mt-1.5 flex items-start gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-px" />
                Termina en un sufijo al azar, así que nadie llega a esta invitación
                probando nombres. Se sigue compartiendo igual de bien.
              </p>
            ) : (
              <div className="mt-1.5 space-y-2">
                <p className="text-[11px] text-amber-700 flex items-start gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-px" />
                  Esta dirección se puede adivinar probando nombres, y quien acierte ve
                  la dirección del evento, las fotos y el WhatsApp del anfitrión.
                </p>
                <button
                  type="button"
                  onClick={ponerSufijo}
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-gray-700 hover:border-gray-400 transition-colors"
                >
                  <Dices className="w-3.5 h-3.5 text-[#D4AF37]" />
                  Añadir sufijo al azar
                </button>
                {estado === "publicada" && (
                  <p className="text-[11px] text-gray-400">
                    Ojo: esta invitación ya está publicada. Cambiar la dirección deja sin
                    funcionar el enlace que el cliente ya repartió entre sus invitados.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Extra "Dominio Web Propio" del catálogo. Lo que hace el sistema
              es saber de quién es cada dominio; el DNS se apunta aparte. */}
          <div className="sm:col-span-2">
            <label className={label}>
              <span className="inline-flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-[#D4AF37]" />
                Dominio propio del cliente (extra)
              </span>
            </label>
            <input
              value={dominio}
              onChange={(e) => setDominio(e.target.value)}
              className={`${input} font-mono`}
              placeholder="bodacamila.com"
              inputMode="url"
              autoCapitalize="off"
              spellCheck={false}
            />
            {dominio.trim() ? (
              <div className="text-[11px] text-gray-500 mt-2 space-y-1 bg-gray-50 border border-gray-100 rounded-xl p-3">
                <p className="font-semibold text-gray-700">
                  Para que <span className="font-mono">{normalizarDominio(dominio)}</span> abra
                  esta invitación faltan dos pasos fuera del sistema:
                </p>
                <p>1. Añadir el dominio en Vercel → el proyecto → Domains.</p>
                <p>2. Apuntar el DNS del dominio a donde Vercel indique.</p>
                <p className="text-gray-400 pt-1">
                  Hecho eso, el dominio sirve esta invitación sin tocar nada más. Solo
                  funciona con la invitación <strong>publicada</strong>: en el dominio del
                  cliente no hay sesión del equipo, así que un borrador da 404.
                </p>
              </div>
            ) : (
              <p className="text-[11px] text-gray-400 mt-1.5">
                Déjalo vacío si el cliente no compró el extra. La invitación sigue
                funcionando en su dirección de siempre aunque tenga dominio.
              </p>
            )}
          </div>
        </div>
      </Tarjeta>

      {!esCodigo && (<>
      <Tarjeta titulo="Lugares" id="lugares" resaltada={resaltada === "lugares"}>
        <ListaEditable
          items={datos.lugares}
          onChange={(v) => set("lugares", v as DatosInvitacion["lugares"])}
          campos={[
            { id: "nombre", placeholder: "Ej. Ceremonia" },
            { id: "detalle", placeholder: "Nombre del lugar y dirección" },
            { id: "mapaUrl", placeholder: "Enlace de Google Maps (sin él no hay mapa)" },
          ]}
          textoAgregar="Agregar lugar"
        />
        <p className="text-[11px] text-gray-400 mt-2">
          El mapa y los botones «Google Maps» y «Waze» salen <strong>solo</strong> si el lugar tiene un enlace válido de
          Google Maps (Compartir → Copiar enlace). Sin enlace, la invitación muestra únicamente la dirección escrita.
        </p>
        <div className="mt-4">
          <label className={label}>Código de vestimenta</label>
          <input value={datos.dressCode} onChange={(e) => set("dressCode", e.target.value)} className={input} placeholder="Ej. formal" />
        </div>
        <div className="mt-4">
          <label className={label}>Colores sugeridos</label>
          <div className="flex flex-wrap gap-2">
            {COLORES_VESTIMENTA.map((c) => {
              const actual = datos.dressCodeDetalle ?? { colores: [], evitar: "", nota: "" };
              const activo = actual.colores.some((x) => x.toLowerCase() === c.hex.toLowerCase());
              return (
                <button
                  key={c.hex}
                  type="button"
                  title={c.nombre}
                  aria-label={c.nombre}
                  aria-pressed={activo}
                  onClick={() =>
                    set("dressCodeDetalle", {
                      ...actual,
                      colores: sanearColoresVestimenta(
                        activo ? actual.colores.filter((x) => x.toLowerCase() !== c.hex.toLowerCase()) : [...actual.colores, c.hex]
                      ),
                    })
                  }
                  className={`w-8 h-8 rounded-full border-2 ${activo ? "border-[#D4AF37] ring-2 ring-[#D4AF37]/40" : "border-gray-200"}`}
                  style={{ backgroundColor: c.hex }}
                />
              );
            })}
          </div>
          <input
            value={datos.dressCodeDetalle?.evitar ?? ""}
            onChange={(e) =>
              set("dressCodeDetalle", { colores: [], nota: "", ...datos.dressCodeDetalle, evitar: e.target.value })
            }
            className={`${input} mt-3`}
            placeholder="Color que prefieren que no usen. Ej. blanco"
          />
          <input
            value={datos.dressCodeDetalle?.nota ?? ""}
            onChange={(e) =>
              set("dressCodeDetalle", { colores: [], evitar: "", ...datos.dressCodeDetalle, nota: e.target.value })
            }
            className={`${input} mt-3`}
            placeholder="Nota sobre la vestimenta. Ej. calzado cómodo"
          />
        </div>
        <label className="flex items-center gap-2 mt-4 text-sm text-gray-700 cursor-pointer">
          <input
            type="checkbox"
            checked={datos.mapaIncrustado !== false}
            onChange={(e) => set("mapaIncrustado", e.target.checked)}
            className="accent-[#D4AF37] w-4 h-4"
          />
          Mostrar el mapa dentro de la invitación
        </label>
      </Tarjeta>

      <Tarjeta
        titulo="Historia" id="historia" resaltada={resaltada === "historia"}
        toggle={{ activo: datos.secciones.historia, onChange: (v) => setSeccion("historia", v) }}
      >
        <textarea
          rows={5}
          value={datos.historia}
          onChange={(e) => set("historia", e.target.value)}
          className={`${input} resize-none`}
          placeholder="La historia de la pareja o del festejado…"
        />
      </Tarjeta>

      <Tarjeta
        titulo="Programa del día" id="cronograma" resaltada={resaltada === "cronograma"}
        toggle={{ activo: datos.secciones.cronograma, onChange: (v) => setSeccion("cronograma", v) }}
      >
        <ListaEditable
          items={datos.cronograma}
          onChange={(v) => set("cronograma", v as DatosInvitacion["cronograma"])}
          campos={[
            { id: "hora", placeholder: "Hora", tipo: "time" },
            { id: "actividad", placeholder: "Actividad" },
          ]}
          textoAgregar="Agregar momento"
        />
      </Tarjeta>

      <Tarjeta
        titulo="Personas especiales" id="padrinos" resaltada={resaltada === "padrinos"}
        subtitulo="Padrinos, corte de honor, damas, ponentes…"
        toggle={{ activo: !!datos.secciones.padrinos, onChange: (v) => setSeccion("padrinos", v) }}
      >
        <ListaEditable
          items={datos.padrinos ?? []}
          onChange={(v) => set("padrinos", v as DatosInvitacion["padrinos"])}
          campos={[
            { id: "rol", placeholder: "Ej. Padrinos de anillos" },
            { id: "nombre", placeholder: "Nombres" },
          ]}
          textoAgregar="Agregar persona"
        />
      </Tarjeta>

      <Tarjeta
        titulo="Mesa de regalos" id="regalos" resaltada={resaltada === "regalos"}
        toggle={{ activo: datos.secciones.regalos, onChange: (v) => setSeccion("regalos", v) }}
      >
        <ListaEditable
          items={datos.regalos}
          onChange={(v) => set("regalos", v as DatosInvitacion["regalos"])}
          campos={[
            { id: "titulo", placeholder: "Nombre (opcional). Ej. Cuenta Banreservas" },
            { id: "detalle", placeholder: "Número de cuenta o link" },
          ]}
          textoAgregar="Agregar opción de regalo"
        />
      </Tarjeta>

      <Tarjeta
        titulo="Detalles a tener en cuenta" id="notas" resaltada={resaltada === "notas"}
        subtitulo="Parqueo, hospedaje, si es solo adultos, indicaciones especiales…"
        toggle={{ activo: !!datos.secciones.notas, onChange: (v) => setSeccion("notas", v) }}
      >
        <ListaEditable
          items={datos.notas ?? []}
          onChange={(v) => set("notas", v as DatosInvitacion["notas"])}
          campos={[
            { id: "titulo", placeholder: "Ej. Parqueo" },
            { id: "texto", placeholder: "Ej. Valet parking disponible sin costo" },
          ]}
          textoAgregar="Agregar detalle"
        />
      </Tarjeta>

      <Tarjeta
        titulo="Fotos, portada y orden" id="galeria" resaltada={resaltada === "galeria"}
        subtitulo="Elige cuál es la portada, en qué orden se ven y cuáles no salen."
        toggle={{ activo: datos.secciones.galeria, onChange: (v) => setSeccion("galeria", v) }}
      >
        {Number.isFinite(contrato.limiteFotos) && (() => {
          const cuantas = fotos.filter((f) => !f.nombre.startsWith("video-")).length;
          const pasa = cuantas > contrato.limiteFotos;
          return (
            <p className={`text-[11px] mb-3 ${pasa ? "text-amber-700" : "text-gray-500"}`}>
              Plan {CATALOGO[contrato.plan].nombre}: {contrato.limiteFotos === 1 ? "una imagen principal" : `hasta ${contrato.limiteFotos} fotos`}.
              Hay {cuantas}.{pasa ? " Es más de lo que incluye el plan (pudo subirlas el equipo): revisa cuáles dejar visibles." : ""}
            </p>
          );
        })()}
        <GestorFotos
          fotos={fotos}
          orden={datos.ordenFotos ?? []}
          ocultas={datos.fotosOcultas ?? []}
          onCambiar={(orden, ocultas) =>
            setDatos((d) => ({ ...d, ordenFotos: orden, fotosOcultas: ocultas }))
          }
        />
        <p className="text-[11px] text-gray-400 mt-4">
          Las fotos las sube el cliente desde su formulario. Para añadir o borrar
          archivos, ve a la ficha del pedido.
        </p>
      </Tarjeta>

      <Tarjeta
        titulo="Confirmación de asistencia (RSVP)" id="rsvp" resaltada={resaltada === "rsvp"}
        toggle={{ activo: datos.secciones.rsvp, onChange: (v) => setSeccion("rsvp", v) }}
      >
        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className={label}>WhatsApp que recibe confirmaciones</label>
            <input
              value={datos.rsvp.whatsapp}
              onChange={(e) => set("rsvp", { ...datos.rsvp, whatsapp: e.target.value.replace(/\D/g, "") })}
              className={input}
              placeholder="18091234567"
            />
          </div>
          <div>
            <label className={label}>Fecha límite</label>
            <input
              type="date"
              value={datos.rsvp.fechaLimite}
              onChange={(e) => set("rsvp", { ...datos.rsvp, fechaLimite: e.target.value })}
              className={input}
            />
          </div>
          <div>
            <label className={label}>¿Permite acompañantes?</label>
            <select
              value={datos.rsvp.acompanantes ? "si" : "no"}
              onChange={(e) => set("rsvp", { ...datos.rsvp, acompanantes: e.target.value === "si" })}
              className={input}
            >
              <option value="si">Sí</option>
              <option value="no">No</option>
            </select>
          </div>
        </div>

        <NumerosDeConfirmacion
          principal={datos.rsvp.whatsapp}
          adicionales={datos.rsvp.whatsappAdicionales ?? []}
          alCambiar={(nuevos) => set("rsvp", { ...datos.rsvp, whatsappAdicionales: nuevos })}
          etiqueta={label}
          campo={input}
        />

        {seccionDisponible(contrato, "rsvp_preguntas", cortesias) ? (
          <PreguntasRsvp
            preguntas={datos.rsvp.preguntas ?? []}
            onChange={(preguntas) => set("rsvp", { ...datos.rsvp, preguntas })}
          />
        ) : (
          <p className="text-[11px] text-gray-500 bg-gray-50 rounded-xl px-4 py-3">
            Las preguntas extra de la confirmación (menú, alergias, transporte…) no están en el plan{" "}
            {CATALOGO[contrato.plan].nombre}. Habilítalas como cortesía en «Secciones del plan».
          </p>
        )}
      </Tarjeta>

      <Tarjeta titulo="Cierre" id="cierre" resaltada={resaltada === "cierre"}>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className={label}>Mensaje final</label>
            <input
              value={datos.mensajeFinal ?? ""}
              onChange={(e) => set("mensajeFinal", e.target.value)}
              className={input}
              placeholder="Nos hará muy felices contar contigo"
            />
          </div>
          <div>
            <label className={label}>Hashtag del evento</label>
            <input
              value={datos.hashtag ?? ""}
              onChange={(e) => set("hashtag", e.target.value)}
              className={input}
              placeholder="#CamilaYLucas2026"
            />
          </div>
        </div>
      </Tarjeta>
      </>)}

        </div>

        <VistaPreviaEnVivo
          plantilla={plantilla}
          datos={datos}
          fotos={fotos}
          video={video}
          codigoHtml={codigoHtml}
          archivosCodigo={archivosCodigo}
          seccionesDisponibles={idsDisponibles}
          onSenalarCampo={irACampo}
          onEditarTexto={editarTexto}
        />
      </div>
    </div>
  );
}

/* ---------- Auxiliares ---------- */

function Tarjeta({
  titulo,
  subtitulo,
  toggle,
  children,
  id,
  resaltada,
}: {
  titulo: string;
  subtitulo?: string;
  toggle?: { activo: boolean; onChange: (v: boolean) => void };
  children: React.ReactNode;
  /** Destino al que salta la vista previa cuando se señala su bloque. */
  id?: string;
  resaltada?: boolean;
}) {
  // Cada tarjeta se puede plegar para revisar solo lo que importa (lib/plegado.ts); el cuerpo se
  // oculta sin desmontarse, así que lo escrito en un campo no se pierde.
  const { abierta, alternar, abrir } = usePlegable(`tarjeta:${titulo}`);
  // Si la vista previa señala este bloque, se despliega para que se vea a dónde saltó.
  useEffect(() => {
    if (resaltada) abrir();
  }, [resaltada, abrir]);

  return (
    <section
      id={id ? `tarjeta-${id}` : undefined}
      className={`bg-white border rounded-2xl p-6 shadow-sm transition-colors scroll-mt-24 ${
        resaltada ? "border-[#D4AF37] ring-2 ring-[#D4AF37]/40" : "border-gray-100"
      }`}
    >
      <div className={`flex items-start justify-between gap-4 ${abierta ? "mb-4" : ""}`}>
        <button type="button" onClick={alternar} aria-expanded={abierta} className="flex flex-1 items-start justify-between gap-3 text-left min-w-0">
          <span className="min-w-0">
            <span className="block font-serif text-lg text-gray-900">{titulo}</span>
            {subtitulo && abierta && <span className="block text-[11px] text-gray-400 mt-0.5">{subtitulo}</span>}
          </span>
          <span className="mt-1.5"><Flecha abierta={abierta} /></span>
        </button>
        {toggle && (
          <label className="flex items-center gap-2 text-xs text-gray-500 cursor-pointer shrink-0 mt-1">
            <input
              type="checkbox"
              checked={toggle.activo}
              onChange={(e) => toggle.onChange(e.target.checked)}
              className="accent-[#D4AF37] w-4 h-4"
            />
            Mostrar
          </label>
        )}
      </div>
      <div className={abierta ? (toggle && !toggle.activo ? "opacity-40 pointer-events-none" : "") : "hidden"}>{children}</div>
    </section>
  );
}

function Interruptor({
  icono,
  titulo,
  detalle,
  activo,
  onChange,
}: {
  icono: React.ReactNode;
  titulo: string;
  detalle: string;
  activo: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label
      className={`flex items-start gap-3 rounded-xl border p-4 cursor-pointer transition-colors ${
        activo ? "border-[#D4AF37] bg-[#D4AF37]/5" : "border-gray-200 hover:border-gray-300"
      }`}
    >
      <input
        type="checkbox"
        checked={activo}
        onChange={(e) => onChange(e.target.checked)}
        className="accent-[#D4AF37] w-4 h-4 mt-0.5"
      />
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-gray-900">
          {icono} {titulo}
        </span>
        <span className="block text-[11px] text-gray-500 mt-0.5 leading-snug">{detalle}</span>
      </span>
    </label>
  );
}

function ListaEditable({
  items,
  onChange,
  campos,
  textoAgregar,
}: {
  items: Record<string, string>[];
  onChange: (v: Record<string, string>[]) => void;
  campos: { id: string; placeholder: string; tipo?: string }[];
  textoAgregar: string;
}) {
  const vacio = Object.fromEntries(campos.map((c) => [c.id, ""]));
  return (
    <div className="space-y-2.5">
      {items.map((item, idx) => (
        <div key={idx} className="flex flex-col sm:flex-row gap-2.5 items-stretch">
          {campos.map((campo) => (
            <input
              key={campo.id}
              type={campo.tipo ?? "text"}
              value={item[campo.id] ?? ""}
              onChange={(e) =>
                onChange(items.map((it, i) => (i === idx ? { ...it, [campo.id]: e.target.value } : it)))
              }
              placeholder={campo.placeholder}
              className={`bg-white border border-gray-200 focus:border-[#D4AF37] rounded-xl px-4 py-2.5 text-sm text-gray-900 focus:outline-none ${
                campo.tipo === "time" ? "sm:w-32" : "flex-1"
              }`}
            />
          ))}
          <button
            type="button"
            onClick={() => onChange(items.filter((_, i) => i !== idx))}
            className="self-center text-gray-300 hover:text-red-500 p-1.5"
            aria-label="Eliminar"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...items, { ...vacio }])}
        className="w-full rounded-xl border border-dashed border-gray-300 hover:border-[#D4AF37] text-gray-500 hover:text-[#B08D2A] py-2.5 flex items-center justify-center gap-1.5 text-xs font-medium transition-colors"
      >
        <Plus className="w-3.5 h-3.5" /> {textoAgregar}
      </button>
    </div>
  );
}
