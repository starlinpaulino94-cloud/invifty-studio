import type { Plan } from "./tipos";

/**
 * CUPOS DE AGENCIA — reglas puras
 * ================================
 * El libro (`agencia_movimientos`) solo se agrega. Aquí viven las reglas que
 * deciden QUÉ movimiento corresponde en cada caso; la base de datos vuelve a
 * comprobar las que protegen el dinero (saldo, un cupo por pedido, solo
 * agregar). Funciones puras: la pantalla y las acciones usan las mismas.
 *
 * Decisiones (tarjeta 0.x, 2026-12-04):
 *   · el cupo se consume cuando el equipo confirma el pago y envía el formulario;
 *   · sin cupo, el pedido queda PENDIENTE DE APROBACIÓN del equipo;
 *   · se devuelve solo si el pedido se cancela antes de empezar el diseño;
 *   · cambiar de plan consume el nuevo y devuelve el anterior (la diferencia);
 *   · los cupos no caducan.
 */

export const PLANES_CUPO: readonly Plan[] = ["esencial", "popular", "premium", "luxury"];

export const esPlan = (v: unknown): v is Plan => typeof v === "string" && (PLANES_CUPO as readonly string[]).includes(v);

export type MotivoMovimiento =
  | "compra" | "consumo" | "devolucion" | "cambio_plan" | "ajuste" | "cortesia" | "anulacion_paquete";

export interface Movimiento {
  plan: Plan;
  delta: number;
  motivo: MotivoMovimiento;
  pedidoId?: string | null;
}

const MAX_CANTIDAD = 10_000;
const MAX_MONTO = 100_000_000;
export const redondear = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

const texto = (v: unknown, max: number): string | null => {
  if (typeof v !== "string") return null;
  const t = v.replace(/\s+/g, " ").trim().slice(0, max);
  return t || null;
};

/** Número de un campo de formulario: acepta «1,500.50» y rechaza lo que no es número. */
export function numero(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const limpio = v.replace(/[\s,]/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(limpio)) return null;
  const n = Number(limpio);
  return Number.isFinite(n) ? n : null;
}

/* ---------- SALDOS ---------- */

export type Saldos = Record<Plan, number>;

export const saldosVacios = (): Saldos => ({ esencial: 0, popular: 0, premium: 0, luxury: 0 });

/** Saldo por plan = suma de los movimientos. Plan desconocido o delta no numérico se ignora. */
export function saldosPorPlan(movs: Pick<Movimiento, "plan" | "delta">[]): Saldos {
  const s = saldosVacios();
  for (const m of movs) {
    if (!esPlan(m.plan) || !Number.isInteger(m.delta)) continue;
    s[m.plan] += m.delta;
  }
  return s;
}

export const totalDeSaldos = (s: Saldos): number => PLANES_CUPO.reduce((t, p) => t + s[p], 0);

/** Lo que consumió o devolvió un pedido, en neto: −1 = tiene un cupo gastado; 0 = ninguno. */
export function netoDePedido(movs: Pick<Movimiento, "delta" | "pedidoId">[], pedidoId: string): number {
  return movs.filter((m) => m.pedidoId === pedidoId).reduce((s, m) => s + m.delta, 0);
}

/* ---------- PAQUETE ---------- */

export interface PaqueteValidado {
  plan: Plan;
  cantidad: number;
  precioUnitario: number;
  total: number;
  nota: string | null;
  /** Aviso (no bloqueo): por debajo del tamaño mínimo sugerido. */
  aviso: string | null;
}

export type ResultadoPaquete = { ok: true; paquete: PaqueteValidado } | { ok: false; error: string };

