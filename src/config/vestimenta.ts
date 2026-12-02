/**
 * LA PALETA SUGERIDA DE VESTIMENTA
 * =================================
 * «Vestimenta formal» no dice de qué colores. El cliente puede marcar los que
 * propone —y el que prefiere que se evite— y la invitación los enseña como
 * muestras, que se entienden sin leer.
 */

export const COLORES_VESTIMENTA: { hex: string; nombre: string }[] = [
  { hex: "#FFFFFF", nombre: "Blanco" },
  { hex: "#F3E9D2", nombre: "Crema" },
  { hex: "#C9A24A", nombre: "Dorado" },
  { hex: "#F2D4D7", nombre: "Rosa palo" },
  { hex: "#C9A5D6", nombre: "Lila" },
  { hex: "#6F4E37", nombre: "Café" },
  { hex: "#231F1C", nombre: "Negro" },
  { hex: "#9A9A9A", nombre: "Gris" },
  { hex: "#1F2F54", nombre: "Azul marino" },
  { hex: "#8FA58A", nombre: "Verde salvia" },
  { hex: "#C0694A", nombre: "Terracota" },
  { hex: "#6B1F2E", nombre: "Vino" },
];

const HEX = /^#[0-9a-f]{6}$/i;

/** Deja solo colores válidos, sin repetir y con un tope razonable. */
export function sanearColoresVestimenta(crudos: unknown): string[] {
  if (!Array.isArray(crudos)) return [];
  const vistos = new Set<string>();
  const limpios: string[] = [];
  for (const c of crudos) {
    if (typeof c !== "string" || !HEX.test(c.trim())) continue;
    const hex = c.trim().toUpperCase();
    if (vistos.has(hex)) continue;
    vistos.add(hex);
    limpios.push(hex);
    if (limpios.length >= 10) break;
  }
  return limpios;
}

export function nombreDeColor(hex: string): string {
  return COLORES_VESTIMENTA.find((c) => c.hex.toLowerCase() === hex.toLowerCase())?.nombre ?? hex;
}
