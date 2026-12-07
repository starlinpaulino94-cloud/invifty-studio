import { LIMITE_PRECIO_VENTA_VECES_LISTA } from "@/config/mayorista";
import { PLANES, TIPOS_EVENTO } from "./planes";
import { decidirConsumo, esPlan, numero, redondear, PLANES_CUPO, type Saldos } from "./cupos";
import { normalizarTelefono, telefonoValido } from "./telefono";
import type { Plan, TipoEvento } from "./tipos";

/**
 * VENTAS DESDE EL PORTAL DE LA AGENCIA — reglas puras
 * ====================================================
 * Lo que la agencia puede hacer por sí sola (registrar una venta, anotar a
 * cuánto vendió, pedir cupos, apagar avisos) se valida aquí, con funciones
 * puras y probadas. Las acciones de servidor las llaman DESPUÉS de comprobar
 * quién es la agencia: la agencia nunca escribe en la base directamente.
 */

const texto = (v: unknown, max: number): string => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/* ---------- PRECIO DE VENTA ---------- */

export type ResultadoPrecioVenta =
  | { ok: true; precio: number; /** No bloquea, pero se le dice a la agencia. */ aviso: string | null }
  | { ok: false; error: string };

/**
 * El precio al que la agencia vendió. Un valor absurdo se RECHAZA (cero,
 * negativo, no numérico, o más de 100 veces el precio de lista del plan: casi
 * seguro un dedazo) y uno raro pero posible se MARCA (por debajo de lo que le
 * costó el cupo = pérdida).
 */
export function validarPrecioDeVentaAgencia(valor: unknown, plan: string, costoCupo?: number | null): ResultadoPrecioVenta {
  const n = numero(valor);
  if (n === null) return { ok: false, error: "Escribe el precio como número, por ejemplo 2500." };
  if (n <= 0) return { ok: false, error: "El precio de venta debe ser mayor que cero." };
  const lista = esPlan(plan) ? PLANES[plan as Plan].precioDOP : 0;
  const tope = lista > 0 ? lista * LIMITE_PRECIO_VENTA_VECES_LISTA : 10_000_000;
  if (n > tope) {
    return { ok: false, error: `Ese precio (RD$ ${n.toLocaleString("es-DO")}) parece un error: es más de ${LIMITE_PRECIO_VENTA_VECES_LISTA} veces el precio de lista del plan. Revísalo.` };
  }
  const precio = redondear(n);
  const aviso =
    costoCupo != null && costoCupo > 0 && precio < costoCupo
      ? `Ojo: vendiste por debajo de lo que te costó el cupo (RD$ ${costoCupo.toLocaleString("es-DO")}); lo registramos como pérdida.`
      : null;
  return { ok: true, precio, aviso };
}

/* ---------- NUEVA VENTA ---------- */

export interface VentaValidada {
  nombre: string;
  /** Normalizado, solo dígitos. */
  telefono: string;
  tipoEvento: TipoEvento;
  plan: Plan;
  plantilla: string | null;
  fechaEvento: string | null;
  precioVenta: number | null;
  aviso: string | null;
  clave: string;
}
export type ResultadoVenta = { ok: true; venta: VentaValidada } | { ok: false; error: string };

export function validarNuevaVenta(e: Record<string, unknown>): ResultadoVenta {
  const nombre = texto(e.nombre, 80);
  if (nombre.length < 2) return { ok: false, error: "Escribe el nombre de tu cliente." };
  const telefono = normalizarTelefono(texto(e.telefono, 30));
  if (!telefonoValido(telefono)) return { ok: false, error: "Revisa el WhatsApp de tu cliente: debe tener entre 10 y 15 dígitos." };
  const tipo = texto(e.tipoEvento, 30);
  if (!(tipo in TIPOS_EVENTO)) return { ok: false, error: "Elige el tipo de evento." };
  const plan = texto(e.plan, 20);
  if (!esPlan(plan)) return { ok: false, error: "Elige el plan." };

  const plantilla = texto(e.plantilla, 80) || null;
  if (plantilla && !/^[a-zA-Z0-9_-]{1,80}$/.test(plantilla)) return { ok: false, error: "Esa plantilla no es válida." };

  let fechaEvento: string | null = null;
  const f = texto(e.fechaEvento, 10);
  if (f) {
    const ms = /^\d{4}-\d{2}-\d{2}$/.test(f) ? Date.parse(`${f}T00:00:00Z`) : NaN;
    if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== f) return { ok: false, error: "La fecha del evento no es válida." };
    fechaEvento = f;
  }

  let precioVenta: number | null = null;
  let aviso: string | null = null;
  const crudo = typeof e.precioVenta === "string" ? e.precioVenta.trim() : e.precioVenta;
  if (crudo !== undefined && crudo !== null && crudo !== "") {
    const p = validarPrecioDeVentaAgencia(crudo, plan);
    if (!p.ok) return p;
    precioVenta = p.precio;
    aviso = p.aviso;
  }

  const clave = texto(e.clave, 64);
  if (!/^[a-zA-Z0-9_-]{8,64}$/.test(clave)) return { ok: false, error: "Falta la clave de la solicitud. Recarga la página e inténtalo de nuevo." };

  return { ok: true, venta: { nombre, telefono, tipoEvento: tipo as TipoEvento, plan, plantilla, fechaEvento, precioVenta, aviso, clave } };
}