export function validarPaquete(
  e: { plan?: unknown; cantidad?: unknown; precioUnitario?: unknown; nota?: unknown },
  opciones: { minimoSugerido?: number } = {}
): ResultadoPaquete {
  if (!esPlan(e.plan)) return { ok: false, error: "Elige el plan del paquete." };
  const cantidad = numero(e.cantidad);
  if (cantidad === null || !Number.isInteger(cantidad) || cantidad <= 0)
    return { ok: false, error: "La cantidad debe ser un número entero mayor que cero." };
  if (cantidad > MAX_CANTIDAD) return { ok: false, error: `La cantidad máxima por paquete es ${MAX_CANTIDAD}.` };
  const precio = numero(e.precioUnitario);
  if (precio === null || precio < 0) return { ok: false, error: "El precio por invitación debe ser un número de cero o más." };
  if (precio > MAX_MONTO) return { ok: false, error: "Ese precio no parece correcto." };
  const precioUnitario = redondear(precio);
  const total = redondear(cantidad * precioUnitario);
  if (total > MAX_MONTO) return { ok: false, error: "El total del paquete es demasiado alto; revisa cantidad y precio." };
  const minimo = opciones.minimoSugerido ?? 0;
  return {
    ok: true,
    paquete: {
      plan: e.plan,
      cantidad,
      precioUnitario,
      total,
      nota: texto(e.nota, 300),
      aviso: minimo > 0 && cantidad < minimo ? `El paquete tiene ${cantidad}; lo habitual es desde ${minimo}. Se registra igual.` : null,
    },
  };
}

/* ---------- ABONO ---------- */

export interface AbonoValidado {
  monto: number;
  metodo: string | null;
  referencia: string | null;
  fechaEfectiva: string | null;
  nota: string | null;
}
export type ResultadoAbono = { ok: true; abono: AbonoValidado } | { ok: false; error: string };

export function validarAbono(
  e: { monto?: unknown; metodo?: unknown; referencia?: unknown; fechaEfectiva?: unknown; nota?: unknown },
  hoy: string
): ResultadoAbono {
  const monto = numero(e.monto);
  if (monto === null || monto <= 0) return { ok: false, error: "El monto del abono debe ser mayor que cero." };
  if (monto > MAX_MONTO) return { ok: false, error: "Ese monto no parece correcto." };
  let fecha: string | null = null;
  if (e.fechaEfectiva !== undefined && e.fechaEfectiva !== null && e.fechaEfectiva !== "") {
    const f = String(e.fechaEfectiva);
    const ms = /^\d{4}-\d{2}-\d{2}$/.test(f) ? Date.parse(`${f}T00:00:00Z`) : NaN;
    if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== f)
      return { ok: false, error: "La fecha del abono no es válida." };
    if (f > hoy) return { ok: false, error: "La fecha del abono no puede ser futura." };
    fecha = f;
  }
  return {
    ok: true,
    abono: {
      monto: redondear(monto),
      metodo: texto(e.metodo, 40),
      referencia: texto(e.referencia, 80),
      fechaEfectiva: fecha,
      nota: texto(e.nota, 300),
    },
  };
}

/* ---------- AJUSTE MANUAL Y CORTESÍA ---------- */

export type ResultadoAjuste =
  | { ok: true; plan: Plan; delta: number; motivo: "ajuste" | "cortesia"; nota: string }
  | { ok: false; error: string };

/** Ajustes y cortesías siempre llevan un motivo escrito (queda en el libro y en la auditoría). */
export function validarAjuste(e: { plan?: unknown; delta?: unknown; tipo?: unknown; nota?: unknown }): ResultadoAjuste {
  if (!esPlan(e.plan)) return { ok: false, error: "Elige el plan." };
  const delta = numero(e.delta);
  if (delta === null || !Number.isInteger(delta) || delta === 0)
    return { ok: false, error: "La cantidad debe ser un entero distinto de cero." };
  if (Math.abs(delta) > MAX_CANTIDAD) return { ok: false, error: "La cantidad es demasiado grande." };
  const tipo = e.tipo === "cortesia" ? "cortesia" : "ajuste";
  if (tipo === "cortesia" && delta < 0) return { ok: false, error: "Una cortesía suma cupos; para restar usa un ajuste." };
  const nota = texto(e.nota, 300);
  if (!nota || nota.length < 5) return { ok: false, error: "Escribe el motivo (mínimo 5 letras): queda en el libro." };
  return { ok: true, plan: e.plan, delta, motivo: tipo, nota };
}

