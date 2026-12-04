import { fechaIso } from "./gastos";

/**
 * PERIODOS DE LOS REPORTES
 * =========================
 * «Este mes», «últimos 7 días», un rango libre… y, para cada uno, el periodo
 * anterior de la MISMA duración con que se compara. Todo en días UTC, igual que
 * /panel/metricas y el cuadre: así los números de las dos pantallas son
 * comparables. Los periodos son [desde, hasta): `hasta` no entra.
 *
 * Puras: reciben «ahora» en vez de leer el reloj, para poder probarlas.
 */

export const PERIODOS = ["hoy", "7d", "mes", "mes_anterior", "trimestre", "anio", "rango"] as const;
export type PeriodoId = (typeof PERIODOS)[number];

export const NOMBRE_PERIODO: Record<PeriodoId, string> = {
  hoy: "Hoy",
  "7d": "7 días",
  mes: "Este mes",
  mes_anterior: "Mes anterior",
  trimestre: "Trimestre",
  anio: "Este año",
  rango: "Rango",
};

export interface Periodo {
  id: PeriodoId;
  desde: Date;
  hasta: Date;
}

const DIA = 86_400_000;
const MAX_DIAS_RANGO = 731; // dos años: lo que los reportes pueden leer con holgura

const inicioDeDia = (ms: number) => Math.floor(ms / DIA) * DIA;

export function esPeriodo(v: unknown): v is PeriodoId {
  return typeof v === "string" && (PERIODOS as readonly string[]).includes(v);
}

/**
 * Resuelve un periodo a partir de lo que llega en la URL. Lo desconocido o
 * roto cae en «este mes»: un reporte nunca se rompe por un parámetro raro.
 * `rango` usa fechas AAAA-MM-DD inclusivas.
 */
export function resolverPeriodo(
  id: unknown,
  ahoraMs: number,
  rango?: { desde?: string | null; hasta?: string | null }
): Periodo {
  const hoy = inicioDeDia(ahoraMs);
  const manana = hoy + DIA;
  const ahora = new Date(ahoraMs);
  const anio = ahora.getUTCFullYear();
  const mes = ahora.getUTCMonth();
  const p = (pid: PeriodoId, desde: number, hasta: number): Periodo => ({ id: pid, desde: new Date(desde), hasta: new Date(hasta) });

  switch (esPeriodo(id) ? id : "mes") {
    case "hoy":
      return p("hoy", hoy, manana);
    case "7d":
      return p("7d", hoy - 6 * DIA, manana);
    case "mes_anterior":
      return p("mes_anterior", Date.UTC(anio, mes - 1, 1), Date.UTC(anio, mes, 1));
    case "trimestre":
      return p("trimestre", Date.UTC(anio, Math.floor(mes / 3) * 3, 1), manana);
    case "anio":
      return p("anio", Date.UTC(anio, 0, 1), manana);
    case "rango": {
      const d = fechaIso(rango?.desde ?? null);
      const h = fechaIso(rango?.hasta ?? null);
      if (d !== null && h !== null && h >= d && (h - d) / DIA + 1 <= MAX_DIAS_RANGO) return p("rango", d, h + DIA);
      return p("mes", Date.UTC(anio, mes, 1), manana);
    }
    default:
      return p("mes", Date.UTC(anio, mes, 1), manana);
  }
}

/** El periodo de la misma duración que termina donde empieza este. */
export function periodoAnterior(periodo: Periodo): Periodo {
  const largo = periodo.hasta.getTime() - periodo.desde.getTime();
  return { id: periodo.id, desde: new Date(periodo.desde.getTime() - largo), hasta: new Date(periodo.desde.getTime()) };
}

/** Variación porcentual (un decimal). null si no hay base para comparar (periodo anterior en cero). */
export function variacion(actual: number, previo: number): number | null {
  if (!Number.isFinite(actual) || !Number.isFinite(previo) || previo === 0) return null;
  return Math.round(((actual - previo) / Math.abs(previo)) * 1000) / 10;
}

/** «1 dic → 31 dic 2026», para titulares. Inclusivo en `hasta`. */
export function describirPeriodo(p: Periodo): string {
  const fin = new Date(p.hasta.getTime() - 1);
  const f = (d: Date) => d.toLocaleDateString("es-DO", { day: "numeric", month: "short", timeZone: "UTC" });
  const mismoAnio = p.desde.getUTCFullYear() === fin.getUTCFullYear();
  const a = fin.toLocaleDateString("es-DO", { year: "numeric", timeZone: "UTC" });
  return p.hasta.getTime() - p.desde.getTime() <= DIA ? `${f(p.desde)} ${a}` : `${f(p.desde)}${mismoAnio ? "" : " " + p.desde.getUTCFullYear()} → ${f(fin)} ${a}`;
}