/** La clave del pedido, atada a la agencia: dos agencias nunca chocan, y el doble clic no duplica. */
export const claveDeVenta = (agenciaId: string, clave: string): string => `portal:${agenciaId}:${clave}`;

/**
 * Qué planes puede vender ahora la agencia (los que tienen cupo, o crédito).
 * Una agencia de comisión no gasta cupos: puede vender de cualquier plan.
 */
export function planesParaVender(e: {
  modelo: string; saldos: Saldos; credito: { permitido: boolean; limite: number }; usaCupos: boolean;
}): { plan: Plan; puede: boolean; disponibles: number }[] {
  return PLANES_CUPO.map((plan) => {
    if (e.modelo === "comision" || !e.usaCupos) return { plan, puede: e.modelo === "comision", disponibles: e.saldos[plan] };
    const d = decidirConsumo({ plan, saldo: e.saldos[plan], credito: e.credito, netoPedido: 0, autorizacion: null });
    return { plan, puede: d.accion === "consumir", disponibles: e.saldos[plan] };
  });
}

/* ---------- SOLICITUD DE CUPOS ---------- */

export interface SolicitudValidada { plan: Plan; cantidad: number; nota: string | null }
export type ResultadoSolicitud = { ok: true; solicitud: SolicitudValidada } | { ok: false; error: string };

export function validarSolicitudCupos(e: { plan?: unknown; cantidad?: unknown; nota?: unknown }): ResultadoSolicitud {
  if (!esPlan(e.plan)) return { ok: false, error: "Elige el plan." };
  const cantidad = numero(e.cantidad);
  if (cantidad === null || !Number.isInteger(cantidad) || cantidad < 1 || cantidad > 10000) {
    return { ok: false, error: "La cantidad debe ser un número entero entre 1 y 10,000." };
  }
  return { ok: true, solicitud: { plan: e.plan, cantidad, nota: texto(e.nota, 200) || null } };
}

export const ESTADO_SOLICITUD: Record<string, { texto: string; tono: "espera" | "listo" | "cerrado" }> = {
  pendiente: { texto: "En revisión del equipo", tono: "espera" },
  aprobada: { texto: "Aprobada: tus cupos ya están sumados", tono: "listo" },
  rechazada: { texto: "No aprobada", tono: "cerrado" },
};

/** Motivo obligatorio (5+ letras) para rechazar una solicitud. */
export function validarRechazo(motivo: unknown): { ok: true; motivo: string } | { ok: false; error: string } {
  const m = texto(motivo, 300);
  return m.length >= 5 ? { ok: true, motivo: m } : { ok: false, error: "Escribe el motivo del rechazo (mínimo 5 letras): la agencia lo verá." };
}

/* ---------- AVISOS POR CORREO A LA AGENCIA ---------- */

export const TIPOS_AVISO_AGENCIA = [
  { id: "formulario_completo", nombre: "Cuando mi cliente llena su formulario" },
  { id: "publicada", nombre: "Cuando se publica una de mis invitaciones" },
  { id: "cupos_bajos", nombre: "Cuando me quedan pocos cupos de un plan" },
  { id: "regalo", nombre: "Cuando Invifty me regala invitaciones" },
] as const;
export type TipoAvisoAgencia = (typeof TIPOS_AVISO_AGENCIA)[number]["id"];

export type PreferenciasAvisos = Record<TipoAvisoAgencia, boolean>;

/** Por defecto todos encendidos; solo el booleano `false` apaga uno (nada de «0» o «no»). */
export function sanearPreferencias(crudo: unknown): PreferenciasAvisos {
  const o = crudo && typeof crudo === "object" ? (crudo as Record<string, unknown>) : {};
  const out = {} as PreferenciasAvisos;
  for (const { id } of TIPOS_AVISO_AGENCIA) out[id] = o[id] !== false;
  return out;
}

export const debeAvisar = (prefs: unknown, tipo: TipoAvisoAgencia): boolean => sanearPreferencias(prefs)[tipo];
