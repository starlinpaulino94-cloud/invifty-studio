import { normalizarNombre } from "./nombres";
import { aCsv, type ColumnaCsv } from "./exportar";

/**
 * LOS INVITADOS DEL CLIENTE — reglas puras
 * =========================================
 * Cada fila de «A quién invitaste» puede representar a una persona o a varias (Familia Pérez ×4), llevar
 * un teléfono para recordárselo por WhatsApp, una nota («sin gluten») y un grupo («Familia de la novia»).
 * Aquí viven la lectura de lo que se pega, la validación de lo que se edita, el estado de respuesta de
 * cada invitado y el CSV. Todo sin base de datos ni pantalla, para probarlo aparte.
 */

export const MAX_PERSONAS_POR_FILA = 20;
export const MAX_INVITADOS = 1000;

export interface InvitadoCompleto {
  id: string;
  nombre: string;
  nombre_normalizado: string;
  /** Cuántas personas representa esta fila (1 por defecto). */
  personas: number;
  telefono: string | null;
  nota: string | null;
  grupo: string | null;
  /** Mesa de un invitado SUELTO. Si tiene hogar, se sienta con su hogar. */
  mesa_id: string | null;
  hogar_id: string | null;
}

/** Lo mínimo que se sabe de lo que respondió (por nombre normalizado). */
export interface RespuestaDeInvitado {
  asiste: boolean;
  cantidad: number;
}

/* ---------- Pegar una lista ---------- */

/** «Familia Pérez x4», «Juan (3)», «María +2» (= ella y 2 más). Sin sufijo: 1 persona. */
const SUFIJO = /^(.*?)\s*(?:[x×]\s*(\d{1,2})|\((\d{1,2})\)|\+\s*(\d{1,2}))\s*$/i;

export interface InvitadoLeido { nombre: string; personas: number }

export function leerInvitadosPegados(texto: string, maximo = MAX_INVITADOS): InvitadoLeido[] {
  const vistos = new Set<string>();
  const salida: InvitadoLeido[] = [];
  for (const trozo of String(texto ?? "").split(/[\n;,]+/)) {
    const linea = trozo.trim().replace(/\s+/g, " ");
    if (!linea) continue;
    let nombre = linea;
    let personas = 1;
    const m = SUFIJO.exec(linea);
    if (m && m[1].trim().length >= 2) {
      nombre = m[1].trim();
      personas = m[4] !== undefined ? Number(m[4]) + 1 : Number(m[2] ?? m[3]);
    }
    if (nombre.length < 2) continue;
    personas = Math.min(MAX_PERSONAS_POR_FILA, Math.max(1, personas));
    const clave = normalizarNombre(nombre);
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    salida.push({ nombre: nombre.slice(0, 80), personas });
    if (salida.length >= maximo) break;
  }
  return salida;
}

/* ---------- Editar un invitado ---------- */

const texto = (v: unknown, max: number): string | null => {
  if (typeof v !== "string") return null;
  const t = v.replace(/\s+/g, " ").trim().slice(0, max);
  return t === "" ? null : t;
};

/** Solo dígitos, espacios, +, - y paréntesis; hasta 30. Lo demás es ruido. */
export function limpiarTelefono(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.replace(/[^\d+()\-\s]/g, "").replace(/\s+/g, " ").trim().slice(0, 30);
  return t.replace(/\D/g, "").length >= 7 ? t : null;
}

export type CambiosDeInvitado = {
  nombre?: string;
  nombre_normalizado?: string;
  personas?: number;
  telefono?: string | null;
  nota?: string | null;
  grupo?: string | null;
};

/** Valida SOLO los campos que vienen; lo que no viene no se toca. */
export function validarCambiosDeInvitado(b: Record<string, unknown>): { ok: true; cambios: CambiosDeInvitado } | { ok: false; error: string } {
  const c: CambiosDeInvitado = {};
  if (b.nombre !== undefined) {
    const n = texto(b.nombre, 80);
    if (!n || n.length < 2) return { ok: false, error: "Escribe el nombre del invitado (mínimo 2 letras)." };
    c.nombre = n;
    c.nombre_normalizado = normalizarNombre(n);
  }
  if (b.personas !== undefined) {
    const p = Number(b.personas);
    if (!Number.isInteger(p) || p < 1 || p > MAX_PERSONAS_POR_FILA) return { ok: false, error: `Las personas deben ser un número de 1 a ${MAX_PERSONAS_POR_FILA}.` };
    c.personas = p;
  }
  if (b.telefono !== undefined) {
    const raw = typeof b.telefono === "string" ? b.telefono.trim() : "";
    const t = limpiarTelefono(b.telefono);
    if (raw !== "" && !t) return { ok: false, error: "Ese teléfono no parece válido." };
    c.telefono = t;
  }
  if (b.nota !== undefined) c.nota = texto(b.nota, 200);
  if (b.grupo !== undefined) c.grupo = texto(b.grupo, 40);
  if (Object.keys(c).length === 0) return { ok: false, error: "No hay nada que cambiar." };
  return { ok: true, cambios: c };
}

