"use client";

import { Flecha, usePlegable } from "./Plegable";
import { useEffect, useRef, useState } from "react";
import {
  analizar, aplicarCampos, esPlantillaHtml, marcadoresDeCampos, valorDeCampo, valoresConservables, FUENTES_DISPONIBLES, VINCULOS,
  type Campo, type PlantillaHtml, type ResultadoAnalisis,
} from "@/lib/plantilla-html";
import { conVideoDePortada, ordenarFotos } from "@/lib/fotos";
import { SECCIONES_CONMUTABLES, seccionPorId } from "@/lib/secciones";
import type { DatosInvitacion, FotoInvitacion } from "@/lib/tipos";
import {
  Palette, Type, Image as ImageIcon, Link2, Layers, RotateCcw, Wand2, Upload, Unlink, Search,
  Loader2, AlertTriangle,
} from "lucide-react";

/**
 * PERSONALIZAR UNA INVITACIÓN DE CÓDIGO PROPIO
 * =============================================
 * Convierte el HTML pegado en una plantilla editable y enseña lo que se
 * puede cambiar sin abrir el código: colores, tipografías, textos, imágenes,
 * enlaces y secciones. La vista previa se actualiza mientras se edita.
 *
 * El HTML guardado lleva marcadores ({{C_1}}, {{T_3}}…) y los valores viven
 * en `datos.plantillaHtml`. Nada de esto toca el diseño: convertir y
 * deshacer es reversible (lib/plantilla-html.ts).
 */

const input =
  "w-full bg-white border border-gray-200 focus:border-[#D4AF37] rounded-lg px-3 py-2 text-sm text-gray-900 focus:outline-none";

/* ---------- Entradas que no recargan la vista previa a cada tecla ---------- */

/**
 * La vista previa es un iframe que se vuelve a escribir entero con cada
 * cambio. Mientras se arrastra un selector de color o se teclea, eso se
 * notaría: se avisa al editor cuando la persona hace una pausa.
 */
function useDiferido(valor: string, alCambiar: (v: string) => void, ms = 250) {
  const [local, setLocal] = useState(valor);
  const enEdicion = useRef(false);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Si el valor cambia desde fuera (restablecer, vincular…) y no se está
  // escribiendo, se refleja.
  useEffect(() => {
    if (!enEdicion.current) setLocal(valor);
  }, [valor]);

  useEffect(() => () => { if (temporizador.current) clearTimeout(temporizador.current); }, []);

  const cambiar = (nuevo: string) => {
    enEdicion.current = true;
    setLocal(nuevo);
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => {
      enEdicion.current = false;
      alCambiar(nuevo);
    }, ms);
  };

  const soltar = () => {
    if (temporizador.current) clearTimeout(temporizador.current);
    if (enEdicion.current) {
      enEdicion.current = false;
      alCambiar(local);
    }
  };

  return { local, cambiar, soltar };
}

function CampoTexto({
  valor, alCambiar, largo, deshabilitado,
}: { valor: string; alCambiar: (v: string) => void; largo: boolean; deshabilitado?: boolean }) {
  const { local, cambiar, soltar } = useDiferido(valor, alCambiar);
  return largo ? (
    <textarea
      value={local}
      rows={3}
      disabled={deshabilitado}
      onChange={(e) => cambiar(e.target.value)}
      onBlur={soltar}
      className={`${input} resize-y disabled:bg-gray-50 disabled:text-gray-500`}
    />
  ) : (
    <input
      value={local}
      disabled={deshabilitado}
      onChange={(e) => cambiar(e.target.value)}
      onBlur={soltar}
      className={`${input} disabled:bg-gray-50 disabled:text-gray-500`}
    />
  );
}

