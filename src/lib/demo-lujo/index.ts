import type { CreditosAgencia } from "@/lib/creditos-agencia";
import { enlaceWhatsApp, instagramDe } from "@/lib/creditos-agencia";
import { ESTILOS } from "./estilos";
import { CUERPO } from "./cuerpo";
import { GUION } from "./guion";

/**
 * LA INVITACIÓN DE LUJO PARA DEMOS DE AGENCIAS
 * =============================================
 * Una invitación de boda a medida, hecha para impresionar a una agencia:
 * sobre que se abre, portada con pétalos, cuenta regresiva viva, historia,
 * mapa, programa desplegable, paleta de vestimenta, galería con visor,
 * mesa de regalos, confirmación con confeti, música sintetizada (sin
 * archivos) y, al final de todo, los créditos de la agencia.
 *
 * Es un solo HTML autocontenido que corre en el iframe aislado de la
 * plataforma (components/invitacion/CodigoPropio): las fotos entran por
 * los marcadores {{FOTO_n}} y la confirmación por el formulario
 * data-invifty-rsvp, igual que cualquier invitación de código propio.
 *
 * NO nombra a la plataforma en ninguna parte. Los datos de los novios son
 * inventados.
 */

/** Las fotos que usa, en el orden de {{PORTADA}}/{{FOTO_1}} … {{FOTO_7}} (todas con licencia verificada). */
export const FOTOS_DEMO_LUJO = [
  "boda-1-novios", "boda-2-preboda", "boda-3-anillos", "boda-4-brindis", "boda-5-ramo", "boda-6-sesion", "boda-7-ceremonia",
];

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

export interface FechaDemo {
  /** 2027-05-06T16:30:00-04:00 */
  iso: string;
  /** sábado 6 de mayo de 2027 */
  larga: string;
  /** 6 · MAYO · 2027 */
  corta: string;
  /** 6 de abril: un mes antes, para confirmar. */
  limite: string;
  /** Enlace «Agregar al calendario» de Google (con &amp; listo para HTML). */
  calendario: string;
}

/** Un sábado entre 4 y 5 meses por delante: la cuenta regresiva siempre tiene algo que contar. */
export function fechaDeDemo(hoy: Date = new Date()): FechaDemo {
  const f = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate() + 120));
  while (f.getUTCDay() !== 6) f.setUTCDate(f.getUTCDate() + 1);
  const dos = (n: number) => String(n).padStart(2, "0");
  const y = f.getUTCFullYear(), m = f.getUTCMonth(), d = f.getUTCDate();
  const lim = new Date(f.getTime() - 30 * 86_400_000);
  const ymd = `${y}${dos(m + 1)}${dos(d)}`;
  const calendario =
    "https://calendar.google.com/calendar/render?action=TEMPLATE" +
    `&amp;text=${encodeURIComponent("Boda de Isabella y Mateo")}` +
    `&amp;dates=${ymd}T163000/${ymd}T230000&amp;ctz=America/Santo_Domingo` +
    `&amp;location=${encodeURIComponent("Altos de Chavón, La Romana")}` +
    `&amp;details=${encodeURIComponent("Ceremonia 4:30 PM. Recepción 5:30 PM.")}`;
  return {
    iso: `${y}-${dos(m + 1)}-${dos(d)}T16:30:00-04:00`,
    larga: `${DIAS[f.getUTCDay()]} ${d} de ${MESES[m]} de ${y}`,
    corta: `${d} · ${MESES[m].toUpperCase()} · ${y}`,
    limite: `${lim.getUTCDate()} de ${MESES[lim.getUTCMonth()]}`,
    calendario,
  };
}

export function escaparHtml(t: string): string {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** El nombre del invitado que llega por el enlace (?para=): corto, sin control ni marcado. */
export function limpiarPara(valor: unknown): string {
  if (typeof valor !== "string") return "";
  return valor.replace(/[\u0000-\u001f\u007f<>{}%]/g, "").replace(/\s+/g, " ").trim().slice(0, 48);
}

/**
 * «Studio Party by YIM · Bodas & Eventos» se parte, si hace falta, por el «·» y
 * nunca dentro de cada parte; el punto se queda al final de la primera línea.
 */
function nombreEnPartes(nombre: string): string {
  const partes = nombre.split(/\s·\s/).map((x) => escaparHtml(x.trim())).filter(Boolean);
  return partes
    .map((x, i) => `<span class="seg">${x}${i < partes.length - 1 ? " ·" : ""}</span>`)
    .join(" ");
}

/** La sección final: ORGANIZACIÓN Y COORDINACIÓN, logo, nombre, contacto. Lo que falta, se omite. */
export function creditosHtml(c: CreditosAgencia, logoDataUri: string): string {
  const wa = enlaceWhatsApp(c.whatsapp);
  const ig = instagramDe(c.instagram);
  const zona = c.zona?.trim();
  return [
    `<section class="creditos" aria-label="Organización y coordinación"><div class="in">`,
    `<div class="raya"></div>`,
    `<p class="rotulo">ORGANIZACIÓN Y COORDINACIÓN</p>`,
    `<div class="logo" role="img" aria-label="${escaparHtml(c.logoAlt)}" style="--logo:url('${logoDataUri}')"></div>`,
    `<p class="nom">${nombreEnPartes(c.nombre)}</p>`,
    wa
      ? `<a class="wa" href="${wa}" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg>Contactar por WhatsApp</a>`
      : "",
    `<p class="dato">${escaparHtml(c.telefono)}</p>`,
    ig ? `<a class="dato" href="${ig.url}" target="_blank" rel="noopener noreferrer">${escaparHtml(ig.texto)}</a>` : "",
    zona ? `<p class="zona">${escaparHtml(zona)}</p>` : "",
    `</div></section>`,
  ].join("");
}

export interface OpcionesDemoLujo {
  creditos: CreditosAgencia;
  /** El logo de la agencia como data URI (así la demo no depende de rutas). */
  logoDataUri: string;
  /** Nombre del invitado, ya limpio (ver limpiarPara). Vacío = sin personalizar. */
  para?: string;
  hoy?: Date;
}

export function htmlDemoLujo({ creditos, logoDataUri, para = "", hoy }: OpcionesDemoLujo): string {
  const fecha = fechaDeDemo(hoy);
  const p = escaparHtml(para);
  const valores: Record<string, string> = {
    FECHA_ISO: fecha.iso,
    FECHA_LARGA: fecha.larga,
    FECHA_CORTA: fecha.corta,
    LIMITE_LARGA: fecha.limite,
    GCAL: fecha.calendario,
    PARA_INTRO: p ? `Para ${p}` : "Con mucho cariño",
    PARA_HERO: p ? `<br><span class="para">Para ${p}</span>` : "",
    PARA_VALOR: p,
    CREDITOS: creditosHtml(creditos, logoDataUri),
  };
  const poner = (t: string) => t.replace(/%%([A-Z_]+)%%/g, (todo, k: string) => (k in valores ? valores[k] : todo));

  return (
    `<!DOCTYPE html>\n<html lang="es"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">` +
    `<title>Isabella &amp; Mateo — Nos casamos</title>` +
    `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>` +
    `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;0,600;1,400;1,500&amp;family=Pinyon+Script&amp;display=swap">` +
    `<script>document.documentElement.classList.add('js');if(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)document.documentElement.classList.add('calm');</script>` +
    `<style>${ESTILOS}</style></head><body>${poner(CUERPO)}<script>${poner(GUION)}</script></body></html>`
  );
}