/* ---------- REGALAR INVITACIONES A UNA AGENCIA (CORTESÍA) ---------- */

/** Por qué se regala. La razón queda en el libro y en la auditoría; la agencia solo ve «Regalo de Invifty». */
export const RAZONES_CORTESIA = [
  { id: "trabajo", texto: "Reconocimiento por su trabajo" },
  { id: "enganche", texto: "Enganche inicial (bienvenida)" },
  { id: "compensacion", texto: "Compensación por un problema" },
  { id: "promocion", texto: "Promoción" },
  { id: "otra", texto: "Otra razón" },
] as const;
export type RazonCortesia = (typeof RAZONES_CORTESIA)[number]["id"];

/** Tope por regalo: más que esto casi seguro es un error de tecleo (y se puede dar en varios regalos). */
export const MAX_CORTESIA = 100;

export type ResultadoCortesia =
  | { ok: true; plan: Plan; delta: number; razon: RazonCortesia; nota: string }
  | { ok: false; error: string };

/**
 * Valida un regalo de invitaciones: plan, cantidad entera de 1 a MAX_CORTESIA y una razón de la lista.
 * «Otra razón» exige explicarla. El detalle (opcional en las demás) se anexa a la razón en la nota.
 */
export function validarCortesia(e: { plan?: unknown; cantidad?: unknown; razon?: unknown; detalle?: unknown }): ResultadoCortesia {
  if (!esPlan(e.plan)) return { ok: false, error: "Elige el plan de las invitaciones que regalas." };
  const cantidad = numero(e.cantidad);
  if (cantidad === null || !Number.isInteger(cantidad) || cantidad < 1) return { ok: false, error: "La cantidad debe ser un entero de 1 en adelante." };
  if (cantidad > MAX_CORTESIA) return { ok: false, error: `Máximo ${MAX_CORTESIA} invitaciones por regalo. Si necesitas más, haz varios regalos con su motivo.` };
  const razon = RAZONES_CORTESIA.find((r) => r.id === e.razon);
  if (!razon) return { ok: false, error: "Elige la razón del regalo." };
  const detalle = texto(e.detalle, 250);
  if (razon.id === "otra" && (!detalle || detalle.length < 5)) return { ok: false, error: "Explica la razón del regalo (mínimo 5 letras)." };
  return { ok: true, plan: e.plan, delta: cantidad, razon: razon.id, nota: detalle ? `${razon.texto} — ${detalle}` : razon.texto };
}

/** Cuántas invitaciones regaladas de un plan siguen sin gastar: regaladas − las ya gastadas como regalo. */
export const regalosSinGastar = (regaladas: number, gastadasComoRegalo: number): number => Math.max(0, regaladas - gastadasComoRegalo);

/**
 * Lo que le cuesta a la agencia el cupo que gasta AHORA. Los regalos se gastan PRIMERO y salen en 0:
 * si quedan regalos sin gastar del plan, el cupo es gratis para ella (su ganancia de esa venta es
 * todo lo que cobró); si no, vale lo que vale normalmente.
 */
export const costoConRegalos = (regalosPendientes: number, costoNormal: number): number => (regalosPendientes > 0 ? 0 : costoNormal);

/* ---------- CONSUMIR UN CUPO ---------- */

export interface EntradaConsumo {
  /** Plan del pedido. */
  plan: Plan;
  /** Saldo actual del plan. */
  saldo: number;
  credito: { permitido: boolean; limite: number };
  /** Neto del pedido en el libro (−1 = ya consumió). */
  netoPedido: number;
  /** Autorización explícita del equipo para dejar el saldo en negativo. */
  autorizacion: string | null;
}

export type DecisionConsumo =
  | { accion: "ya_consumido" }
  | { accion: "consumir"; autorizado: boolean }
  | { accion: "pendiente_aprobacion"; error: string };

/**
 * ¿Qué pasa al confirmar el pago y enviar el formulario de un pedido de
 * agencia? Si ya gastó su cupo no se vuelve a gastar. Con saldo, se consume.
 * Sin saldo: dentro del crédito de la agencia se consume; si no, el pedido
 * queda pendiente de aprobación hasta que el equipo lo autorice con motivo.
 */