function CampoColor({ campo, valor, alCambiar }: { campo: Campo; valor: string; alCambiar: (v: string) => void }) {
  const { local, cambiar, soltar } = useDiferido(valor, alCambiar);
  const valido = /^#[0-9a-f]{6}$/i.test(local);
  return (
    <div className="flex items-center gap-2">
      <input
        type="color"
        value={valido ? local : campo.defecto}
        onChange={(e) => cambiar(e.target.value)}
        onBlur={soltar}
        aria-label={campo.etiqueta}
        className="w-10 h-10 rounded-lg border border-gray-200 bg-white p-0.5 cursor-pointer shrink-0"
      />
      <input
        value={local}
        onChange={(e) => cambiar(e.target.value)}
        onBlur={soltar}
        maxLength={7}
        spellCheck={false}
        aria-label={`${campo.etiqueta} (código)`}
        className={`${input} font-mono text-xs ${valido ? "" : "border-red-300"}`}
      />
    </div>
  );
}

/* ---------- Imágenes ---------- */

/** La dirección que se puede dibujar para un valor de imagen (puede ser un marcador). */
function direccionDeImagen(
  valor: string,
  medios: FotoInvitacion[],
  archivos: Record<string, string>
): string | undefined {
  const m = /^\{\{\s*([A-Z][A-Z0-9_]*)\s*\}\}$/.exec(valor.trim());
  if (!m) return /^https?:\/\//i.test(valor.trim()) ? valor.trim() : undefined;
  if (m[1] === "PORTADA") return medios[0]?.urlMiniatura ?? medios[0]?.url;
  const foto = /^FOTO_(\d+)$/.exec(m[1]);
  if (foto) {
    const f = medios[Number(foto[1]) - 1];
    return f?.urlMiniatura ?? f?.url;
  }
  const medio = /^MEDIO_([0-9A-F]{16})$/.exec(m[1]);
  return medio ? archivos[medio[1]] : undefined;
}

function leerComoDataUri(archivo: File): Promise<string> {
  return new Promise((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onload = () => resolver(String(lector.result));
    lector.onerror = () => rechazar(new Error("No se pudo leer el archivo."));
    lector.readAsDataURL(archivo);
  });
}

