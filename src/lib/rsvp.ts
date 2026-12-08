/**
 * LAS PREGUNTAS EXTRA DEL RSVP
 * =============================
 * La regla que manda aquí es "no pedir información innecesaria": un
 * cumpleaños no pregunta menú, y una boda sin bufé tampoco. Por eso las
 * preguntas extra son CONFIGURABLES por invitación — el equipo activa en
 * el editor solo las que ese evento necesita — y el mecanismo es UNO
 * solo y genérico: menú, alergias y transporte son atajos del mismo
 * sistema que las preguntas propias.
 *
 * La validación vive dos veces a propósito:
 *  - `sanearPreguntas` al GUARDAR en el editor: la configuración que
 *    entra a la base ya viene acotada (5 preguntas, textos con tope).
 *  - `validarRespuestas` al CONFIRMAR: la respuesta del invitado se
 *    valida contra la configuración REAL de esa invitación — un id
 *    desconocido se descarta, una opción inventada se rechaza, un texto
 *    se recorta. La pantalla se la salta cualquiera; esto no.
 */

export interface PreguntaRsvp {
  /** Identificador estable: es la clave de la respuesta guardada. */
  id: string;
  texto: string;
  tipo: "opciones" | "texto";
  /** Solo para tipo "opciones". */
  opciones?: string[];
}

export const MAX_PREGUNTAS = 5;
export const MAX_TEXTO_PREGUNTA = 120;
export const MAX_OPCIONES = 8;
export const MAX_TEXTO_OPCION = 40;
export const MAX_TEXTO_RESPUESTA = 200;

/**
 * Los tres atajos que cubren casi todas las bodas. Son plantillas: al
 * añadirlas, el equipo puede editar el texto y las opciones como en
 * cualquier pregunta propia.
 */
export const PREGUNTAS_PREDEFINIDAS: PreguntaRsvp[] = [
  {
    id: "menu",
    texto: "¿Qué menú prefieren?",
    tipo: "opciones",
    opciones: ["Res", "Pollo", "Pescado", "Vegetariano"],
  },
  {
    id: "alergias",
    texto: "¿Alguna alergia o restricción alimentaria?",
    tipo: "texto",
  },
  {
    id: "transporte",
    texto: "¿Necesitan transporte al evento?",
    tipo: "opciones",
    opciones: ["No, vamos por nuestra cuenta", "Sí, nos interesa"],
  },
];

/** Un id legible y estable a partir del texto de una pregunta propia. */
export function idDePregunta(texto: string): string {
  return (
    texto
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 40) || "pregunta"
  );
}

/**
 * Acota la configuración antes de guardarla: tope de preguntas, textos
 * recortados, ids únicos, opciones limpias. Una pregunta sin texto o un
 * tipo "opciones" que se quedó sin opciones se descartan enteros.
 */
export function sanearPreguntas(crudas: unknown): PreguntaRsvp[] {
  if (!Array.isArray(crudas)) return [];
  const limpias: PreguntaRsvp[] = [];
  const vistos = new Set<string>();

  for (const cruda of crudas) {
    if (limpias.length >= MAX_PREGUNTAS) break;
    if (!cruda || typeof cruda !== "object") continue;
    const { id, texto, tipo, opciones } = cruda as Partial<PreguntaRsvp>;

    const textoLimpio = String(texto ?? "").trim().replace(/\s+/g, " ").slice(0, MAX_TEXTO_PREGUNTA);
    if (textoLimpio.length < 3) continue;

    const tipoLimpio = tipo === "opciones" ? "opciones" : "texto";
    let idLimpio = String(id ?? "").trim().slice(0, 40) || idDePregunta(textoLimpio);
    while (vistos.has(idLimpio)) idLimpio = `${idLimpio.slice(0, 37)}_2`;
    vistos.add(idLimpio);

    if (tipoLimpio === "opciones") {
      const opcionesLimpias = (Array.isArray(opciones) ? opciones : [])
        .map((o) => String(o).trim().replace(/\s+/g, " ").slice(0, MAX_TEXTO_OPCION))
        .filter((o) => o.length > 0)
        .slice(0, MAX_OPCIONES);
      if (opcionesLimpias.length < 2) continue; // una sola opción no es pregunta
      limpias.push({ id: idLimpio, texto: textoLimpio, tipo: "opciones", opciones: opcionesLimpias });
    } else {
      limpias.push({ id: idLimpio, texto: textoLimpio, tipo: "texto" });
    }
  }

  return limpias;
}

/**
 * Valida lo que contestó el invitado contra la configuración real de la
 * invitación. Devuelve SOLO respuestas legítimas: id conocido, opción
 * del catálogo de esa pregunta (o texto recortado). Lo desconocido se
 * descarta en silencio — el primo con la API abierta no guarda basura, y
 * el invitado de buena fe nunca ve un error por esto.
 */
