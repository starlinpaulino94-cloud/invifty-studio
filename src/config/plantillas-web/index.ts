// GENERADO por el conversor de muestras de la web (ver docs/muestras-de-la-web.md). No se edita a mano:
// se vuelve a generar. Cada archivo es el HTML autocontenido de una muestra de invifty.com.

export interface MuestraDeLaWeb {
  slug: string;
  nombre: string;
  descripcion: string;
  tiposEvento: string[];
  /** Carga el HTML (por separado, para no pesar en las páginas que no lo usan). */
  cargar: () => Promise<string>;
}

export const MUESTRAS_DE_LA_WEB: readonly MuestraDeLaWeb[] = [
  {
    slug: "boda-camila-y-lucas",
    nombre: "Camila & Lucas — Boda de gala",
    descripcion: "Black tie · verde profundo, oro y nude. Portada con foto, historia, lugares, itinerario, corte de honor, galería, regalos y confirmación.",
    tiposEvento: ["boda"],
    cargar: async () => (await import("./boda-camila-y-lucas")).default,
  },
  {
    slug: "boda-editorial-elena-gabriel",
    nombre: "Elena & Gabriel — Boda editorial",
    descripcion: "Editorial y sobria, en marfil y dorado. Historia, lugares, vestimenta, corte de honor, galería, avisos y confirmación.",
    tiposEvento: ["boda"],
    cargar: async () => (await import("./boda-editorial-elena-gabriel")).default,
  },
  {
    slug: "cumple-valeria-15",
    nombre: "Valeria Sofía — Mis 15 años",
    descripcion: "Romántica en coral, ciruela y oro. Itinerario, corte de honor, galería, mesa de regalos y confirmación.",
    tiposEvento: ["xv_anos"],
    cargar: async () => (await import("./cumple-valeria-15")).default,
  },
  {
    slug: "quince-celestial-amara",
    nombre: "Amara Isabel — XV celestial",
    descripcion: "Noche de estrellas en azul medianoche. Itinerario, corte de honor, galería, regalos y confirmación.",
    tiposEvento: ["xv_anos"],
    cargar: async () => (await import("./quince-celestial-amara")).default,
  },
  {
    slug: "gala-anual-vitrexi",
    nombre: "Gala Anual de Innovación",
    descripcion: "Gala ejecutiva en azul noche y oro. Programa del evento, galería, avisos y confirmación.",
    tiposEvento: ["empresarial"],
    cargar: async () => (await import("./gala-anual-vitrexi")).default,
  },
  {
    slug: "summit-aurora-vitrexi",
    nombre: "Aurora Summit",
    descripcion: "Congreso corporativo moderno en azul y blanco. Programa del evento, galería, avisos y confirmación.",
    tiposEvento: ["empresarial"],
    cargar: async () => (await import("./summit-aurora-vitrexi")).default,
  },
  {
    slug: "grand-opening-boutique",
    nombre: "Boutique L'Élite — Inauguración",
    descripcion: "Inauguración de moda en negro y oro. Programa del evento, galería, avisos y confirmación.",
    tiposEvento: ["empresarial"],
    cargar: async () => (await import("./grand-opening-boutique")).default,
  },
  {
    slug: "baby-shower-mateo",
    nombre: "Baby Shower — Mateo",
    descripcion: "Suave y cálido en crema y terracota. Itinerario, regalos, galería y confirmación.",
    tiposEvento: ["baby_shower"],
    cargar: async () => (await import("./baby-shower-mateo")).default,
  },
  {
    slug: "bautizo-sofia-maria",
    nombre: "Bautizo — Sofía María",
    descripcion: "Sobrio en marfil y dorado. Historia, lugares, vestimenta, padrinos, galería y confirmación.",
    tiposEvento: ["bautizo"],
    cargar: async () => (await import("./bautizo-sofia-maria")).default,
  },
  {
    slug: "cumpleanos-50-roberto",
    nombre: "Roberto Almánzar — 50 años",
    descripcion: "Elegante en azul noche y oro. Historia, lugares, vestimenta, galería y confirmación.",
    tiposEvento: ["cumpleanos"],
    cargar: async () => (await import("./cumpleanos-50-roberto")).default,
  },
  {
    slug: "neon-party-marcos-40",
    nombre: "Marcos — 40 años (Neón)",
    descripcion: "Fiesta neón en rosa eléctrico y negro. Lugares, vestimenta, galería y confirmación.",
    tiposEvento: ["cumpleanos"],
    cargar: async () => (await import("./neon-party-marcos-40")).default,
  },
  {
    slug: "bridal-shower-isabella",
    nombre: "Isabella — Bridal Shower",
    descripcion: "Fiesta blanca, minimal y luminosa. Itinerario, regalos, galería y confirmación.",
    tiposEvento: ["otro"],
    cargar: async () => (await import("./bridal-shower-isabella")).default,
  },
];
