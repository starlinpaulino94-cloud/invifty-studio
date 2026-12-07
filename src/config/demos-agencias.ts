import type { CreditosAgencia } from "@/lib/creditos-agencia";
import type { TipoEvento } from "@/lib/tipos";

/**
 * DEMOS PERSONALIZADAS PARA AGENCIAS
 * ===================================
 * Una invitación de muestra que se le regala a cada agencia: es una
 * plantilla del catálogo con los datos de ejemplo de siempre, y al FINAL
 * (nunca en la portada) una sección discreta con el logo y el contacto de
 * la agencia. Se ve en /demo/<slug>.
 *
 * Para añadir una agencia: copia su logo a public/agencias/ (negro sobre
 * transparente, ver docs/demos-agencias.md), agrega una entrada aquí y
 * listo. Si no tiene Instagram o zona de servicio, deja el campo fuera: la
 * línea simplemente no aparece.
 *
 * Estas páginas no nombran a Invifty en ninguna parte: son para que la
 * agencia las enseñe como suyas.
 */
export interface DemoAgencia {
  /** Lo que va en la dirección: /demo/<slug>. */
  slug: string;
  /** Plantilla del catálogo con la que se arma la demo. */
  plantilla: string;
  /** Tipo de evento de los datos de ejemplo. */
  evento: TipoEvento;
  creditos: CreditosAgencia;
}

export const DEMOS_AGENCIAS: DemoAgencia[] = [
  {
    slug: "studio-party-by-yim",
    plantilla: "botanica",
    evento: "boda",
    creditos: {
      nombre: "Studio Party by YIM · Bodas & Eventos",
      logo: "/agencias/studio-party-yim.png",
      logoAlt: "Studio Party by YIM, Bodas & Eventos",
      whatsapp: "18299104199",
      telefono: "829-910-4199",
      // instagram: "@…",  // no lo tenemos: la línea se omite
      // zona: "…",        // tampoco: se omite
    },
  },
];

export function demoDeAgencia(slug: string): DemoAgencia | null {
  return DEMOS_AGENCIAS.find((d) => d.slug === slug.toLowerCase()) ?? null;
}
