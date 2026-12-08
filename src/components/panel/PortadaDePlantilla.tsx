"use client";

import { useEffect, useRef, useState } from "react";
import { ImageOff, Loader2 } from "lucide-react";
import { demoParaMiniatura } from "@/lib/acciones-plantillas-html";
import { htmlDeMiniatura, type DemoParaMiniatura } from "@/lib/miniatura-plantilla";

/**
 * LA PORTADA DE UNA PLANTILLA EN LA BIBLIOTECA
 * ============================================
 * El propio diseño dibujado en pequeño, para reconocerlo de un vistazo sin abrirlo. Es un iframe aislado
 * (con origen opaco: el código de la plantilla no toca nada de la página) con el tamaño de un celular,
 * encogido con `transform: scale`. No recibe clics: la tarjeta entera lleva a la plantilla.
 *
 * Cuesta: cada portada ejecuta un diseño completo. Por eso solo se carga cuando la tarjeta entra en
 * pantalla, y lo ya cargado se recuerda (si cambia `version`, se vuelve a pedir).
 */

const ANCHO = 390;
const ALTO = 700;
export const ANCHO_MINIATURA = 120;
const ESCALA = ANCHO_MINIATURA / ANCHO;

type Cargado = DemoParaMiniatura | "error";
const recordadas = new Map<string, Cargado>();
/** Lo que ya se está pidiendo: dos tarjetas (o dos montajes) de la misma plantilla no lo piden dos veces. */
const enCurso = new Map<string, Promise<Cargado>>();

export default function PortadaDePlantilla({
  id,
  version,
  nombre,
  colores = [],
  cargar,
}: {
  id: string;
  /** Cambia al editar la plantilla (p. ej. `actualizadoEn`): obliga a volver a dibujarla. */
  version: string;
  nombre: string;
  /** Colores del diseño, para el fondo mientras carga. */
  colores?: string[];
  /** Cómo traer el diseño; por defecto la acción del servidor (se cambia en las pruebas). */
  cargar?: (id: string) => Promise<DemoParaMiniatura | null>;
}) {
  const clave = `${id}@${version}`;
  const caja = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [demo, setDemo] = useState<Cargado | null>(() => recordadas.get(clave) ?? null);

  useEffect(() => {
    const el = caja.current;
    if (!el || visible) return;
    if (typeof IntersectionObserver === "undefined") {
      const t = setTimeout(() => setVisible(true), 0); // navegador sin observador: se carga y ya
      return () => clearTimeout(t);
    }
    const o = new IntersectionObserver(
      (entradas) => {
        if (entradas.some((e) => e.isIntersecting)) {
          setVisible(true);
          o.disconnect();
        }
      },
      { rootMargin: "200px" }
    );
    o.observe(el);
    return () => o.disconnect();
  }, [visible]);

  useEffect(() => {
    if (!visible || demo) return;
    let vigente = true;
    (async () => {
      let pedido = enCurso.get(clave);
      if (!pedido) {
        pedido = (async (): Promise<Cargado> => {
          try {
            if (cargar) return (await cargar(id)) ?? "error";
            const r = await demoParaMiniatura(id);
            return r.ok ? r : "error";
          } catch {
            return "error";
          }
        })();
        enCurso.set(clave, pedido);
      }
      const resultado = await pedido;
      recordadas.set(clave, resultado);
      enCurso.delete(clave);
      if (vigente) setDemo(resultado);
    })();
    return () => {
      vigente = false;
    };
  }, [visible, demo, id, clave, cargar]);

  const fondo =
    colores.length >= 2
      ? `linear-gradient(160deg, ${colores[0]}, ${colores[1]})`
      : colores[0] ?? "#f3f4f6";

  return (
    <div
      ref={caja}
      role="img"
      aria-label={`Portada de la plantilla ${nombre}`}
      className="relative shrink-0 overflow-hidden rounded-xl border border-gray-200 shadow-sm bg-gray-100"
      style={{ width: ANCHO_MINIATURA, height: Math.round(ALTO * ESCALA), background: demo && demo !== "error" ? "#fff" : fondo }}
    >
      {demo && demo !== "error" ? (
        <iframe
          title={`Portada de ${nombre}`}
          srcDoc={htmlDeMiniatura(demo)}
          // Solo ejecutar: sin origen propio, sin formularios, sin ventanas. Es un adorno de la tarjeta.
          sandbox="allow-scripts"
          tabIndex={-1}
          aria-hidden
          className="absolute left-0 top-0 border-0 pointer-events-none"
          style={{ width: ANCHO, height: ALTO, transform: `scale(${ESCALA})`, transformOrigin: "top left" }}
        />
      ) : demo === "error" ? (
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-[10px] text-white/80 text-center px-2 bg-black/20">
          <ImageOff className="w-4 h-4" aria-hidden /> Sin portada
        </span>
      ) : (
        <span className="absolute inset-0 flex items-center justify-center bg-black/10">
          <Loader2 className="w-4 h-4 text-white/80 animate-spin" aria-hidden />
        </span>
      )}
    </div>
  );
}
