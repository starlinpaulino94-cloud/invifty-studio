import { esCanal, NOMBRE_CANAL, type Canal } from "./canales";

/**
 * EL EMBUDO POR CANAL Y AGENCIA
 * ==============================
 * Las cifras salen de la función SQL `embudo_canales(desde, hasta)`; aquí
 * viven las reglas que no deben depender de la base: pasar los números a
 * números de verdad, garantizar que las etapas sean MONÓTONAS (nunca hay más
 * pagados que pedidos ni más elecciones que plantillas vistas), y calcular las
 * conversiones sin dividir entre cero.
 *
 * Dos tramos, porque vienen de fuentes distintas:
 *   EL ESPACIO (visitas rastreadas):  visitas → vieron plantilla → eligieron
 *   LA VENTA  (pedidos y pagos):      pedidos → pagaron → formulario → entregados
 * «Pagaron» cuenta a quien tiene dinero neto en caja o ya recibió su entrega;
 * «formulario» a quien ya lo completó o pasó de esa etapa.
 *
 * Una visita no rastreada (la web, un pedido que armó el equipo, un navegador
 * sin JavaScript) NO tiene visita: por eso los dos tramos no se encadenan.
 */

export interface FilaEmbudo {
  canal: Canal;
  agenciaId: string | null;
  visitas: number;
  plantillas: number;
  elecciones: number;
  pedidos: number;
  pagados: number;
  formularios: number;
  entregados: number;
}

export type Etapa = Exclude<keyof FilaEmbudo, "canal" | "agenciaId">;

export const ETAPAS: { id: Etapa; nombre: string }[] = [
  { id: "visitas", nombre: "Visitas al espacio" },
  { id: "plantillas", nombre: "Vieron una plantilla" },
  { id: "elecciones", nombre: "Eligieron" },
  { id: "pedidos", nombre: "Pedidos" },
  { id: "pagados", nombre: "Pagaron" },
  { id: "formularios", nombre: "Formulario completo" },
  { id: "entregados", nombre: "Entregados" },
];

const entero = (v: unknown): number => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};

/** Una fila cruda de la base → una fila segura (números enteros ≥ 0, canal válido). */
export function normalizarFila(crudo: unknown): FilaEmbudo {
  const c = (crudo && typeof crudo === "object" ? crudo : {}) as Record<string, unknown>;
  return {
    canal: esCanal(c.canal) ? c.canal : "sin_clasificar",
    agenciaId: typeof c.agencia_id === "string" ? c.agencia_id : null,
    visitas: entero(c.visitas),
    plantillas: entero(c.plantillas),
    elecciones: entero(c.elecciones),
    pedidos: entero(c.pedidos),
    pagados: entero(c.pagados),
    formularios: entero(c.formularios),
    entregados: entero(c.entregados),
  };
}

/**
 * Fuerza las etapas a ser monótonas y dice QUÉ ajustó. Un ajuste no es un
 * castigo sino una pista: significa que una etapa se midió peor de lo
 * esperado (un navegador que bloqueó el conteo, una visita anterior al
 * rastreo) y conviene saberlo antes de fiarse del número.
 */
export function volverMonotona(f: FilaEmbudo): { fila: FilaEmbudo; ajustes: Etapa[] } {
  const fila = { ...f };
  const ajustes: Etapa[] = [];
  const tope = (etapa: Etapa, maximo: number) => {
    if (fila[etapa] > maximo) {
      fila[etapa] = maximo;
      ajustes.push(etapa);
    }
  };
  tope("plantillas", fila.visitas);
  tope("elecciones", fila.plantillas);
  tope("pagados", fila.pedidos);
  tope("formularios", fila.pedidos);
  tope("entregados", Math.min(fila.pagados, fila.formularios));
  return { fila, ajustes };
}

/** Porcentaje (0-100, un decimal) de `parte` sobre `todo`; null si no hay base para dividir. */
export function tasa(parte: number, todo: number): number | null {
  if (!(todo > 0)) return null;
  return Math.round((Math.min(parte, todo) / todo) * 1000) / 10;
}

export interface Conversiones {
  verPlantilla: number | null;
  elegir: number | null;
  pagar: number | null;
  completarFormulario: number | null;
  entregar: number | null;
}

export function conversiones(f: FilaEmbudo): Conversiones {
  return {
    verPlantilla: tasa(f.plantillas, f.visitas),
    elegir: tasa(f.elecciones, f.plantillas),
    pagar: tasa(f.pagados, f.pedidos),
    completarFormulario: tasa(f.formularios, f.pedidos),
    entregar: tasa(f.entregados, f.pagados),
  };
}

const vacia = (canal: Canal, agenciaId: string | null): FilaEmbudo => ({
  canal, agenciaId, visitas: 0, plantillas: 0, elecciones: 0, pedidos: 0, pagados: 0, formularios: 0, entregados: 0,
});

/** Suma filas (p. ej. todas las agencias de un canal). Sin monotonizar: se hace una vez, al final. */
export function sumar(filas: FilaEmbudo[], canal: Canal, agenciaId: string | null = null): FilaEmbudo {
  const total = vacia(canal, agenciaId);
  for (const f of filas) for (const { id } of ETAPAS) total[id] += f[id];
  return total;
}

/** Una fila por canal, sumando sus agencias, ordenada por pedidos y luego visitas. */
export function porCanal(filas: FilaEmbudo[]): FilaEmbudo[] {
  const grupos = new Map<Canal, FilaEmbudo[]>();
  for (const f of filas) grupos.set(f.canal, [...(grupos.get(f.canal) ?? []), f]);
  return [...grupos.entries()]
    .map(([canal, lista]) => volverMonotona(sumar(lista, canal)).fila)
    .sort((a, b) => b.pedidos - a.pedidos || b.visitas - a.visitas);
}

/** Una fila por agencia (solo las que tienen canal agencia con id). */
export function porAgencia(filas: FilaEmbudo[]): FilaEmbudo[] {
  const grupos = new Map<string, FilaEmbudo[]>();
  for (const f of filas) {
    if (!f.agenciaId) continue;
    grupos.set(f.agenciaId, [...(grupos.get(f.agenciaId) ?? []), f]);
  }
  return [...grupos.entries()]
    .map(([id, lista]) => volverMonotona(sumar(lista, "agencia", id)).fila)
    .sort((a, b) => b.pedidos - a.pedidos || b.visitas - a.visitas);
}

export function nombreDeCanal(c: Canal): string {
  return NOMBRE_CANAL[c];
}