export function decidirConsumo(e: EntradaConsumo): DecisionConsumo {
  if (e.netoPedido <= -1) return { accion: "ya_consumido" };
  if (e.saldo >= 1) return { accion: "consumir", autorizado: false };
  if (e.credito.permitido && e.saldo - 1 >= -Math.max(0, e.credito.limite)) return { accion: "consumir", autorizado: false };
  const motivo = typeof e.autorizacion === "string" ? e.autorizacion.replace(/\s+/g, " ").trim() : "";
  if (motivo.length >= 5) return { accion: "consumir", autorizado: true };
  return {
    accion: "pendiente_aprobacion",
    error: `La agencia no tiene cupos del plan ${e.plan}. El pedido queda pendiente de aprobación: autorízalo con un motivo o regístrale un paquete.`,
  };
}

/* ---------- DEVOLVER UN CUPO ---------- */

/** Estados en los que todavía no se empezó a diseñar: solo ahí se devuelve el cupo. */
export const ESTADOS_ANTES_DE_DISENAR: readonly string[] = ["nuevo", "formulario_enviado", "formulario_completado"];

export type DecisionDevolucion = { devolver: true } | { devolver: false; razon: string };

export function decidirDevolucion(e: { estadoAnterior: string; estadoNuevo: string; netoPedido: number }): DecisionDevolucion {
  if (e.estadoNuevo !== "cancelado") return { devolver: false, razon: "El pedido no se canceló." };
  if (e.netoPedido > -1) return { devolver: false, razon: "El pedido no tenía un cupo gastado." };
  if (!ESTADOS_ANTES_DE_DISENAR.includes(e.estadoAnterior))
    return { devolver: false, razon: "El diseño ya empezó: el cupo no se devuelve." };
  return { devolver: true };
}

/* ---------- CAMBIO DE PLAN ---------- */

export type DecisionCambioPlan =
  | { accion: "nada" }
  | { accion: "mover"; devolverPlan: Plan; consumirPlan: Plan };

/**
 * Si el pedido ya gastó un cupo y cambia de plan: se devuelve el cupo del plan
 * anterior y se gasta uno del nuevo (el movimiento en el libro es la diferencia
 * real entre planes). Si todavía no gastó cupo, no hay nada que mover.
 */
export function decidirCambioDePlan(e: { cupoPlan: Plan | null; planNuevo: Plan; netoPedido: number }): DecisionCambioPlan {
  if (e.netoPedido > -1 || !e.cupoPlan) return { accion: "nada" };
  if (e.cupoPlan === e.planNuevo) return { accion: "nada" };
  return { accion: "mover", devolverPlan: e.cupoPlan, consumirPlan: e.planNuevo };
}

/* ---------- CLAVES DE IDEMPOTENCIA ---------- */

/**
 * La clave identifica el HECHO, no el intento: repetir la misma acción (doble
 * clic, reintento) produce la misma clave y la base rechaza el duplicado. El
 * `n` es cuántos movimientos de ese tipo tenía ya el pedido (un pedido
 * reabierto puede volver a consumir con la clave siguiente).
 */
export const claveConsumo = (pedidoId: string, n: number): string => `consumo:${pedidoId}:${n}`;
export const claveDevolucion = (pedidoId: string, n: number): string => `devolucion:${pedidoId}:${n}`;
export const claveCambioPlan = (pedidoId: string, n: number, lado: "sale" | "entra"): string => `cambio_plan:${pedidoId}:${n}:${lado}`;

/* ---------- ESTADO DE CUENTA ---------- */

export interface EstadoDeCuenta {
  /** Lo comprado en paquetes activos. */
  comprado: number;
  /** Lo abonado (abonos no anulados). */
  abonado: number;
  /** Lo que todavía debe: comprado − abonado. Negativo = saldo a favor. */
  porPagar: number;
  /** Ya pagó más de lo que compró. */
  saldoAFavor: number;
}

