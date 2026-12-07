import { personasDeHogar, type HogarAsignable } from "./mesas";
import { personasDeInvitado, type InvitadoCompleto, type RespuestaDeInvitado } from "./invitados";

/**
 * EL PLANO DE MESAS — mesas numeradas con sus invitados
 * ======================================================
 * Cada mesa tiene un NÚMERO (Mesa 1, 2, 3…) y, si se quiere, un nombre («Mesa de los novios»). Se sientan
 *  · HOGARES completos (las familias juntas: hogares.mesa_id), y
 *  · invitados SUELTOS (invitados.mesa_id). Un invitado que pertenece a un hogar se sienta con su hogar.
 * La ocupación cuenta personas de verdad: las confirmadas si ya respondieron (0 si no vienen) y, si no han
 * respondido, su reserva (cupo del hogar o personas de la fila): mejor sobrar silla que faltar.
 */

export interface MesaNumerada {
  id: string;
  numero: number | null;
  nombre: string;
  capacidad: number;
}

/** «Mesa 1» o «Mesa 1 · Los novios» (si el nombre no es el genérico). */
export function etiquetaDeMesa(m: Pick<MesaNumerada, "numero" | "nombre">): string {
  const generico = m.numero !== null && m.nombre.trim().toLowerCase() === `mesa ${m.numero}`;
  if (m.numero === null) return m.nombre;
  return generico || !m.nombre.trim() ? `Mesa ${m.numero}` : `Mesa ${m.numero} · ${m.nombre}`;
}

/** El número más bajo que no esté usado (así, al borrar la 3 y crear otra, vuelve a ser la 3). */
export function siguienteNumeroDeMesa(numeros: (number | null | undefined)[]): number {
  const usados = new Set(numeros.filter((n): n is number => Number.isInteger(n)));
  let n = 1;
  while (usados.has(n)) n++;
  return n;
}

/** Las mesas en orden: por número; las que no tienen, al final por nombre. */
export function ordenarMesas<T extends Pick<MesaNumerada, "numero" | "nombre">>(mesas: T[]): T[] {
  return [...mesas].sort((a, b) => {
    if (a.numero !== null && b.numero !== null) return a.numero - b.numero;
    if (a.numero !== null) return -1;
    if (b.numero !== null) return 1;
    return a.nombre.localeCompare(b.nombre, "es");
  });
}

export interface MesaConGente extends MesaNumerada {
  hogares: HogarAsignable[];
  invitados: InvitadoCompleto[];
  /** Personas sentadas (confirmadas + reservas). */
  personas: number;
  libres: number;
  sobrecupo: boolean;
}

export interface PlanoDeMesas {
  mesas: MesaConGente[];
  hogaresSinMesa: HogarAsignable[];
  /** Invitados sueltos (sin hogar) que todavía no tienen mesa. Los que no vienen no cuentan: no necesitan silla. */
  invitadosSinMesa: InvitadoCompleto[];
  totales: { capacidad: number; sentadas: number; porSentar: number };
}

export function planoDeMesas(e: {
  mesas: MesaNumerada[];
  hogares: HogarAsignable[];
  invitados: InvitadoCompleto[];
  confirmadosPorHogar: Record<string, number>;
  respondieron: Set<string>;
  respuestas: Map<string, RespuestaDeInvitado>;
}): PlanoDeMesas {
  const sueltos = e.invitados.filter((i) => !i.hogar_id);
  const idsDeMesas = new Set(e.mesas.map((m) => m.id));
  const personasDe = (i: InvitadoCompleto) => personasDeInvitado(i, e.respuestas.get(i.nombre_normalizado));

  const mesas = ordenarMesas(e.mesas).map((mesa) => {
    const hogares = e.hogares.filter((h) => h.mesa_id === mesa.id);
    const invitados = sueltos.filter((i) => i.mesa_id === mesa.id);
    const personas =
      hogares.reduce((s, h) => s + personasDeHogar(h, e.confirmadosPorHogar, e.respondieron), 0) +
      invitados.reduce((s, i) => s + personasDe(i), 0);
    return { ...mesa, hogares, invitados, personas, libres: Math.max(0, mesa.capacidad - personas), sobrecupo: personas > mesa.capacidad };
  });

  const hogaresSinMesa = e.hogares.filter((h) => !h.mesa_id || !idsDeMesas.has(h.mesa_id));
  const invitadosSinMesa = sueltos.filter((i) => (!i.mesa_id || !idsDeMesas.has(i.mesa_id)) && personasDe(i) > 0);
  const sentadas = mesas.reduce((s, m) => s + m.personas, 0);
  const porSentar =
    hogaresSinMesa.reduce((s, h) => s + personasDeHogar(h, e.confirmadosPorHogar, e.respondieron), 0) +
    invitadosSinMesa.reduce((s, i) => s + personasDe(i), 0);
  return { mesas, hogaresSinMesa, invitadosSinMesa, totales: { capacidad: mesas.reduce((s, m) => s + m.capacidad, 0), sentadas, porSentar } };
}

/** El plano en texto, para mandarlo al salón por WhatsApp. Sin teléfonos ni enlaces: nombres y números. */
export function planoEnTexto(plano: PlanoDeMesas, titulo: string): string {
  const L: string[] = [`🪑 *Plano de mesas — ${titulo}*`, ""];
  for (const m of plano.mesas) {
    L.push(`*${etiquetaDeMesa(m)}* (${m.personas}/${m.capacidad})`);
    for (const h of m.hogares) L.push(`  · ${h.nombre}`);
    for (const i of m.invitados) L.push(`  · ${i.nombre}${i.personas > 1 ? ` (${i.personas})` : ""}`);
    if (m.hogares.length + m.invitados.length === 0) L.push("  · (vacía)");
    L.push("");
  }
  const sin = [...plano.hogaresSinMesa.map((h) => h.nombre), ...plano.invitadosSinMesa.map((i) => i.nombre)];
  if (sin.length) { L.push("*Sin mesa todavía:*"); for (const n of sin) L.push(`  · ${n}`); }
  return L.join("\n").trim();
}
