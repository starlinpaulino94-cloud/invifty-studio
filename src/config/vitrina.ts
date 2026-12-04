import { PALETAS, TIPOGRAFIAS } from "./diseno";
import { PLANTILLAS } from "./plantillas";
import { datosDeModelo, fotosDeModelo } from "./modelos";
import { ORDEN_PLANES } from "@/lib/planes";
import type { TipoEvento } from "@/lib/tipos";

/**
 * LA VITRINA: lo que el cliente ve al abrir el espacio de plantillas
 * ===================================================================
 * Textos y datos de presentación, aparte de la página para poder probarlos:
 * que cada tipo de evento tenga su frase, que cada tarjeta use datos de
 * ejemplo (nunca reales) y que las fuentes que pide la página sean solo las
 * de las plantillas que de verdad se muestran.
 *
 * NO HAY PRECIOS aquí a propósito: el espacio se comparte con agencias y el
 * precio se confirma con cada cliente por WhatsApp.
 */

/** La frase pequeña que corona la tarjeta, según el evento. */
export const FRASE_DE_EVENTO: Record<TipoEvento, string> = {
  boda: "Nos casamos",
  xv_anos: "Mis quince años",
  cumpleanos: "Estás invitado",
  baby_shower: "Ya viene en camino",
  bautizo: "Mi bautizo",
  comunion: "Mi Primera Comunión",
  aniversario: "Seguimos celebrando",
  graduacion: "Nos graduamos",
  empresarial: "Te invitamos",
  otro: "Estás invitado",
};

/** Cómo se llama el evento dentro de una frase («tu boda», «tus XV años»). */
export const EVENTO_EN_FRASE: Record<TipoEvento, string> = {
  boda: "Boda",
  xv_anos: "XV años",
  cumpleanos: "Cumpleaños",
  baby_shower: "Baby shower",
  bautizo: "Bautizo",
  comunion: "Primera comunión",
  aniversario: "Aniversario",
  graduacion: "Graduación",
  empresarial: "Evento empresarial",
  otro: "Evento",
};

export interface PasoDeLaVitrina {
  titulo: string;
  texto: string;
}

export const PASOS: PasoDeLaVitrina[] = [
  { titulo: "Elige tu plantilla", texto: "Mira cada diseño en vivo, tal como lo verán tus invitados." },
  { titulo: "Cuéntanos tu evento", texto: "Un formulario sencillo: nombres, fecha, lugar y tus fotos." },
  { titulo: "La revisamos y es tuya", texto: "La cuidamos a mano antes de entregártela, lista para compartir por WhatsApp." },
];

export interface DestacadoDeLaVitrina {
  titulo: string;
  texto: string;
}

/**
 * Lo que una invitación puede llevar. Todo existe hoy en el sistema; cuánto
 * incluye cada cosa depende del plan, por eso el pie de la página lo dice.
 */
export const DESTACADOS: DestacadoDeLaVitrina[] = [
  { titulo: "Sobre de apertura", texto: "Tu invitación llega dentro de un sobre que se abre al tocarlo." },
  { titulo: "Confirmación de asistencia", texto: "Tus invitados confirman en línea y tú ves quién viene." },
  { titulo: "Mapa y cómo llegar", texto: "Botones directos a Google Maps y Waze." },
  { titulo: "Cuenta regresiva", texto: "Los días, horas y minutos que faltan para tu gran día." },
  { titulo: "Música de fondo", texto: "Un reproductor discreto con la canción que tú elijas." },
  { titulo: "Galería de fotos", texto: "Tus fotos, ordenadas y con el diseño de tu plantilla." },
  { titulo: "Itinerario y regalos", texto: "El programa del día y las cuentas donde aportar, listos para copiar." },
  { titulo: "Se comparte por WhatsApp", texto: "Un solo enlace que abre perfecto en cualquier celular." },
];

export interface VistaDeModelo {
  id: string;
  nombre: string;
  descripcion: string;
  /** Hasta dónde sirve: la frase que corona la tarjeta. */
  frase: string;
  /** Los nombres de ejemplo (nunca reales). */
  titulo: string;
  fecha: string;
  /** Foto de muestra con licencia verificada, o null (el diseño va sin foto). */
  foto: string | null;
  fondo: string;
  tarjeta: string;
  acento: string;
  acentoClaro: string;
  texto: string;
  oscura: boolean;
  fuenteTitulo: string;
  fuenteScript: string;
  /** Las familias de Google Fonts que hay que cargar para dibujarla. */
  familias: string[];
}

/**
 * Una plantilla del sistema, lista para dibujarse como tarjeta de la vitrina.
 * `conFoto: false` la dibuja con su monograma en lugar de la foto: la vitrina
 * lo usa para que, cuando un evento solo tiene una foto verificada, las
 * tarjetas no salgan todas iguales.
 */
export function vistaDeModelo(
  tipo: TipoEvento,
  idPlantilla: string,
  ahora: Date,
  opciones: { conFoto?: boolean } = {}
): VistaDeModelo | null {
  const meta = PLANTILLAS.find((p) => p.id === idPlantilla);
  if (!meta) return null;
  const pal = PALETAS[meta.paletaSugerida];
  const tip = TIPOGRAFIAS[meta.tipografiaSugerida];
  if (!pal || !tip) return null;

  const datos = datosDeModelo(tipo, idPlantilla, ORDEN_PLANES[1], ahora);
  const fotos = fotosDeModelo(tipo, idPlantilla);

  return {
    id: meta.id,
    nombre: meta.nombre,
    descripcion: meta.descripcion,
    frase: FRASE_DE_EVENTO[tipo],
    titulo: datos.titulo,
    fecha: datos.fechaEvento,
    foto: opciones.conFoto === false ? null : (fotos[0]?.url ?? null),
    fondo: pal.fondo,
    tarjeta: pal.tarjeta,
    acento: pal.acento,
    acentoClaro: pal.acentoClaro,
    texto: pal.texto,
    oscura: pal.oscura === true,
    fuenteTitulo: tip.display,
    fuenteScript: tip.script,
    familias: tip.familias,
  };
}

/** Una sola dirección de Google Fonts con todas las familias que las tarjetas necesitan, sin repetir. */
export function urlFuentesDeVista(vistas: Pick<VistaDeModelo, "familias">[]): string {
  const todas = [...new Set(vistas.flatMap((v) => v.familias))];
  return `https://fonts.googleapis.com/css2?${todas.map((f) => `family=${f}`).join("&")}&display=swap`;
}

/**
 * ¿Esta tarjeta lleva foto? Con varias fotos verificadas (las bodas) todas la
 * llevan; con una sola, solo las de posición par, y las demás se ven con su
 * monograma: la galería gana variedad y no repite la misma cara ocho veces.
 */
export function llevaFoto(tipo: TipoEvento, idPlantilla: string, posicion: number): boolean {
  const hay = fotosDeModelo(tipo, idPlantilla).length;
  if (hay === 0) return false;
  return hay > 1 || posicion % 2 === 0;
}
