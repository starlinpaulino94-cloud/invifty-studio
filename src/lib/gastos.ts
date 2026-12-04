import { CANALES, esCanal, slugDeCampana, type Canal } from "./canales";

/**
 * GASTOS POR CANAL — reglas de validación y prorrateo
 * ====================================================
 * Un gasto es «cuánto costó traer clientes por un canal en un periodo».
 * Funciones puras, para que la pantalla, la importación de CSV y los reportes
 * apliquen exactamente las mismas reglas (tarjeta 0.3):
 *   · el monto es positivo y el periodo no está invertido (la base también lo exige);
 *   · en dólares se guarda la tasa usada y el valor en pesos se calcula UNA vez;
 *   · la campaña se escribe siempre igual que en los enlaces de campaña
 *     («Bodas Dic» → «bodas-dic»), para que gasto y clientes se crucen.
 */

export const MONEDAS = ["DOP", "USD"] as const;
export type Moneda = (typeof MONEDAS)[number];

/** Canales que pueden tener gasto: todos menos «sin clasificar». */
export const CANALES_CON_GASTO: readonly Canal[] = CANALES.filter((c) => c !== "sin_clasificar");

const MAX_MONTO = 100_000_000;
const MAX_TASA = 10_000;
const MAX_DIAS = 366;
const DIA_MS = 86_400_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface GastoValidado {
  canal: Canal;
  agenciaId: string | null;
  plataforma: string | null;
  campana: string | null;
  desde: string;
  hasta: string;
  monto: number;
  moneda: Moneda;
  tasaCambio: number | null;
  /** El gasto en pesos, ya convertido. */
  montoDop: number;
  nota: string | null;
}

export type ResultadoGasto = { ok: true; gasto: GastoValidado } | { ok: false; error: string };

export const redondear = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

/** AAAA-MM-DD → milisegundos UTC; null si no es una fecha de verdad (30 de febrero…). */
export function fechaIso(v: unknown): number | null {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const ms = Date.parse(`${v}T00:00:00Z`);
  if (!Number.isFinite(ms)) return null;
  // Date.parse acepta 2026-02-30 en algunos motores: se comprueba de vuelta.
  return new Date(ms).toISOString().slice(0, 10) === v ? ms : null;
}

const texto = (v: unknown, max: number): string | null => {
  if (typeof v !== "string") return null;
  const t = v.replace(/\s+/g, " ").trim().slice(0, max);
  return t || null;
};

export function validarGasto(e: unknown): ResultadoGasto {
  if (!e || typeof e !== "object" || Array.isArray(e)) return { ok: false, error: "Datos inválidos." };
  const b = e as Record<string, unknown>;

  if (!esCanal(b.canal) || b.canal === "sin_clasificar") return { ok: false, error: "Elige el canal del gasto." };
  const canal = b.canal;

  let agenciaId: string | null = null;
  if (canal === "agencia") {
    if (typeof b.agenciaId !== "string" || !UUID.test(b.agenciaId)) return { ok: false, error: "Elige la agencia." };
    agenciaId = b.agenciaId;
  }

  const desdeMs = fechaIso(b.desde);
  const hastaMs = fechaIso(b.hasta);
  if (desdeMs === null || hastaMs === null) return { ok: false, error: "Las fechas del periodo no son válidas." };
  if (hastaMs < desdeMs) return { ok: false, error: "El periodo está al revés: «hasta» es antes que «desde»." };
  if ((hastaMs - desdeMs) / DIA_MS + 1 > MAX_DIAS) return { ok: false, error: "Un gasto no puede cubrir más de un año." };

  const monto = typeof b.monto === "number" ? b.monto : Number(b.monto);
  if (!Number.isFinite(monto) || monto <= 0) return { ok: false, error: "El monto debe ser mayor que cero." };
  if (monto > MAX_MONTO) return { ok: false, error: "Ese monto es demasiado grande. Revísalo." };

  const moneda = b.moneda === "USD" ? "USD" : b.moneda === "DOP" || b.moneda === undefined || b.moneda === "" ? "DOP" : null;
  if (!moneda) return { ok: false, error: "La moneda debe ser pesos (DOP) o dólares (USD)." };

  let tasaCambio: number | null = null;
  if (moneda === "USD") {
    const t = typeof b.tasaCambio === "number" ? b.tasaCambio : Number(b.tasaCambio);
    if (!Number.isFinite(t) || t <= 0 || t > MAX_TASA) {
      return { ok: false, error: "En dólares hay que escribir la tasa de cambio (pesos por dólar) que usaste." };
    }
    tasaCambio = t;
  }

  const montoRedondeado = redondear(monto);
  return {
    ok: true,
    gasto: {
      canal,
      agenciaId,
      plataforma: texto(typeof b.plataforma === "string" ? b.plataforma.toLowerCase() : null, 40),
      campana: texto(slugDeCampana(b.campana), 120),
      desde: b.desde as string,
      hasta: b.hasta as string,
      monto: montoRedondeado,
      moneda,
      tasaCambio,
      montoDop: moneda === "USD" ? redondear(montoRedondeado * (tasaCambio as number)) : montoRedondeado,
      nota: texto(b.nota, 300),
    },
  };
}

/**
 * La parte de un gasto que cae dentro de un periodo [desde, hasta). Un gasto
 * de 30 días cuenta 1/30 por día: así «gasto de diciembre» no depende de que
 * alguien lo haya cargado partido por mes.
 */
export function gastoEnPeriodo(
  g: { desde: string; hasta: string; montoDop: number },
  periodo: { desde: Date; hasta: Date }
): number {
  const g0 = fechaIso(g.desde);
  const g1 = fechaIso(g.hasta);
  if (g0 === null || g1 === null || g1 < g0) return 0;
  const dias = Math.round((g1 - g0) / DIA_MS) + 1;
  // El gasto cubre desde el inicio del día g0 hasta el final del día g1.
  const inicio = Math.max(g0, periodo.desde.getTime());
  const fin = Math.min(g1 + DIA_MS, periodo.hasta.getTime());
  if (fin <= inicio) return 0;
  const diasDentro = (fin - inicio) / DIA_MS;
  return redondear((g.montoDop * Math.min(diasDentro, dias)) / dias);
}
