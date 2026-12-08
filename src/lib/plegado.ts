/**
 * QUÉ TARJETAS DEL EDITOR ESTÁN PLEGADAS
 * ======================================
 * El editor de una invitación tiene muchas tarjetas (secciones del plan, personalizar, paleta, lugares…):
 * al revisar solo se necesita una o dos a la vez. Esto guarda cuáles están plegadas, en el navegador de
 * quien revisa (localStorage), para que al recargar siga todo como lo dejó.
 *
 * Es solo comodidad de pantalla: no toca datos de la invitación ni se comparte con nadie. Está aparte de
 * React y con el almacenamiento inyectable para poder probarlo (y para que un navegador sin localStorage,
 * o en modo privado, funcione igual: simplemente no recuerda nada).
 */

const LLAVE = "invifty:editor:plegadas";

export interface Almacen {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

export function crearPlegado(almacen: Almacen | null) {
  let cerradas: Set<string> | null = null;
  const registradas = new Set<string>();
  const oyentes = new Set<() => void>();

  const cargar = (): Set<string> => {
    if (cerradas) return cerradas;
    cerradas = new Set();
    try {
      const crudo = almacen?.getItem(LLAVE);
      const lista: unknown = crudo ? JSON.parse(crudo) : [];
      if (Array.isArray(lista)) for (const x of lista) if (typeof x === "string") cerradas.add(x);
    } catch {
      /* sin almacenamiento o dato dañado: todo abierto */
    }
    return cerradas;
  };

  const avisar = () => {
    try {
      almacen?.setItem(LLAVE, JSON.stringify([...cargar()]));
    } catch {
      /* no se pudo recordar: no pasa nada */
    }
    for (const o of oyentes) o();
  };

  return {
    /** ¿Está abierta? Por defecto sí. */
    estaAbierta: (clave: string) => !cargar().has(clave),
    poner(clave: string, abierta: boolean) {
      const c = cargar();
      if (abierta === !c.has(clave)) return;
      if (abierta) c.delete(clave);
      else c.add(clave);
      avisar();
    },
    alternar(clave: string) {
      this.poner(clave, !this.estaAbierta(clave));
    },
    /** Las tarjetas que hay en pantalla se anotan al montarse; «todo» actúa sobre ellas. */
    registrar(clave: string) {
      registradas.add(clave);
      for (const o of oyentes) o(); // quien cuenta las plegadas visibles tiene que enterarse
      return () => {
        registradas.delete(clave);
        for (const o of oyentes) o();
      };
    },
    cerrarTodo() {
      const c = cargar();
      for (const k of registradas) c.add(k);
      avisar();
    },
    abrirTodo() {
      const c = cargar();
      for (const k of registradas) c.delete(k);
      avisar();
    },
    /** Cuántas de las que hay en pantalla están plegadas. */
    plegadasVisibles: () => [...registradas].filter((k) => cargar().has(k)).length,
    totalVisibles: () => registradas.size,
    suscribir(oyente: () => void) {
      oyentes.add(oyente);
      return () => {
        oyentes.delete(oyente);
      };
    },
  };
}

export type Plegado = ReturnType<typeof crearPlegado>;
