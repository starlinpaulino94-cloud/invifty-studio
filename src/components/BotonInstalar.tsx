"use client";

import { useSyncExternalStore } from "react";
import { Download, Share, SquarePlus } from "lucide-react";

/**
 * «INSTALAR LA APP» — para tenerla en la pantalla de inicio del teléfono
 * =======================================================================
 *  · Android / Chrome: guarda el aviso del navegador y lo dispara con un botón.
 *  · iPhone / iPad (Safari): no existe ese botón; se explica el camino «Compartir → Añadir a pantalla de inicio».
 *  · Ya instalada (abierta desde el ícono): no se muestra nada.
 * Se calcula con useSyncExternalStore: el servidor y la primera pintura coinciden (no muestra nada) y
 * después aparece lo que corresponda, sin parpadeos ni desajustes.
 */

type Aviso = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let avisoGuardado: Aviso | null = null;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); avisoGuardado = e as Aviso; avisar(); });
  window.addEventListener("appinstalled", () => { avisoGuardado = null; avisar(); });
}

const suscribir = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f); }; };

function entorno(): "instalada" | "instalable" | "ios" | "nada" {
  const instalada = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (instalada) return "instalada";
  if (avisoGuardado) return "instalable";
  const ua = navigator.userAgent;
  const esIos = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  const esSafari = !/crios|fxios|edgios|opios/i.test(ua);
  return esIos && esSafari ? "ios" : "nada";
}

export default function BotonInstalar({ nombre, oscuro = false }: { nombre: string; oscuro?: boolean }) {
  const e = useSyncExternalStore(suscribir, entorno, () => "nada" as const);
  if (e === "instalada" || e === "nada") return null;
  const tarjeta = oscuro ? "bg-white/5 border-white/10 text-white" : "bg-white border-gray-100 text-gray-900";
  const suave = oscuro ? "text-white/60" : "text-gray-500";
  return (
    <section className={`print:hidden rounded-2xl border p-4 ${tarjeta}`} aria-label={`Instalar ${nombre}`}>
      <p className="text-sm font-semibold">📲 Ponla en tu teléfono</p>
      {e === "instalable" ? (
        <>
          <p className={`text-xs mt-1 ${suave}`}>Se abre desde su ícono, a pantalla completa, como cualquier app.</p>
          <button type="button" onClick={async () => { const a = avisoGuardado; if (!a) return; await a.prompt(); await a.userChoice; avisoGuardado = null; avisar(); }}
            className="mt-3 inline-flex items-center justify-center gap-2 w-full sm:w-auto bg-[#D4AF37] hover:bg-[#F2D06B] text-black font-semibold text-sm px-5 min-h-12 rounded-xl">
            <Download className="w-4 h-4" aria-hidden /> Instalar {nombre}
          </button>
        </>
      ) : (
        <ol className={`text-xs mt-2 space-y-1.5 ${suave}`}>
          <li className="flex items-center gap-2">1. Toca <Share className="w-4 h-4 inline" aria-label="Compartir" /> <strong>Compartir</strong> (abajo en Safari).</li>
          <li className="flex items-center gap-2">2. Elige <SquarePlus className="w-4 h-4 inline" aria-hidden /> <strong>Añadir a pantalla de inicio</strong>.</li>
          <li>3. Toca <strong>Añadir</strong>. Listo: aparece con su ícono.</li>
        </ol>
      )}
    </section>
  );
}
