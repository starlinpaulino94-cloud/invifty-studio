"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, Loader2, Maximize2, Move, X } from "lucide-react";
import {
  FORMAS_COMUNES, fraccionVisible, nombreDeRatio, ratioValido, recorteDe, salidaCompleta, salidaLlenar,
} from "@/lib/encuadre";
import { errorDeMedio } from "@/lib/codigo-medios";
import { dibujarEncuadre, lienzoComoDataUri, type FuenteDeImagen, type ModoEncuadre } from "./dibujarEncuadre";

const ANCHO_VISTA = 260;
const PASO_TECLADO = 0.05;

/**
 * VENTANA PARA ENCUADRAR UNA FOTO ANTES DE SUBIRLA
 * =================================================
 * Muestra la foto dentro de un marco con la forma EXACTA con que el diseño la
 * enseña (medida en el diseño mismo), para que se vea cómo quedará. Dos modos:
 *   · Llenar el marco: se arrastra y se acerca para elegir qué entra;
 *   · Mostrar completa: la foto entera, con un fondo difuminado de sí misma.
 * Lo que sale ya tiene la forma del marco, así que el diseño no la recorta.
 */
export default function EncuadreDeFoto({
  archivo,
  ratioDiseno,
  etiqueta,
  alAceptar,
  alCancelar,
}: {
  archivo: File;
  /** Forma (ancho / alto) que el diseño da a esta foto, si se pudo medir. */
  ratioDiseno?: number;
  /** Para el título: «Foto 3», etc. */
  etiqueta: string;
  alAceptar: (dataUri: string) => void;
  alCancelar: () => void;
}) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const [fuente, setFuente] = useState<FuenteDeImagen | null>(null);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [forma, setForma] = useState<string>(ratioValido(ratioDiseno) ? "diseno" : "2:3");
  const [modo, setModo] = useState<ModoEncuadre>("llenar");
  const [zoom, setZoom] = useState(1);
  const [cx, setCx] = useState(0.5);
  const [cy, setCy] = useState(0.4); // en vertical, las caras suelen estar arriba
  const [trabajando, setTrabajando] = useState(false);
  const [errorSalida, setErrorSalida] = useState<string | null>(null);

  const ratio = forma === "diseno" && ratioValido(ratioDiseno)
    ? ratioDiseno
    : (FORMAS_COMUNES.find((f) => f.id === forma)?.ratio ?? 2 / 3);

  const ratioInicial = useRef(ratio);

  /* ---- Cargar la foto ---- */
  useEffect(() => {
    let vigente = true;
    let bitmap: ImageBitmap | null = null;
    createImageBitmap(archivo)
      .then((b) => {
        if (!vigente) return b.close();
        bitmap = b;
        setFuente({ imagen: b, ancho: b.width, alto: b.height });
        // Si llenar el marco cortaría mucho de la foto, se empieza mostrándola completa.
        const v = fraccionVisible(b.width, b.height, ratioInicial.current);
        if (Math.min(v.ancho, v.alto) < 0.75) setModo("completa");
      })
      .catch(() => vigente && setErrorCarga("No se pudo abrir esa imagen. Prueba con un JPG o PNG."));
    return () => {
      vigente = false;
      bitmap?.close();
    };
  }, [archivo]);

  /* ---- Cerrar con Escape ---- */
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => e.key === "Escape" && !trabajando && alCancelar();
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [alCancelar, trabajando]);

  /* ---- Vista previa ---- */
  const altoVista = Math.round(ANCHO_VISTA / ratio);
  useEffect(() => {
    if (fuente && lienzo.current) dibujarEncuadre(lienzo.current, fuente, modo, ANCHO_VISTA, altoVista, zoom, cx, cy);
  }, [fuente, modo, altoVista, zoom, cx, cy]);

  /* ---- Arrastrar para mover ---- */
  const arrastre = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);

  const mover = useCallback(
    (dx: number, dy: number, base: { cx: number; cy: number }) => {
      if (!fuente) return;
      const r = recorteDe(fuente.ancho, fuente.alto, ratio, zoom, base.cx, base.cy);
      const k = ANCHO_VISTA / r.sw; // píxeles de la vista por píxel de la foto
      const libreX = fuente.ancho - r.sw;
      const libreY = fuente.alto - r.sh;
      // Arrastrar la foto a la derecha equivale a llevar la ventana a la izquierda.
      if (libreX > 0.5) setCx(Math.min(1, Math.max(0, (r.sx - dx / k) / libreX)));
      if (libreY > 0.5) setCy(Math.min(1, Math.max(0, (r.sy - dy / k) / libreY)));
    },
    [fuente, ratio, zoom]
  );

  /* ---- Aceptar ---- */
  const aceptar = async () => {
    if (!fuente) return;
    setTrabajando(true);
    setErrorSalida(null);
    try {
      const s =
        modo === "llenar"
          ? salidaLlenar(fuente.ancho, fuente.alto, ratio, zoom, cx, cy)
          : salidaCompleta(fuente.ancho, fuente.alto, ratio);
      const salida = document.createElement("canvas");
      dibujarEncuadre(salida, fuente, modo, s.w, s.h, zoom, cx, cy);
      const dataUri = await lienzoComoDataUri(salida);
      const bytes = Math.round((dataUri.length - dataUri.indexOf(",") - 1) * 0.75);
      const problema = errorDeMedio("image/jpeg", bytes);
      if (problema) throw new Error(problema);
      alAceptar(dataUri);
    } catch (e) {
      setErrorSalida(e instanceof Error ? e.message : "No se pudo preparar la foto.");
      setTrabajando(false);
    }
  };

  const visible = fuente ? fraccionVisible(fuente.ancho, fuente.alto, ratio, zoom) : null;
  const pctAncho = visible ? Math.round(visible.ancho * 100) : 100;
  const pctAlto = visible ? Math.round(visible.alto * 100) : 100;
  const seCorta = modo === "llenar" && (pctAncho < 99 || pctAlto < 99);

  const claseModo = (activo: boolean) =>
    `flex-1 inline-flex items-center justify-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg border transition-colors ${
      activo ? "bg-[#0D0D0F] text-white border-[#0D0D0F]" : "bg-white text-gray-700 border-gray-200 hover:border-gray-400"
    }`;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto" role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Encuadrar ${etiqueta}`}
        className="bg-white rounded-2xl shadow-xl w-full max-w-md p-5 my-auto"
      >
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <h3 className="font-serif text-lg text-gray-900">Encuadrar {etiqueta}</h3>
            <p className="text-[11px] text-gray-500 mt-0.5">
              Así se verá en la invitación. {ratioValido(ratioDiseno) ? `El diseño la muestra en un marco ${nombreDeRatio(ratioDiseno)}.` : "Elige la forma del marco."}
            </p>
          </div>
          <button type="button" onClick={alCancelar} disabled={trabajando} aria-label="Cancelar" className="text-gray-400 hover:text-gray-800 p-1">
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorCarga ? (
          <p role="alert" className="text-xs text-red-600 flex items-start gap-1.5 py-6">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
            {errorCarga}
          </p>
        ) : !fuente ? (
          <div className="flex items-center justify-center py-16 text-gray-400">
            <Loader2 className="w-5 h-5 animate-spin" />
          </div>
        ) : (
          <>
            <div className="flex justify-center">
              <canvas
                ref={lienzo}
                width={ANCHO_VISTA}
                height={altoVista}
                tabIndex={modo === "llenar" ? 0 : -1}
                aria-label="Vista previa. Arrastra, o usa las flechas, para mover la foto."
                style={{ width: ANCHO_VISTA, height: altoVista, touchAction: "none", cursor: modo === "llenar" ? "grab" : "default" }}
                className="rounded-xl border border-gray-200 bg-gray-100 max-w-full"
                onPointerDown={(e) => {
                  if (modo !== "llenar") return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  arrastre.current = { x: e.clientX, y: e.clientY, cx, cy };
                }}
                onPointerMove={(e) => {
                  const a = arrastre.current;
                  if (a) mover(e.clientX - a.x, e.clientY - a.y, a);
                }}
                onPointerUp={() => (arrastre.current = null)}
                onPointerCancel={() => (arrastre.current = null)}
                onKeyDown={(e) => {
                  if (modo !== "llenar") return;
                  const d: Record<string, [number, number]> = {
                    ArrowLeft: [-PASO_TECLADO, 0], ArrowRight: [PASO_TECLADO, 0],
                    ArrowUp: [0, -PASO_TECLADO], ArrowDown: [0, PASO_TECLADO],
                  };
                  const m = d[e.key];
                  if (!m) return;
                  e.preventDefault();
                  setCx((v) => Math.min(1, Math.max(0, v + m[0])));
                  setCy((v) => Math.min(1, Math.max(0, v + m[1])));
                }}
              />
            </div>

            <p className="text-[11px] text-center mt-2 min-h-[1.4em]" aria-live="polite">
              {modo === "completa" ? (
                <span className="text-emerald-700">Se ve la foto entera, sin recortar.</span>
              ) : seCorta ? (
                <span className="text-amber-700">Se ve el {pctAncho} % del ancho y el {pctAlto} % del alto de tu foto.</span>
              ) : (
                <span className="text-emerald-700">Se ve la foto entera.</span>
              )}
            </p>

            <div className="flex gap-2 mt-3">
              <button type="button" onClick={() => setModo("llenar")} aria-pressed={modo === "llenar"} className={claseModo(modo === "llenar")}>
                <Move className="w-3.5 h-3.5" /> Llenar el marco
              </button>
              <button type="button" onClick={() => setModo("completa")} aria-pressed={modo === "completa"} className={claseModo(modo === "completa")}>
                <Maximize2 className="w-3.5 h-3.5" /> Mostrar completa
              </button>
            </div>

            {modo === "llenar" && (
              <div className="mt-3">
                <label htmlFor="encuadre-zoom" className="flex items-center justify-between text-[11px] font-semibold text-gray-700 mb-1">
                  Acercar <span className="font-normal text-gray-400">{zoom.toFixed(2).replace(".", ",")}×</span>
                </label>
                <input
                  id="encuadre-zoom"
                  type="range"
                  min={1}
                  max={3}
                  step={0.01}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="w-full accent-[#D4AF37]"
                />
              </div>
            )}

            <div className="mt-3">
              <label htmlFor="encuadre-forma" className="block text-[11px] font-semibold text-gray-700 mb-1">Forma del marco</label>
              <select
                id="encuadre-forma"
                value={forma}
                onChange={(e) => setForma(e.target.value)}
                className="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-xs text-gray-900"
              >
                {ratioValido(ratioDiseno) && <option value="diseno">Como la muestra el diseño ({nombreDeRatio(ratioDiseno)})</option>}
                {FORMAS_COMUNES.map((f) => <option key={f.id} value={f.id}>{f.nombre}</option>)}
              </select>
            </div>
          </>
        )}

        {errorSalida && (
          <p role="alert" className="text-xs text-red-600 flex items-start gap-1.5 mt-3">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
            {errorSalida}
          </p>
        )}

        <div className="flex justify-end gap-2 mt-5">
          <button
            type="button"
            onClick={alCancelar}
            disabled={trabajando}
            className="text-xs font-semibold px-4 py-2.5 rounded-xl border border-gray-200 text-gray-700 hover:border-gray-400 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void aceptar()}
            disabled={!fuente || trabajando}
            className="inline-flex items-center gap-2 text-xs font-bold px-5 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#F2D06B] text-black disabled:opacity-50"
          >
            {trabajando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            Usar esta foto
          </button>
        </div>
      </div>
    </div>
  );
}