export function validarRespuestas(
  preguntas: PreguntaRsvp[],
  brutas: unknown
): Record<string, string> {
  const limpias: Record<string, string> = {};
  if (!brutas || typeof brutas !== "object") return limpias;

  for (const pregunta of preguntas) {
    const bruta = (brutas as Record<string, unknown>)[pregunta.id];
    if (bruta === undefined || bruta === null) continue;
    const texto = String(bruta).trim().slice(0, MAX_TEXTO_RESPUESTA);
    if (!texto) continue;

    if (pregunta.tipo === "opciones") {
      // Una opción inventada no se corrige a la más parecida: se ignora.
      if (pregunta.opciones?.includes(texto)) limpias[pregunta.id] = texto;
    } else {
      limpias[pregunta.id] = texto;
    }
  }

  return limpias;
}

/**
 * El enlace de WhatsApp con el que un invitado avisa que ya confirmó. Lo usan las invitaciones de código
 * propio, que guardan la confirmación por el puente y después ofrecen este aviso al número del anfitrión.
 * Sin número válido no hay enlace (`null`).
 */
export function enlaceDeAvisoWhatsApp(entrada: {
  whatsapp: string;
  titulo: string;
  nombre: string;
  asiste: boolean;
  cantidad: number;
  nota?: string;
}): string | null {
  const numero = (entrada.whatsapp ?? "").replace(/\D/g, "");
  if (numero.length < 10 || numero.length > 15) return null;
  const mensaje = [
    "💌 *CONFIRMACIÓN DE ASISTENCIA*",
    entrada.titulo ? `Evento: *${entrada.titulo}*` : "",
    "--------------------------------",
    `👤 *Nombre:* ${entrada.nombre}`,
    `📌 *Asistencia:* ${entrada.asiste ? "CONFIRMADO ✓" : "No podré asistir"}`,
    entrada.asiste && entrada.cantidad > 1 ? `👥 *Total de personas:* ${entrada.cantidad}` : "",
    entrada.nota ? `📝 *Nota:* ${entrada.nota}` : "",
    "--------------------------------",
    "Enviado desde la invitación digital.",
  ]
    .filter(Boolean)
    .join("\n");
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;
}

// ---------------------------------------------------------------------------
// Varios números que reciben las confirmaciones
// ---------------------------------------------------------------------------

/** Cuántos números pueden recibir los avisos (el principal incluido). */
export const MAX_DESTINATARIOS = 5;
export const MAX_NOMBRE_DESTINATARIO = 40;

export interface DestinatarioWhatsApp {
  /** Quién es («Ana», «Mamá»); puede ir vacío. */
  nombre: string;
  /** Solo dígitos, con país (un número de 10 dígitos recibe el 1 de República Dominicana). */
  numero: string;
}

function limpiarNumero(crudo: unknown): string {
  const d = String(crudo ?? "").replace(/\D/g, "");
  const conPais = d.length === 10 ? `1${d}` : d;
  return /^\d{10,15}$/.test(conPais) ? conPais : "";
}

/**
 * Los números ADICIONALES, limpios: sin repetir ni repetir al principal, solo números válidos, nombres
 * recortados y con tope. Se aplica en el editor y otra vez al guardar (lo que llega del navegador no se cree).
 */
export function sanearDestinatarios(crudos: unknown, principal = ""): DestinatarioWhatsApp[] {
  const vistos = new Set<string>();
  const propio = limpiarNumero(principal);
  if (propio) vistos.add(propio);
  const salida: DestinatarioWhatsApp[] = [];
  if (!Array.isArray(crudos)) return salida;
  for (const c of crudos) {
    if (salida.length + (propio ? 1 : 0) >= MAX_DESTINATARIOS) break;
    const fila = c && typeof c === "object" ? (c as Record<string, unknown>) : {};
    const numero = limpiarNumero(fila.numero);
    if (!numero || vistos.has(numero)) continue;
    vistos.add(numero);
    salida.push({ nombre: String(fila.nombre ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_NOMBRE_DESTINATARIO), numero });
  }
  return salida;
}

/** Todos los números que reciben avisos: el principal primero y luego los adicionales. */
export function todosLosDestinatarios(rsvp: { whatsapp?: string; whatsappAdicionales?: unknown } | undefined | null): DestinatarioWhatsApp[] {
  const principal = limpiarNumero(rsvp?.whatsapp);
  return [
    ...(principal ? [{ nombre: "", numero: principal }] : []),
    ...sanearDestinatarios(rsvp?.whatsappAdicionales, rsvp?.whatsapp),
  ];
}

/** El texto de un botón de aviso: con un solo número, «Avisar por WhatsApp»; con varios, a quién. */
export function etiquetaDeAviso(d: DestinatarioWhatsApp, indice: number, total: number, verbo = "Avisar"): string {
  if (total <= 1) return `${verbo} por WhatsApp`;
  return d.nombre ? `${verbo} a ${d.nombre}` : `${verbo} al número ${indice + 1}`;
}

/** Un enlace de aviso por cada número que recibe confirmaciones. */
export function enlacesDeAvisoWhatsApp(
  entrada: { titulo: string; nombre: string; asiste: boolean; cantidad: number; nota?: string },
  destinatarios: DestinatarioWhatsApp[]
): { etiqueta: string; url: string }[] {
  const salida: { etiqueta: string; url: string }[] = [];
  destinatarios.forEach((d, i) => {
    const url = enlaceDeAvisoWhatsApp({ ...entrada, whatsapp: d.numero });
    if (url) salida.push({ etiqueta: etiquetaDeAviso(d, i, destinatarios.length), url });
  });
  return salida;
}
