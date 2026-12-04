/**
 * El tiempo dicho como se habla. Aparte de lib/errores.ts (que importa
 * `node:crypto`) para poder usarlo también en componentes del navegador.
 */

/** «hace 5 min», «hace 3 h», «hace 2 días». */
export function haceTiempo(fecha: string, ahora: number = Date.now()): string {
  const t = Date.parse(fecha);
  if (!Number.isFinite(t)) return "—";
  const s = Math.max(0, Math.round((ahora - t) / 1000));
  if (s < 90) return "hace un momento";
  const m = Math.round(s / 60);
  if (m < 90) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 36) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return `hace ${d} ${d === 1 ? "día" : "días"}`;
}