export function estadoDeCuenta(
  paquetes: { cantidad: number; precioUnitario: number; estado?: string }[],
  abonos: { monto: number; anuladoEn?: string | null }[]
): EstadoDeCuenta {
  const comprado = redondear(
    paquetes.filter((p) => (p.estado ?? "activo") === "activo").reduce((s, p) => s + p.cantidad * p.precioUnitario, 0)
  );
  const abonado = redondear(abonos.filter((a) => !a.anuladoEn).reduce((s, a) => s + a.monto, 0));
  const porPagar = redondear(comprado - abonado);
  return { comprado, abonado, porPagar, saldoAFavor: porPagar < 0 ? -porPagar : 0 };
}

/**
 * ¿Se puede anular un paquete? Solo si los cupos que dio no se han gastado:
 * el saldo del plan, sin ese paquete, no puede quedar negativo.
 */
export function puedeAnularPaquete(e: { cantidad: number; saldoDelPlan: number }): { ok: true } | { ok: false; error: string } {
  if (e.saldoDelPlan - e.cantidad < 0)
    return {
      ok: false,
      error: `No se puede anular: de este paquete ya se gastaron ${e.cantidad - e.saldoDelPlan} cupos. Anula primero los pedidos o ajusta el saldo.`,
    };
  return { ok: true };
}

/** Precio de venta que declara la agencia por una invitación: vacío = sin dato; no puede ser negativo. */
export function validarPrecioVenta(v: unknown): { ok: true; precio: number | null } | { ok: false; error: string } {
  if (v === null || v === undefined || (typeof v === "string" && v.trim() === "")) return { ok: true, precio: null };
  const n = numero(v);
  if (n === null || n < 0) return { ok: false, error: "El precio de venta debe ser un número de cero o más." };
  if (n > MAX_MONTO) return { ok: false, error: "Ese precio no parece correcto." };
  return { ok: true, precio: redondear(n) };
}

/* ---------- ¿LA AGENCIA USA CUPOS? ---------- */

/**
 * «Sin libro, sin cupos»: una agencia empieza a gastar cupos cuando se le
 * registra su primer movimiento (su primer paquete o cortesía). Antes, sus
 * pedidos fluyen como siempre y NO se bloquean — así activar esta función no
 * frena a las agencias que ya vendían. Las de modelo «comisión» nunca gastan.
 */
export function usaCupos(modelo: string | null | undefined, movimientosEnLibro: number): boolean {
  return modelo !== "comision" && movimientosEnLibro > 0;
}

/**
 * Cuánto costó el cupo que se consume: el precio del ÚLTIMO paquete activo del
 * plan (el vigente para esa agencia); si nunca compró ese plan (cortesía o
 * ajuste), el precio sugerido. Queda congelado en el pedido.
 */
export function costoDeCupo(
  paquetes: { plan: string; precioUnitario: number; estado?: string; creadoEn: string }[],
  plan: Plan,
  sugerido: number
): number {
  const delPlan = paquetes
    .filter((p) => p.plan === plan && (p.estado ?? "activo") === "activo")
    .sort((a, b) => (a.creadoEn < b.creadoEn ? 1 : a.creadoEn > b.creadoEn ? -1 : 0));
  return delPlan.length > 0 ? delPlan[0].precioUnitario : sugerido;
}

/* ---------- LO QUE SE MUESTRA EN LA FICHA ---------- */

export interface DesglosePlan {
  plan: Plan;
  /** Cupos que le han entrado (compras, cortesías, ajustes), menos los paquetes anulados. */
  recibidos: number;
  /** Cupos que tiene gastados ahora mismo en pedidos (consumos − devoluciones). */
  usados: number;
  /** Lo que le queda: recibidos − usados = el saldo del libro. Negativo = debe cupos. */
  disponibles: number;
}

export function desglosePorPlan(movs: Pick<Movimiento, "plan" | "delta" | "pedidoId">[]): DesglosePlan[] {
  return PLANES_CUPO.map((plan) => {
    const delPlan = movs.filter((m) => m.plan === plan && Number.isInteger(m.delta));
    const usados = 0 - delPlan.filter((m) => m.pedidoId).reduce((s, m) => s + m.delta, 0) || 0;
    const disponibles = delPlan.reduce((s, m) => s + m.delta, 0);
    return { plan, recibidos: disponibles + usados, usados, disponibles };
  });
}

