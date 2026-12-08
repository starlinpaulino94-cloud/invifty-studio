import { ESTILOS } from "./estilos";
import { CUERPO } from "./cuerpo";
import { GUION } from "./guion";

/**
 * LA INVITACIÓN DEL CONCIERTO NAVIDEÑO
 * =====================================
 * Una invitación a medida con el tema de un afiche de evento: verde
 * esmeralda y dorado, luces y esferas, nieve dorada, fecha, hora y lugar.
 * Es un solo HTML autocontenido que corre en el iframe aislado de la
 * plataforma (como cualquier invitación de código propio).
 *
 * LA FOTO DEL ANFITRIÓN no va en el código: el HTML pide {{PORTADA}} y la
 * plataforma la sustituye por la PRIMERA foto del pedido, que sube quien
 * tenga el permiso, desde el panel. Sin foto, se ve un marco con el aviso
 * «Foto del anfitrión». Nada de ese afiche (ni el rostro, ni el nombre, ni
 * el lema de campaña) está en el código.
 *
 * Sin créditos de agencia: la agencia no entregó sus datos.
 */

/** Esta invitación no usa fotos de la muestra: solo la que suba el pedido. */
export const FOTOS_DEMO_NAVIDAD: string[] = [];

/** «Agregar al calendario» de Google (con &amp; listo para HTML). */
export const CALENDARIO_NAVIDAD =
  "https://calendar.google.com/calendar/render?action=TEMPLATE" +
  `&amp;text=${encodeURIComponent("Gran Concierto Navideño y Cena de Fin de Año")}` +
  "&amp;dates=20261210T183000/20261210T223000&amp;ctz=America/Santo_Domingo" +
  `&amp;location=${encodeURIComponent("Hotel Matum, Salón Imperial, Santiago")}`;

export function htmlDemoNavidad(): string {
  const poner = (t: string) => t.replace(/%%([A-Z_]+)%%/g, (todo, k: string) => (k === "GCAL" ? CALENDARIO_NAVIDAD : todo));
  return (
    `<!DOCTYPE html>\n<html lang="es"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">` +
    `<title>Gran Concierto Navideño y Cena de Fin de Año</title>` +
    `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>` +
    `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@500;600;700;800;900&amp;family=Kaushan+Script&amp;display=swap">` +
    `<script>document.documentElement.classList.add('js');if(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)document.documentElement.classList.add('calm');</script>` +
    `<style>${ESTILOS}</style></head><body>${poner(CUERPO)}<script>${GUION}</script></body></html>`
  );
}
