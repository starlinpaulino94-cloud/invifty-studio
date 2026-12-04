import { NOMBRE_CANAL } from "./canales";
import type { FilaGanancia } from "./ganancias";
import { variacion } from "./periodos";
import { formatoDOP } from "./planes";

/**
 * EL RESUMEN SEMANAL
 * ===================
 * El correo del lunes: cómo fue la semana por canal, comparada con la anterior.
 * Puro: recibe los números ya calculados y devuelve el texto, para poder
 * probar exactamente qué dice (y que no dice más de lo debido: ni nombres de
 * clientes ni teléfonos, solo cifras por canal).
 */

export interface EntradaResumen {
  semana: FilaGanancia[];
  anterior: FilaGanancia[];
  totalSemana: FilaGanancia;
  totalAnterior: FilaGanancia;
  agenciasInactivas: string[];
  cuposBajos: string[];
  pctSinClasificar: number;
  /** Texto del periodo, p. ej. «30 nov → 6 dic 2026». */
  periodo: string;
}

const flecha = (v: number | null) => (v === null ? "sin base de comparación" : `${v >= 0 ? "▲" : "▼"} ${Math.abs(v)} % vs la semana anterior`);

export function construirResumenSemanal(e: EntradaResumen): { titulo: string; lineas: string[] } {
  const lineas: string[] = [];
  lineas.push(`Semana ${e.periodo}.`);
  lineas.push(
    `Ingreso neto: ${formatoDOP(e.totalSemana.ingreso)} (${flecha(variacion(e.totalSemana.ingreso, e.totalAnterior.ingreso))}). ` +
      `Ganancia antes de producción: ${formatoDOP(e.totalSemana.ganancia)} (${flecha(variacion(e.totalSemana.ganancia, e.totalAnterior.ganancia))}).`
  );

  const activos = e.semana.filter((f) => f.canal !== "sin_clasificar" && (f.ingreso !== 0 || f.costo > 0));
  if (activos.length === 0) {
    lineas.push("Ningún canal tuvo movimiento esta semana.");
  } else {
    const ordenados = [...activos].sort((a, b) => b.ganancia - a.ganancia);
    const mejor = ordenados[0]!;
    const peor = ordenados[ordenados.length - 1]!;
    lineas.push(`Mejor canal: ${NOMBRE_CANAL[mejor.canal]} (ganancia ${formatoDOP(mejor.ganancia)}).`);
    if (ordenados.length > 1) lineas.push(`Canal más flojo: ${NOMBRE_CANAL[peor.canal]} (ganancia ${formatoDOP(peor.ganancia)}).`);
    for (const f of ordenados) {
      const antes = e.anterior.find((x) => x.canal === f.canal)?.ingreso ?? 0;
      lineas.push(`• ${NOMBRE_CANAL[f.canal]}: ingreso ${formatoDOP(f.ingreso)}, costo ${formatoDOP(f.costo)}, ${f.clientesNuevos} cliente${f.clientesNuevos === 1 ? "" : "s"} nuevo${f.clientesNuevos === 1 ? "" : "s"} (${flecha(variacion(f.ingreso, antes))}).`);
    }
  }

  if (e.agenciasInactivas.length > 0) {
    const lista = e.agenciasInactivas.slice(0, 5).join(", ");
    lineas.push(`Agencias sin pedidos hace más de 30 días: ${lista}${e.agenciasInactivas.length > 5 ? ` y ${e.agenciasInactivas.length - 5} más` : ""}.`);
  }
  if (e.cuposBajos.length > 0) lineas.push(`Cupos bajos: ${e.cuposBajos.slice(0, 5).join("; ")}.`);
  lineas.push(
    e.pctSinClasificar > 5
      ? `⚠ ${e.pctSinClasificar} % de los pedidos sigue sin canal (la meta es menos del 5 %).`
      : `Pedidos sin clasificar: ${e.pctSinClasificar} % (dentro de la meta).`
  );
  return { titulo: "Resumen semanal de canales", lineas };
}

/** El lunes (UTC) de la semana de una fecha, como AAAA-MM-DD: la clave que impide mandar el resumen dos veces. */
export function lunesDeLaSemana(ms: number): string {
  const d = new Date(ms);
  const dia = d.getUTCDay(); // 0 domingo … 6 sábado
  const atras = (dia + 6) % 7;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - atras)).toISOString().slice(0, 10);
}

/** ¿Toca mandar el resumen? Lunes, o martes/miércoles si el lunes falló; y solo si esa semana aún no salió. */
export function tocaResumen(ahoraMs: number, yaEnviados: string[], apagado: boolean): boolean {
  if (apagado) return false;
  const dia = new Date(ahoraMs).getUTCDay();
  if (![1, 2, 3].includes(dia)) return false;
  return !yaEnviados.includes(lunesDeLaSemana(ahoraMs));
}
