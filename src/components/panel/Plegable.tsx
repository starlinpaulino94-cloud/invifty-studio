"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { ChevronDown, ChevronsDownUp, ChevronsUpDown } from "lucide-react";
import { crearPlegado } from "@/lib/plegado";

/**
 * Tarjetas que se pliegan y se despliegan (lib/plegado.ts). Una sola «memoria» para todo el editor,
 * en el navegador de quien revisa.
 */

let plegado: ReturnType<typeof crearPlegado> | null = null;
function almacen() {
  if (!plegado) {
    let ls: Storage | null = null;
    try {
      ls = typeof window !== "undefined" ? window.localStorage : null;
    } catch {
      ls = null;
    }
    plegado = crearPlegado(ls);
  }
  return plegado;
}

/** Abre o cierra la tarjeta `clave`, y le dice al editor si está abierta. */
export function usePlegable(clave: string) {
  const abierta = useSyncExternalStore(
    (oyente) => almacen().suscribir(oyente),
    () => almacen().estaAbierta(clave),
    () => true // en el servidor y al hidratar todo va abierto; luego se pone como lo dejó
  );
  useEffect(() => almacen().registrar(clave), [clave]);
  const alternar = useCallback(() => almacen().alternar(clave), [clave]);
  const abrir = useCallback(() => almacen().poner(clave, true), [clave]);
  return { abierta, alternar, abrir };
}

/** «Contraer todo» / «Desplegar todo» para las tarjetas que hay en pantalla. */
export function BotonesPlegarTodo() {
  const hayPlegadas = useSyncExternalStore(
    (oyente) => almacen().suscribir(oyente),
    () => almacen().plegadasVisibles() > 0,
    () => false
  );
  const clase =
    "inline-flex items-center gap-1.5 bg-white border border-gray-200 hover:border-gray-900 text-gray-700 text-xs font-semibold px-3 py-2.5 rounded-xl transition-colors";
  return (
    <div className="flex items-center gap-2">
      <button type="button" onClick={() => almacen().cerrarTodo()} className={clase} title="Pliega todas las tarjetas para ver solo sus títulos">
        <ChevronsDownUp className="w-4 h-4 text-[#D4AF37]" /> Contraer todo
      </button>
      <button
        type="button"
        onClick={() => almacen().abrirTodo()}
        disabled={!hayPlegadas}
        className={`${clase} disabled:opacity-40`}
        title="Despliega todas las tarjetas"
      >
        <ChevronsUpDown className="w-4 h-4 text-[#D4AF37]" /> Desplegar todo
      </button>
    </div>
  );
}

/** La flecha de una cabecera plegable. */
export function Flecha({ abierta }: { abierta: boolean }) {
  return <ChevronDown aria-hidden className={`w-4 h-4 shrink-0 text-gray-400 transition-transform ${abierta ? "" : "-rotate-90"}`} />;
}

/**
 * Una tarjeta completa con cabecera plegable. El cuerpo se OCULTA, no se desmonta: lo que se estaba
 * escribiendo en un campo no se pierde al plegar.
 */
export function TarjetaPlegable({
  clave, id, titulo, descripcion, children, className = "",
}: {
  clave: string;
  id?: string;
  titulo: React.ReactNode;
  descripcion?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const { abierta, alternar } = usePlegable(clave);
  return (
    <section id={id} className={`bg-white border border-gray-100 rounded-2xl p-6 shadow-sm scroll-mt-24 ${className}`}>
      <button type="button" onClick={alternar} aria-expanded={abierta} className="flex w-full items-center justify-between gap-4 text-left">
        <span className="font-serif text-lg text-gray-900 flex items-center gap-2">{titulo}</span>
        <Flecha abierta={abierta} />
      </button>
      {descripcion && abierta && <p className="text-[11px] text-gray-400 mt-0.5">{descripcion}</p>}
      <div className={abierta ? "" : "hidden"}>{children}</div>
    </section>
  );
}