export type EstadoCupoPedido =
  | { tipo: "sin_cupos" }          // la agencia no usa cupos (comisión o sin libro): nada que mostrar
  | { tipo: "gastado"; plan: Plan; costo: number | null }
  | { tipo: "pendiente" }          // sin cupo gastado y sin saldo: espera aprobación del equipo
  | { tipo: "por_gastar" };        // todavía no llega al momento de gastarlo, pero hay saldo

export function estadoDeCupoDePedido(e: {
  usaCupos: boolean;
  cupoPlan: string | null;
  costoCupo: number | null;
  plan: string;
  estado: string;
  saldos: Saldos;
  credito: { permitido: boolean; limite: number };
}): EstadoCupoPedido {
  if (!e.usaCupos) return { tipo: "sin_cupos" };
  if (esPlan(e.cupoPlan)) return { tipo: "gastado", plan: e.cupoPlan, costo: e.costoCupo };
  if (e.estado === "cancelado" || e.estado === "vencida") return { tipo: "sin_cupos" };
  if (!esPlan(e.plan)) return { tipo: "sin_cupos" };
  const alcanza = decidirConsumo({ plan: e.plan, saldo: e.saldos[e.plan], credito: e.credito, netoPedido: 0, autorizacion: null });
  return alcanza.accion === "pendiente_aprobacion" ? { tipo: "pendiente" } : { tipo: "por_gastar" };
}

/* ---------- CUPOS BAJOS (para las alertas y el resumen semanal) ---------- */

/**
 * Saldos por agencia y plan listos para `condicionesDeCuposBajos`. Solo entran
 * las agencias activas que usan cupos y los planes que alguna vez recibieron
 * cupos (un plan que nunca compró no está «bajo», simplemente no lo vende).
 */
export function saldosParaAlertas(
  agencias: { id: string; nombre: string; activa: boolean; modelo: string }[],
  movimientos: { agencia_id: string; plan: string; delta: number }[]
): { agenciaId: string; agencia: string; plan: string; disponibles: number }[] {
  const porAgencia = new Map<string, Map<string, { saldo: number; recibio: boolean }>>();
  for (const m of movimientos) {
    if (!esPlan(m.plan) || !Number.isInteger(m.delta)) continue;
    const planes = porAgencia.get(m.agencia_id) ?? new Map();
    const fila = planes.get(m.plan) ?? { saldo: 0, recibio: false };
    fila.saldo += m.delta;
    if (m.delta > 0) fila.recibio = true;
    planes.set(m.plan, fila);
    porAgencia.set(m.agencia_id, planes);
  }
  const salida: { agenciaId: string; agencia: string; plan: string; disponibles: number }[] = [];
  for (const a of agencias) {
    if (!a.activa || !usaCupos(a.modelo, porAgencia.get(a.id)?.size ?? 0)) continue;
    for (const [plan, f] of porAgencia.get(a.id) ?? []) {
      if (f.recibio) salida.push({ agenciaId: a.id, agencia: a.nombre, plan, disponibles: f.saldo });
    }
  }
  return salida;
}

/* ---------- SALDO A UNA FECHA (reconstruir el libro) ---------- */

/**
 * Cuántos cupos tenía la agencia al final de un día: la suma del libro hasta ese
 * momento. El libro solo se agrega, así que cualquier saldo del pasado se puede
 * reconstruir; la auditoría explica el «por qué» de cada movimiento. `corte` es una
 * fecha AAAA-MM-DD (se incluye ese día entero, en UTC como todos los reportes).
 */
export function saldosAlCorte(movs: (Pick<Movimiento, "plan" | "delta"> & { creadoEn: string })[], corte: string): Saldos {
  const fin = Date.parse(`${corte}T00:00:00Z`) + 86_400_000;
  return saldosPorPlan(movs.filter((m) => Date.parse(m.creadoEn) < fin));
}