/* ---------- WhatsApp ---------- */

/** Un enlace wa.me con el mensaje ya escrito. Un número de 10 dígitos de RD (809/829/849) lleva el 1 delante. */
export function enlaceWhatsApp(telefono: string | null, mensaje: string): string | null {
  if (!telefono) return null;
  let d = telefono.replace(/\D/g, "");
  if (d.length === 10 && /^(809|829|849)/.test(d)) d = `1${d}`;
  if (d.length < 8) return null;
  return `https://wa.me/${d}?text=${encodeURIComponent(mensaje)}`;
}

/* ---------- Qué respondió cada uno ---------- */

export type EstadoDeInvitado = "viene" | "no_viene" | "sin_responder";

export function estadoDeInvitado(r: RespuestaDeInvitado | null | undefined): EstadoDeInvitado {
  if (!r) return "sin_responder";
  return r.asiste ? "viene" : "no_viene";
}

/** Cuántas sillas ocupa: lo que confirmó si respondió (0 si no viene); si no, su reserva (personas). */
export function personasDeInvitado(inv: Pick<InvitadoCompleto, "personas">, r: RespuestaDeInvitado | null | undefined): number {
  if (!r) return inv.personas;
  return r.asiste ? r.cantidad : 0;
}

export const ETIQUETA_ESTADO: Record<EstadoDeInvitado, string> = { viene: "Viene", no_viene: "No viene", sin_responder: "Sin responder" };

/* ---------- Filtrar y buscar ---------- */

export type FiltroDeInvitados = "todos" | EstadoDeInvitado | "sin_mesa";

export function filtrarInvitados<T extends InvitadoCompleto>(
  lista: T[],
  e: { filtro: FiltroDeInvitados; busqueda: string; respuestas: Map<string, RespuestaDeInvitado>; mesaDeHogar?: (hogarId: string) => string | null }
): T[] {
  const q = normalizarNombre(e.busqueda ?? "");
  return lista.filter((i) => {
    if (q && !normalizarNombre(`${i.nombre} ${i.grupo ?? ""} ${i.nota ?? ""}`).includes(q)) return false;
    if (e.filtro === "todos") return true;
    if (e.filtro === "sin_mesa") return !(i.mesa_id ?? (i.hogar_id && e.mesaDeHogar ? e.mesaDeHogar(i.hogar_id) : null));
    return estadoDeInvitado(e.respuestas.get(i.nombre_normalizado)) === e.filtro;
  });
}

/* ---------- CSV ---------- */

/** Un valor que Excel no interprete como fórmula (=, +, -, @): el nombre lo escribió una persona. */
const seguro = (v: string | null | undefined): string => (v && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v ?? "");

export interface FilaCsvInvitado {
  nombre: string; personas: number; estado: EstadoDeInvitado; confirmadas: number | null;
  mesa: string; grupo: string | null; telefono: string | null; nota: string | null;
}

export function csvDeInvitados(filas: FilaCsvInvitado[]): string {
  const columnas: ColumnaCsv<FilaCsvInvitado>[] = [
    { titulo: "Nombre", valor: (f) => seguro(f.nombre) },
    { titulo: "Personas invitadas", valor: (f) => f.personas },
    { titulo: "Respuesta", valor: (f) => ETIQUETA_ESTADO[f.estado] },
    { titulo: "Personas confirmadas", valor: (f) => f.confirmadas },
    { titulo: "Mesa", valor: (f) => seguro(f.mesa) },
    { titulo: "Grupo", valor: (f) => seguro(f.grupo) },
    { titulo: "Teléfono", valor: (f) => seguro(f.telefono) },
    { titulo: "Nota", valor: (f) => seguro(f.nota) },
  ];
  return aCsv(filas, columnas);
}