function CampoImagen({
  campo, valor, medios, archivos, alCambiar, alSubir,
}: {
  campo: Campo;
  valor: string;
  medios: FotoInvitacion[];
  archivos: Record<string, string>;
  alCambiar: (v: string) => void;
  alSubir: (archivo: File) => Promise<string | { error: string }>;
}) {
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState("");
  const actual = direccionDeImagen(valor, medios, archivos);
  const esMarcador = valor.trim().startsWith("{{");

  const subir = async (archivo: File | undefined) => {
    if (!archivo) return;
    setError("");
    setSubiendo(true);
    try {
      const r = await alSubir(archivo);
      if (typeof r === "string") alCambiar(r);
      else setError(r.error);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo subir la imagen.");
    } finally {
      setSubiendo(false);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-start gap-3">
        <div className="w-24 aspect-[4/3] rounded-lg border border-gray-200 bg-gray-50 overflow-hidden shrink-0 flex items-center justify-center">
          {actual ? (
            // eslint-disable-next-line @next/next/no-img-element -- URL firmada o externa; vista del editor
            <img src={actual} alt="" className="w-full h-full object-cover" />
          ) : (
            <ImageIcon className="w-5 h-5 text-gray-300" aria-hidden />
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {medios.map((m, i) => {
              if (!m.url || /^video-/.test(m.nombre)) return null;
              const marcador = `{{FOTO_${i + 1}}}`;
              const activa = valor.trim() === marcador;
              return (
                <button
                  key={m.nombre}
                  type="button"
                  onClick={() => alCambiar(marcador)}
                  title={`Foto ${i + 1} del pedido`}
                  className={`w-10 h-10 rounded-md overflow-hidden border-2 ${
                    activa ? "border-[#D4AF37]" : "border-transparent hover:border-gray-300"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- miniatura firmada */}
                  <img src={m.urlMiniatura ?? m.url} alt={`Foto ${i + 1}`} className="w-full h-full object-cover" />
                </button>
              );
            })}
            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 h-10 rounded-md border border-dashed border-gray-300 hover:border-gray-500 text-gray-600 cursor-pointer">
              {subiendo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              Subir
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                className="sr-only"
                disabled={subiendo}
                onChange={(e) => {
                  void subir(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
          {!esMarcador && (
            <CampoTexto valor={valor} alCambiar={alCambiar} largo={false} />
          )}
        </div>
      </div>
      {error && (
        <p className="text-[11px] text-red-600 flex items-start gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
          {error}
        </p>
      )}
      <p className="text-[10px] text-gray-400">
        Original: <span className="font-mono break-all">{campo.defecto.length > 70 ? `${campo.defecto.slice(0, 70)}…` : campo.defecto}</span>
      </p>
    </div>
  );
}

/* ---------- Piezas del panel ---------- */

function Restablecer({ visible, onClick }: { visible: boolean; onClick: () => void }) {
  if (!visible) return null;
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-[10px] text-gray-400 hover:text-gray-800 inline-flex items-center gap-1"
    >
      <RotateCcw className="w-3 h-3" /> Restablecer
    </button>
  );
}

function Bloque({ titulo, Icono, children }: { titulo: string; Icono: typeof Palette; children: React.ReactNode }) {
  // Cada bloque (colores, textos, imágenes…) se pliega por separado: con cientos de campos, revisar uno a la vez.
  const { abierta, alternar } = usePlegable(`personalizar:${titulo}`);
  return (
    <div>
      <button
        type="button"
        onClick={alternar}
        aria-expanded={abierta}
        className={`w-full flex items-center justify-between gap-2 text-left ${abierta ? "mb-3" : ""}`}
      >
        <span className="text-xs font-bold text-gray-700 uppercase tracking-wider flex items-center gap-2">
          <Icono className="w-3.5 h-3.5 text-[#B08D2A]" /> {titulo}
        </span>
        <Flecha abierta={abierta} />
      </button>
      <div className={abierta ? "" : "hidden"}>{children}</div>
    </div>
  );
}

/* ---------- El panel ---------- */

export default function PersonalizarPlantilla({
  datos,
  setDatos,
  codigoHtml,
  setCodigoHtml,
  fotos,
  video,
  archivos,
  alojarMedios,
  seccionesDelPlan,
}: {
  datos: DatosInvitacion;
  setDatos: (f: (d: DatosInvitacion) => DatosInvitacion) => void;
  codigoHtml: string;
  setCodigoHtml: (html: string) => void;
  /** Fotos del pedido sin ordenar (aquí se ordenan igual que en la vista previa). */
  fotos: FotoInvitacion[];
  video?: FotoInvitacion;
  /** id → dirección firmada de lo alojado aparte. */
  archivos: Record<string, string>;
  /**
   * Aloja aparte lo que traiga el HTML embebido (base64) y devuelve el HTML
   * ya ligero. Quien lo pasa se encarga de registrar los archivos nuevos.
   */
  alojarMedios: (html: string) => Promise<{ ok: true; html: string } | { ok: false; error: string }>;
  /** Ids de las secciones del plan que el pedido tiene (plan + cortesías). */
  seccionesDelPlan?: string[];
}) {
  const plantilla = datos.plantillaHtml;
  const convertida = esPlantillaHtml(plantilla);
  const [analisis, setAnalisis] = useState<ResultadoAnalisis | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const { abierta: tarjetaAbierta, alternar: alternarTarjeta } = usePlegable("personalizar");

  // La misma lista que usa la vista previa: así «Foto 2» es la misma foto.
  const medios = conVideoDePortada(
    ordenarFotos(fotos, datos.ordenFotos, datos.fotosOcultas),
    video,
    datos.efectos?.videoPortada !== false
  );

  const poner = (f: (p: PlantillaHtml) => PlantillaHtml) =>
    setDatos((d) => (d.plantillaHtml ? { ...d, plantillaHtml: f(d.plantillaHtml) } : d));

  const fijar = (id: string, valor: string) =>
    poner((p) => ({ ...p, valores: { ...p.valores, [id]: valor } }));

  const restablecer = (id: string) =>
    poner((p) => ({ ...p, valores: Object.fromEntries(Object.entries(p.valores).filter(([k]) => k !== id)) }));

  /* ---- Convertir ---- */

  const analizarCodigo = async () => {
    setError("");
    setTrabajando(true);
    try {
      // Lo pegado con imágenes dentro (base64) se aloja antes: si no, esas
      // imágenes no aparecerían como imágenes cambiables.
      const r = await alojarMedios(codigoHtml);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      if (r.html !== codigoHtml) setCodigoHtml(r.html);
      setAnalisis(analizar(r.html, { datos }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo analizar el código.");
    } finally {
      setTrabajando(false);
    }
  };

  const convertir = () => {
    if (!analisis) return;
    setCodigoHtml(analisis.html);
    setDatos((d) => ({ ...d, plantillaHtml: { campos: analisis.campos, valores: {} } }));
    setAnalisis(null);
  };

  /**
   * El código ya no trae los marcadores de la plantilla (se pegó de nuevo encima): se vuelven a
   * detectar sobre el código actual y se conservan los valores de los campos que siguen siendo los mismos.
   */
  const reconvertir = async () => {
    setError("");
    setTrabajando(true);
    try {
      const r = await alojarMedios(codigoHtml);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      const a = analizar(r.html, { datos });
      if (a.campos.length === 0) {
        setError("No se encontró nada que se pueda convertir en este código.");
        return;
      }
      setCodigoHtml(a.html);
      setDatos((d) => ({
        ...d,
        plantillaHtml: { campos: a.campos, valores: valoresConservables(d.plantillaHtml, a.campos) },
      }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo volver a convertir el código.");
    } finally {
      setTrabajando(false);
    }
  };

  const volverACodigo = () => {
    if (!plantilla) return;
    if (!window.confirm(
      "Esto fija los valores actuales dentro del código y deja de ser una plantilla editable: " +
      "ya no verás el formulario. Puedes volver a convertirlo después. ¿Continuar?"
    )) return;
    setCodigoHtml(aplicarCampos(codigoHtml, plantilla, datos));
    setDatos((d) => ({ ...d, plantillaHtml: undefined }));
  };

  const restablecerTodo = () => {
    if (!window.confirm("Se descartan todos los cambios y vuelve el diseño original. ¿Continuar?")) return;
    poner((p) => ({ ...p, valores: {} }));
  };

  /* ---- Subir una imagen para un campo ---- */

  const subirImagen = async (archivo: File): Promise<string | { error: string }> => {
    if (!archivo.type.startsWith("image/") || archivo.type.includes("svg")) {
      return { error: "Solo imágenes (PNG, JPG, WebP, GIF o AVIF). Un SVG es código y no se aloja." };
    }
    const dataUri = await leerComoDataUri(archivo);
    // El mismo camino que al pegar el código: sube directo al almacenamiento.
    const r = await alojarMedios(`<img src="${dataUri}">`);
    if (!r.ok) return { error: r.error };
    const marcador = /\{\{MEDIO_[0-9A-F]{16}\}\}/.exec(r.html);
    return marcador
      ? marcador[0]
      : { error: "La imagen es demasiado pequeña (menos de 6 KB) para alojarla. Usa una más grande o pega su dirección completa." };
  };

  /* ---------- Sin convertir ---------- */

  if (!convertida) {
    return (
      <section className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm">
        <h2 className="font-serif text-lg text-gray-900 flex items-center gap-2">
          <Wand2 className="w-4 h-4 text-[#D4AF37]" /> Plantilla editable
        </h2>
        <p className="text-[11px] text-gray-400 mt-0.5">
          Convierte este código en una plantilla: cambia colores, tipografías, textos, imágenes y
          enlaces desde un formulario, sin tocar el HTML.
        </p>

        {!analisis ? (
          <div className="mt-4">
            <button
              type="button"
              onClick={() => void analizarCodigo()}
              disabled={trabajando || !codigoHtml.trim()}
              className="inline-flex items-center gap-2 bg-[#0D0D0F] text-white text-xs font-semibold px-5 py-2.5 rounded-xl hover:bg-black transition-colors disabled:opacity-50"
            >
              {trabajando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4 text-[#D4AF37]" />}
              Analizar el código
            </button>
            {!codigoHtml.trim() && (
              <p className="text-[11px] text-gray-400 mt-2">Pega primero el HTML en la tarjeta de arriba.</p>
            )}
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <p className="text-sm text-gray-800 font-semibold">Esto es lo que se podrá cambiar:</p>
            <ul className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              {([
                ["color", "Colores", Palette],
                ["fuente", "Tipografías", Type],
                ["texto", "Textos", Type],
                ["imagen", "Imágenes", ImageIcon],
                ["enlace", "Enlaces", Link2],
                ["seccion", "Secciones", Layers],
              ] as const).map(([tipo, nombre, Icono]) => (
                <li key={tipo} className="flex items-center gap-2 bg-gray-50 rounded-lg px-3 py-2 text-gray-700">
                  <Icono className="w-3.5 h-3.5 text-[#B08D2A]" />
                  <span className="font-semibold">{analisis.resumen[tipo]}</span> {nombre}
                </li>
              ))}
            </ul>
            {analisis.campos.length === 0 && (
              <p className="text-xs text-amber-700 flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
                No se encontró nada que se pueda convertir en este código.
              </p>
            )}
            {analisis.resumen.recortado && (
              <p className="text-xs text-amber-700 flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
                El diseño tiene más elementos de los que se convierten (se muestran los más usados).
                El resto sigue funcionando, solo se edita en el código.
              </p>
            )}
            <p className="text-[11px] text-gray-500 leading-relaxed">
              El diseño no cambia: se conserva igual y solo se marcan estos valores. Los textos que
              coinciden con los datos del pedido (nombres, fecha, lugar) quedan atados a ellos y se
              actualizan solos. Puedes deshacerlo cuando quieras.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={convertir}
                disabled={analisis.campos.length === 0}
                className="inline-flex items-center gap-2 bg-[#D4AF37] hover:bg-[#F2D06B] text-black text-xs font-bold px-5 py-2.5 rounded-xl transition-colors disabled:opacity-50"
              >
                <Wand2 className="w-4 h-4" /> Convertir en plantilla editable
              </button>
              <button
                type="button"
                onClick={() => setAnalisis(null)}
                className="text-xs text-gray-500 hover:text-gray-900 font-medium px-3"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {error && (
          <p className="mt-3 text-xs text-red-600 flex items-start gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
            {error}
          </p>
        )}
      </section>
    );
  }

  /* ---------- Convertida: el formulario ---------- */

  const valores = plantilla.valores ?? {};
  const cambiado = (c: Campo) => valores[c.id] !== undefined;
  const de = (tipo: Campo["tipo"]) => plantilla.campos.filter((c) => c.tipo === tipo);

  const colores = de("color");
  const fuentes = de("fuente");
  const imagenes = de("imagen");
  const enlaces = de("enlace");
  const secciones = de("seccion");
  const textos = de("texto");

  const q = busqueda.trim().toLowerCase();
  const textosVisibles = q
    ? textos.filter((c) => valorDeCampo(c, valores, datos).toLowerCase().includes(q) || c.etiqueta.toLowerCase().includes(q))
    : textos;
  const gruposDeTexto = [...new Set(textosVisibles.map((c) => c.grupo))];
  const totalCambios = plantilla.campos.filter(cambiado).length;
  const marcadores = marcadoresDeCampos(codigoHtml, plantilla);
  const sinMarcadores = marcadores.total > 0 && marcadores.presentes === 0;

  return (
    <section id="tarjeta-personalizar" className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm scroll-mt-24">
      <div className={`flex flex-wrap items-start justify-between gap-3 ${tarjetaAbierta ? "mb-5" : ""}`}>
        <div>
          <button type="button" onClick={alternarTarjeta} aria-expanded={tarjetaAbierta} className="flex items-center gap-2 text-left">
            <span className="font-serif text-lg text-gray-900 flex items-center gap-2">
              <Wand2 className="w-4 h-4 text-[#D4AF37]" /> Personalizar
            </span>
            <Flecha abierta={tarjetaAbierta} />
          </button>
          <p className="text-[11px] text-gray-400 mt-0.5">
            {plantilla.campos.length} elementos editables
            {totalCambios > 0 && ` · ${totalCambios} cambiado${totalCambios === 1 ? "" : "s"}`}.
            Se guarda con «Guardar cambios».
          </p>
        </div>
        <div className="flex gap-3">
          {totalCambios > 0 && (
            <button type="button" onClick={restablecerTodo} className="text-[11px] text-gray-500 hover:text-gray-900 font-medium inline-flex items-center gap-1">
              <RotateCcw className="w-3 h-3" /> Restablecer todo
            </button>
          )}
          <button type="button" onClick={volverACodigo} className="text-[11px] text-gray-500 hover:text-red-600 font-medium">
            Volver a código fijo
          </button>
        </div>
      </div>

      <div className={tarjetaAbierta ? "" : "hidden"}>
      {sinMarcadores && (
        <div role="alert" className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4">
          <p className="text-sm font-semibold text-amber-900 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            Lo que cambies aquí NO llega a la invitación
          </p>
          <p className="text-xs text-amber-900/80 mt-1.5 leading-relaxed">
            El código de esta invitación no tiene los marcadores de la plantilla (suele pasar al pegar el HTML de nuevo encima de una
            plantilla ya convertida). Por eso las fotos, textos y colores que cambies no se ven. Pulsa «Volver a convertir»: se
            detectan otra vez sobre el código actual y se conservan los cambios que sigan valiendo.
          </p>
          <button
            type="button"
            onClick={() => void reconvertir()}
            disabled={trabajando}
            className="mt-3 inline-flex items-center gap-2 bg-[#D4AF37] hover:bg-[#F2D06B] text-black text-xs font-bold px-4 py-2 rounded-xl transition-colors disabled:opacity-50"
          >
            {trabajando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
            Volver a convertir
          </button>
          {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
        </div>
      )}
      {!sinMarcadores && marcadores.presentes < marcadores.total && (
        <p className="mb-5 text-[11px] text-amber-700">
          {marcadores.total - marcadores.presentes} de {marcadores.total} elementos ya no están en el código (se ignoran).
        </p>
      )}

      <div className="space-y-8">
        {colores.length > 0 && (
          <Bloque titulo="Colores" Icono={Palette}>
            <div className="grid sm:grid-cols-2 gap-x-5 gap-y-4">
              {colores.map((c) => (
                <div key={c.id}>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-semibold text-gray-600">
                      {c.etiqueta}
                      {cambiado(c) && <span className="ml-1.5 inline-block w-1.5 h-1.5 rounded-full bg-[#D4AF37] align-middle" />}
                    </span>
                    <Restablecer visible={cambiado(c)} onClick={() => restablecer(c.id)} />
                  </div>
                  <CampoColor campo={c} valor={valorDeCampo(c, valores, datos)} alCambiar={(v) => fijar(c.id, v)} />
                </div>
              ))}
            </div>
          </Bloque>
        )}

        {fuentes.length > 0 && (
          <Bloque titulo="Tipografías" Icono={Type}>
            <div className="grid sm:grid-cols-2 gap-x-5 gap-y-4">
              {fuentes.map((c) => (
                <div key={c.id}>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-semibold text-gray-600">{c.etiqueta}</span>
                    <Restablecer visible={cambiado(c)} onClick={() => restablecer(c.id)} />
                  </div>
                  <select
                    value={valorDeCampo(c, valores, datos)}
                    onChange={(e) => fijar(c.id, e.target.value)}
                    className={input}
                    style={{ fontFamily: `'${valorDeCampo(c, valores, datos)}', serif` }}
                  >
                    <option value={c.defecto}>{c.defecto} (original)</option>
                    {FUENTES_DISPONIBLES.filter((f) => f.nombre !== c.defecto).map((f) => (
                      <option key={f.nombre} value={f.nombre}>{f.nombre}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </Bloque>
        )}

        {secciones.length > 0 && (
          <Bloque titulo="Secciones" Icono={Layers}>
            <p className="text-[11px] text-gray-500 mb-3 leading-relaxed">
              Cada parte del diseño puede ligarse a una sección del plan: si el plan del pedido no la incluye
              (ni se le dio como cortesía), esa parte se oculta sola. Sin ligar, siempre se ve.
            </p>
            <div className="space-y-2">
              {secciones.map((c) => {
                const visible = valorDeCampo(c, valores, datos) !== "0";
                const fueraDelPlan = !!c.seccion && !!seccionesDelPlan && !seccionesDelPlan.includes(c.seccion);
                return (
                  <div key={c.id} className="bg-gray-50 rounded-lg px-3 py-2.5 space-y-2">
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={visible}
                        onChange={(e) => fijar(c.id, e.target.checked ? "1" : "0")}
                        className="w-4 h-4 accent-[#D4AF37]"
                      />
                      <span className="text-sm text-gray-800">{c.etiqueta}</span>
                      <span className="ml-auto text-[10px] text-gray-400">
                        {fueraDelPlan ? "Oculta por el plan" : visible ? "Visible" : "Oculta"}
                      </span>
                    </label>
                    <label className="flex items-center gap-2 text-[11px] text-gray-500">
                      Sección del plan:
                      <select
                        value={c.seccion ?? ""}
                        onChange={(e) =>
                          poner((p) => ({
                            ...p,
                            campos: p.campos.map((x) =>
                              x.id === c.id
                                ? { ...x, seccion: (e.target.value || undefined) as Campo["seccion"] }
                                : x
                            ),
                          }))
                        }
                        className="bg-white border border-gray-200 rounded px-1.5 py-1 text-[11px] text-gray-700"
                      >
                        <option value="">— ninguna (siempre se ve)</option>
                        {SECCIONES_CONMUTABLES.map((sec) => (
                          <option key={sec.id} value={sec.id}>{sec.nombre}</option>
                        ))}
                      </select>
                    </label>
                    {fueraDelPlan && (
                      <p className="text-[10px] text-amber-700">
                        El plan de este pedido no incluye «{seccionPorId(c.seccion!)?.nombre}». Habilítala como
                        cortesía en «Secciones del plan» para que se vea.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </Bloque>
        )}

        {imagenes.length > 0 && (
          <Bloque titulo="Imágenes" Icono={ImageIcon}>
            <div className="space-y-5">
              {imagenes.map((c) => (
                <div key={c.id}>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-semibold text-gray-600">
                      {c.etiqueta}
                      {cambiado(c) && <span className="ml-1.5 inline-block w-1.5 h-1.5 rounded-full bg-[#D4AF37] align-middle" />}
                    </span>
                    <Restablecer visible={cambiado(c)} onClick={() => restablecer(c.id)} />
                  </div>
                  <CampoImagen
                    campo={c}
                    valor={valorDeCampo(c, valores, datos)}
                    medios={medios}
                    archivos={archivos}
                    alCambiar={(v) => fijar(c.id, v)}
                    alSubir={subirImagen}
                  />
                </div>
              ))}
            </div>
          </Bloque>
        )}

        {enlaces.length > 0 && (
          <Bloque titulo="Enlaces" Icono={Link2}>
            <div className="space-y-4">
              {enlaces.map((c) => (
                <div key={c.id}>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-semibold text-gray-600">{c.etiqueta}</span>
                    <Restablecer visible={cambiado(c)} onClick={() => restablecer(c.id)} />
                  </div>
                  <CampoTexto valor={valorDeCampo(c, valores, datos)} alCambiar={(v) => fijar(c.id, v)} largo={false} />
                  <p className="text-[10px] text-gray-400 mt-1">Empieza con https://, tel: o mailto:</p>
                </div>
              ))}
            </div>
          </Bloque>
        )}

        {textos.length > 0 && (
          <Bloque titulo="Textos y datos personales" Icono={Type}>
            <div className="relative mb-4">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar un texto"
                className={`${input} pl-9`}
              />
            </div>
            <div className="space-y-3">
              {gruposDeTexto.map((grupo, gi) => (
                <details key={grupo} open={gi === 0 || !!q} className="group border border-gray-100 rounded-xl">
                  <summary className="cursor-pointer list-none px-4 py-3 text-xs font-semibold text-gray-700 flex items-center justify-between">
                    {grupo}
                    <span className="text-[10px] font-normal text-gray-400">
                      {textosVisibles.filter((c) => c.grupo === grupo).length} textos
                    </span>
                  </summary>
                  <div className="px-4 pb-4 space-y-4">
                    {textosVisibles.filter((c) => c.grupo === grupo).map((c) => {
                      const vinculado = !!c.vinculo;
                      const actual = valorDeCampo(c, valores, datos);
                      return (
                        <div key={c.id}>
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <span className="text-[11px] font-semibold text-gray-500">
                              {c.etiqueta}
                              {cambiado(c) && <span className="ml-1.5 inline-block w-1.5 h-1.5 rounded-full bg-[#D4AF37] align-middle" />}
                            </span>
                            <div className="flex items-center gap-3">
                              <Restablecer visible={cambiado(c)} onClick={() => restablecer(c.id)} />
                              {vinculado && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    poner((p) => ({
                                      ...p,
                                      campos: p.campos.map((x) => (x.id === c.id ? { ...x, vinculo: undefined } : x)),
                                      valores: { ...p.valores, [c.id]: actual },
                                    }))
                                  }
                                  className="text-[10px] text-gray-400 hover:text-gray-800 inline-flex items-center gap-1"
                                >
                                  <Unlink className="w-3 h-3" /> Desvincular
                                </button>
                              )}
                            </div>
                          </div>
                          <CampoTexto
                            valor={actual}
                            alCambiar={(v) => fijar(c.id, v)}
                            largo={actual.length > 80 || actual.includes("\n")}
                            deshabilitado={vinculado}
                          />
                          {vinculado ? (
                            <p className="text-[10px] text-[#B08D2A] mt-1">
                              Del pedido: {VINCULOS.find((v) => v.id === c.vinculo)?.etiqueta}. Cámbialo en su tarjeta y se actualiza aquí.
                            </p>
                          ) : (
                            <label className="text-[10px] text-gray-400 mt-1 flex items-center gap-1.5">
                              Atar a un dato del pedido:
                              <select
                                value=""
                                onChange={(e) => {
                                  const v = e.target.value;
                                  if (!v) return;
                                  poner((p) => ({
                                    ...p,
                                    campos: p.campos.map((x) => (x.id === c.id ? { ...x, vinculo: v } : x)),
                                    valores: Object.fromEntries(Object.entries(p.valores).filter(([k]) => k !== c.id)),
                                  }));
                                }}
                                className="bg-white border border-gray-200 rounded px-1.5 py-0.5 text-[10px] text-gray-600"
                              >
                                <option value="">—</option>
                                {VINCULOS.map((v) => (
                                  <option key={v.id} value={v.id}>{v.etiqueta}</option>
                                ))}
                              </select>
                            </label>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </details>
              ))}
              {gruposDeTexto.length === 0 && <p className="text-xs text-gray-400">Ningún texto coincide.</p>}
            </div>
          </Bloque>
        )}
      </div>
      </div>
    </section>
  );
}
