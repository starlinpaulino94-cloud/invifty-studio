import type { CreditosAgencia } from "@/lib/creditos-agencia";
import type { TipoEvento } from "@/lib/tipos";
import { LOGO_STUDIO_PARTY_YIM } from "./logos-agencias/studio-party-yim";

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
  /**
   * "lujo": la invitación de boda a medida de escaparate (lib/demo-lujo), la que
   * se le manda a las agencias. "navidad": la del concierto navideño (lib/demo-navidad),
   * sin créditos ni fotos (organiza la Dirección Ejecutiva Circ. 3). "plantilla": una plantilla del catálogo
   * con datos de ejemplo (más sencilla; sirve para enseñar otro diseño).
   */
  diseno: "lujo" | "plantilla" | "navidad";
  /** Plantilla del catálogo para el diseño "plantilla" (y para ?plantilla=). */
  plantilla: string;
  /** Tipo de evento de los datos de ejemplo del diseño "plantilla". */
  evento: TipoEvento;
  /** Los créditos de la agencia (diseños "lujo" y "plantilla"). Sin ellos, la demo no lleva créditos. */
  creditos?: CreditosAgencia;
  /** El logo como data URI: el diseño "lujo" lo lleva dentro del propio HTML. */
  logoDataUri?: string;
}

export const DEMOS_AGENCIAS: DemoAgencia[] = [
  {
    slug: "studio-party-by-yim",
    diseno: "lujo",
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
    logoDataUri: LOGO_STUDIO_PARTY_YIM,
  },
  {
    // Segunda agencia: aún sin datos de contacto, así que sin créditos.
    slug: "concierto-navideno",
    diseno: "navidad",
    plantilla: "editorial",
    evento: "otro",
  },
];

export function demoDeAgencia(slug: string): DemoAgencia | null {
  return DEMOS_AGENCIAS.find((d) => d.slug === slug.toLowerCase()) ?? null;
}
