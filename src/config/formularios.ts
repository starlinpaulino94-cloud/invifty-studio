import type { Cortesia, Plan, TipoEvento } from "@/lib/tipos";
import { PALETAS, muestraDePaleta, DENSIDADES } from "@/config/diseno";
import { COLORES_VESTIMENTA } from "@/config/vestimenta";
import { contratoDePedido, estadoDeCapacidad, type ContratoCapacidades } from "@/lib/capacidades";
import { sanearCortesias, seccionDisponible, type SeccionId } from "@/lib/secciones";

/**
 * MOTOR DE FORMULARIOS DINÁMICOS DE INVIFTY
 * ==========================================
 * UN solo motor: aquí se define QUÉ se pregunta por tipo de evento.
 *
 * QUÉ SE PREGUNTA LO DECIDE EL PLAN, no este archivo. Cada bloque dice qué
 * necesita (`requiere`): una SECCIÓN de la invitación (lib/secciones.ts) o una
 * capacidad del contrato. El bloque aparece si el pedido la tiene —por su
 * plan o por una cortesía—. Así el formulario no puede pedir lo que el plan
 * no incluye, ni olvidar lo que sí: antes cada bloque llevaba su propio
 * «desdePlan» y los dos catálogos se habían contradicho en nueve puntos.
 *
 * Para agregar una pregunta: añádela al bloque correspondiente.
 * Para crear un bloque nuevo: dile qué `requiere` (sin `requiere` aparece
 * en todos los planes).
 *
 * Hay un formulario propio por tipo de evento: boda, XV años, cumpleaños,
 * baby shower, bautizo, graduación, empresarial y «otro».
 */

export type TipoPregunta =
  | "texto"      // una línea
  | "textarea"   // texto largo
  | "fecha"
  | "hora"
  | "seleccion"  // tarjetas visuales (con opción "Otro / Prefiero escribirlo yo")
  | "fotos"      // subida de imágenes (límite según plan)
  | "lista"      // constructor de elementos repetibles (hitos, enlaces, ponentes…)
  | "rsvp";      // configuración de confirmación de asistencia

export interface OpcionVisual {
  valor: string;
  etiqueta: string;
  emoji?: string;
  descripcion?: string;
  /** Muestras de color para paletas */
  colores?: string[];
}

export interface CampoLista {
  id: string;
  etiqueta: string;
  placeholder?: string;
  tipo?: "texto" | "hora";
}

export interface Pregunta {
  id: string;
  tipo: TipoPregunta;
  titulo: string;
  subtitulo?: string;
  placeholder?: string;
  requerida?: boolean;
  opciones?: OpcionVisual[];
  /** En "seleccion": permite elegir varias opciones */
  multiple?: boolean;
  /** Campos del constructor cuando tipo = "lista" */
  campos?: CampoLista[];
  /** Etiqueta del botón de agregar en "lista" */
  textoAgregar?: string;
  /** En "fotos": cuántos archivos como máximo (si se omite, aplica el límite del plan) */
  maxArchivos?: number;
  /** En "fotos": acepta también video */
  aceptaVideo?: boolean;
  /** En "texto": qué se espera que pegue (hoy: el enlace de Google Maps de un lugar; ver lib/mapa.ts) */
  formato?: "enlace_mapa";
  /**
   * Solo se pregunta si otra respuesta (de selección múltiple) incluye este
   * valor. Mientras esa otra pregunta no se conteste, no se muestra.
   */
  si?: { pregunta: string; incluye: string };
}

/** ¿Se le pregunta esto al cliente, según lo que ya contestó? */
export function preguntaVisible(pregunta: Pregunta, respuestas: Record<string, unknown>): boolean {
  if (!pregunta.si) return true;
  const elegido = respuestas[pregunta.si.pregunta];
  return Array.isArray(elegido) && elegido.includes(pregunta.si.incluye);
}

export interface Bloque {
  id: string;
  titulo: string;
  descripcion?: string;
  /** Lo que el pedido necesita tener para que este bloque se pregunte. Sin valor = todos. */
  requiere?: Requisito;
  preguntas: Pregunta[];
}

/**
 * - `seccion`: una sección de la invitación (por plan o por cortesía).
 * - `capacidad`: una capacidad del contrato que no es una sección (los
 *   recordatorios, el diseño a medida, el dominio propio). `extra` la
 *   completa: un extra comprado también la activa.
 */
export type Requisito =
  | { seccion: SeccionId }
  // El pedido puede subir al menos una foto (su plan lo permite o tiene la galería por cortesía).
  | { fotos: true }
  | { capacidad: string; extra?: string };

/** Todo lo que decide qué se le pregunta a ESTE cliente. */
export interface ContextoFormulario {
  contrato: ContratoCapacidades;
  cortesias: Cortesia[];
  extras: string[];
}

/** El contexto de un pedido, tal como viene de la base. */
export function contextoDePedido(pedido: {
  plan: Plan | string;
  capacidades_contratadas?: unknown;
  cortesias?: unknown;
  extras?: string[] | null;
}): ContextoFormulario {
  return {
    contrato: contratoDePedido(pedido),
    cortesias: sanearCortesias(pedido.cortesias),
    extras: Array.isArray(pedido.extras) ? pedido.extras : [],
  };
}

function cumple(requiere: Requisito | undefined, ctx: ContextoFormulario): boolean {
  if (!requiere) return true;
  if ("seccion" in requiere) return seccionDisponible(ctx.contrato, requiere.seccion, ctx.cortesias);
  if ("fotos" in requiere) {
    return ctx.contrato.limiteFotos > 0 || seccionDisponible(ctx.contrato, "galeria", ctx.cortesias);
  }
  const estado = estadoDeCapacidad(ctx.contrato, requiere.capacidad);
  if (estado === "activa" || estado === "manual") return true;
  return !!requiere.extra && ctx.extras.includes(requiere.extra);
}

/**
 * Arma el formulario final para un pedido: los bloques de su tipo de evento
 * que su plan, sus cortesías y sus extras permiten. Acepta un plan suelto
 * (el catálogo de hoy, sin cortesías) para las vistas previas y las pruebas.
 */
export function construirFormulario(tipoEvento: TipoEvento, contexto: ContextoFormulario | Plan): Bloque[] {
  const ctx: ContextoFormulario =
    typeof contexto === "string"
      ? { contrato: contratoDePedido({ plan: contexto }), cortesias: [], extras: [] }
      : contexto;
  const config = FORMULARIOS[tipoEvento] ?? FORMULARIOS.otro;
  return config.filter((b) => cumple(b.requiere, ctx));
}

/** Lista plana de preguntas (para el asistente paso a paso y el panel). */
export function preguntasDelFormulario(
  tipoEvento: TipoEvento,
  contexto: ContextoFormulario | Plan
): { bloque: Bloque; pregunta: Pregunta }[] {
  return construirFormulario(tipoEvento, contexto).flatMap((bloque) =>
    bloque.preguntas.map((pregunta) => ({ bloque, pregunta }))
  );
}

// ============================================================
// OPCIONES REUTILIZABLES
// ============================================================

/**
 * PALETAS OFRECIDAS AL CLIENTE
 * =============================
 * Las opciones se construyen a partir del catálogo real (`config/diseno.ts`):
 * el nombre y las muestras de color salen de la paleta que se va a aplicar.
 * Así el cliente ve exactamente los colores que va a recibir, y es imposible
 * ofrecer una paleta que el sistema no sepa pintar.
 */
function opcionesPaleta(ids: string[]): OpcionVisual[] {
  return ids
    .filter((id) => id in PALETAS)
    .map((id) => ({
      valor: id,
      etiqueta: PALETAS[id].nombre,
      descripcion: PALETAS[id].oscura ? "Fondo oscuro" : "Fondo claro",
      colores: muestraDePaleta(id),
    }));
}

/** Bodas: del oro clásico a los tonos tierra y vino. */
const PALETAS_BODA = opcionesPaleta([
  "dorado_negro", "marfil_oro", "champan_perla", "blanco_verde",
  "rosa_dorado", "vino_nude", "borgona_rosa", "azul_plata",
  "malva_perla", "bosque_crema", "terracota", "blanco_negro",
]);

/** Cumpleaños y 15 años: más brillo, joya y color. */
const PALETAS_FIESTA = opcionesPaleta([
  "dorado_negro", "azul_rey_oro", "esmeralda_oro", "onix_oro_rosa",
  "rosa_dorado", "lila_dorado", "lavanda_perla", "coral_palma",
  "turquesa_arena", "grafito_plata", "vino_nude", "champan_perla",
]);

/** Eventos corporativos: sobrias y de alto contraste. */
const PALETAS_CORPORATIVAS = opcionesPaleta([
  "blanco_negro", "grafito_plata", "azul_plata", "azul_rey_oro",
  "dorado_negro", "esmeralda_oro", "marfil_oro", "cobre_noche",
]);

/** Baby showers, bautizos y celebraciones en general: suaves y luminosas. */
const PALETAS_SUAVES = opcionesPaleta([
  "blanco_verde", "durazno_crema", "celeste_nube", "menta_blanco",
  "lavanda_perla", "coral_palma", "marfil_oro", "mostaza_tierra",
  "malva_perla", "turquesa_arena", "rosa_dorado", "champan_perla",
]);

/**
 * Cuánto adorno quiere el cliente. Las opciones salen de DENSIDADES para
 * que lo que se ofrece y lo que el sistema aplica no puedan separarse.
 */
const NIVEL_ADORNO: OpcionVisual[] = DENSIDADES.map((d) => ({
  valor: d.id,
  etiqueta: d.nombre,
  emoji: d.emoji,
  descripcion: d.paraCliente,
}));

const PREGUNTA_ADORNO: Pregunta = {
  id: "nivel_adorno",
  tipo: "seleccion",
  titulo: "¿Cuánto adorno quieres en tu invitación?",
  subtitulo: "Desde muy limpia hasta llena de flores y detalles. El diseño es el mismo; cambia cuánto lo decoramos.",
  opciones: NIVEL_ADORNO,
};

const DRESS_CODES: OpcionVisual[] = [
  { valor: "formal", etiqueta: "Formal / Etiqueta", emoji: "🤵", descripcion: "Traje y vestido largo" },
  { valor: "semiformal", etiqueta: "Semiformal", emoji: "👗", descripcion: "Elegante sin etiqueta" },
  { valor: "playa", etiqueta: "Playa / Lino", emoji: "🏖️", descripcion: "Fresco y claro" },
  { valor: "tematico", etiqueta: "Temático", emoji: "🎭", descripcion: "Según el tema de la fiesta" },
];

const AMBIENTE_MUSICAL: OpcionVisual[] = [
  { valor: "instrumental_romantico", etiqueta: "Instrumental romántico", emoji: "🎻", descripcion: "Piano y cuerdas suaves" },
  { valor: "balada", etiqueta: "Balada", emoji: "🎤", descripcion: "Clásicos del amor" },
  { valor: "acustico", etiqueta: "Acústico", emoji: "🎸", descripcion: "Guitarra y voz, íntimo" },
  { valor: "cancion_propia", etiqueta: "Nuestra canción", emoji: "🎧", descripcion: "Indícanos cuál en el siguiente paso" },
];

// ============================================================
// BLOQUES COMPARTIDOS
// ============================================================
// Cada evento los usa con su propio vocabulario. Todos dicen qué sección
// necesitan: el plan decide si salen.

const sec = (seccion: SeccionId): Requisito => ({ seccion });

function bHistoria(o: {
  preguntaId: string; titulo: string; descripcion?: string;
  pregunta: string; subtitulo?: string; placeholder?: string;
}): Bloque {
  return {
    id: "historia",
    titulo: o.titulo,
    descripcion: o.descripcion,
    requiere: sec("historia"),
    preguntas: [{
      id: o.preguntaId, tipo: "textarea", titulo: o.pregunta, subtitulo: o.subtitulo, placeholder: o.placeholder,
    }],
  };
}

function bPersonas(o: {
  titulo: string; descripcion?: string; pregunta: string; subtitulo: string;
  rol: string; nombre: string; agregar?: string;
}): Bloque {
  return {
    id: "personas",
    titulo: o.titulo,
    descripcion: o.descripcion,
    requiere: sec("padrinos"),
    preguntas: [{
      id: "personas_especiales",
      tipo: "lista",
      titulo: o.pregunta,
      subtitulo: o.subtitulo,
      campos: [
        { id: "rol", etiqueta: "Rol", placeholder: o.rol },
        { id: "nombre", etiqueta: "Nombre", placeholder: o.nombre },
      ],
      textoAgregar: o.agregar ?? "Agregar persona",
    }],
  };
}

function bFotos(o: {
  titulo: string; descripcion?: string; pregunta: string; subtitulo?: string;
  hashtag: { titulo: string; subtitulo?: string; placeholder: string };
}): Bloque {
  return {
    id: "fotos",
    titulo: o.titulo,
    descripcion: o.descripcion,
    // Cualquier plan con fotos: el Esencial (una imagen principal) también las pregunta.
    requiere: { fotos: true },
    preguntas: [
      {
        id: "fotos_evento",
        tipo: "fotos",
        titulo: o.pregunta,
        subtitulo: o.subtitulo ?? "Recomendamos fotos en buena resolución, verticales u horizontales. La primera será la portada.",
      },
      { id: "hashtag", tipo: "texto", titulo: o.hashtag.titulo, subtitulo: o.hashtag.subtitulo, placeholder: o.hashtag.placeholder },
    ],
  };
}

function bMusica(opciones: OpcionVisual[] = AMBIENTE_MUSICAL): Bloque {
  return {
    id: "musica",
    titulo: "Ambiente musical",
    requiere: sec("musica"),
    preguntas: [
      { id: "ambiente_musical", tipo: "seleccion", titulo: "¿Qué música debe sonar al abrir la invitación?", opciones },
      {
        id: "cancion_propia",
        tipo: "texto",
        titulo: "Si hay una canción especial, ¿cuál es?",
        subtitulo: "Nombre y artista, o pega un link de YouTube/Spotify. Si no aplica, continúa.",
        placeholder: "Ej. Perfect — Ed Sheeran",
      },
    ],
  };
}

const bRsvp = (descripcion = "Configura cómo confirmarán tus invitados."): Bloque => ({
  id: "rsvp",
  titulo: "Confirmación de asistencia",
  descripcion,
  requiere: sec("rsvp"),
  preguntas: [{
    id: "config_rsvp",
    tipo: "rsvp",
    titulo: "Configuremos tu RSVP",
    subtitulo: "Tú eliges cómo recibir las confirmaciones: por WhatsApp o en tu panel de Invifty.",
  }],
});

const bPreguntasRsvp = (): Bloque => ({
  id: "rsvp_preguntas",
  titulo: "¿Qué más quieres saber de tus invitados?",
  descripcion: "Al confirmar, cada invitado responderá lo que marques aquí.",
  requiere: sec("rsvp_preguntas"),
  preguntas: [{
    id: "preguntas_rsvp",
    tipo: "seleccion",
    multiple: true,
    titulo: "Preguntas adicionales en la confirmación",
    subtitulo: "Marca las que apliquen. Si no necesitas ninguna, continúa.",
    opciones: [
      { valor: "menu", etiqueta: "Menú preferido", emoji: "🍽️", descripcion: "Res, pollo, pescado o vegetariano" },
      { valor: "alergias", etiqueta: "Alergias o restricciones", emoji: "🥜", descripcion: "Para cuidar a cada invitado" },
      { valor: "transporte", etiqueta: "Transporte", emoji: "🚌", descripcion: "Quién necesita que lo lleven" },
    ],
  }],
});

const bAvisos = (placeholder: { titulo: string; texto: string }): Bloque => ({
  id: "avisos",
  titulo: "Avisos para los invitados",
  descripcion: "Lo que conviene saber antes de llegar.",
  requiere: sec("notas"),
  preguntas: [{
    id: "avisos_invitados",
    tipo: "lista",
    titulo: "¿Qué quieres que sepan tus invitados?",
    subtitulo: "Parqueo, si pueden ir niños, hospedaje cercano, cómo llegar… Agrega los avisos que quieras. Si no hay ninguno, continúa.",
    campos: [
      { id: "titulo", etiqueta: "Tema", placeholder: placeholder.titulo },
      { id: "texto", etiqueta: "Aviso", placeholder: placeholder.texto },
    ],
    textoAgregar: "Agregar aviso",
  }],
});

const bCronograma = (o: { titulo: string; pregunta: string; ejemplo: string; actividad: string; agregar?: string }): Bloque => ({
  id: "cronograma",
  titulo: o.titulo,
  descripcion: "El itinerario que verán tus invitados en la invitación.",
  requiere: sec("cronograma"),
  preguntas: [{
    id: "hitos_dia",
    tipo: "lista",
    titulo: o.pregunta,
    subtitulo: o.ejemplo,
    campos: [
      { id: "hora", etiqueta: "Hora", tipo: "hora" },
      { id: "actividad", etiqueta: "Actividad", placeholder: o.actividad },
    ],
    textoAgregar: o.agregar ?? "Agregar momento",
  }],
});

/**
 * La mesa de regalos, a elección del cliente: una lista de regalos (tienda o
 * enlace), una cuenta bancaria para transferencias, o las dos juntas. Cada
 * forma abre solo sus preguntas.
 */
const bRegalos = (o: { titulo?: string; pregunta: string; subtitulo: string }): Bloque => ({
  id: "regalos",
  titulo: o.titulo ?? "Mesa de regalos",
  requiere: sec("regalos"),
  preguntas: [
    {
      id: "regalos_formas",
      tipo: "seleccion",
      multiple: true,
      titulo: o.pregunta,
      subtitulo: "Elige una, las dos o ninguna.",
      opciones: [
        { valor: "lista", etiqueta: "Lista de regalos", emoji: "🎁", descripcion: "Uno o varios enlaces a tu lista" },
        { valor: "cuenta", etiqueta: "Cuenta bancaria", emoji: "🏦", descripcion: "Para recibir transferencias" },
      ],
    },
    {
      id: "mesa_regalos",
      tipo: "lista",
      titulo: "¿Dónde está tu lista de regalos?",
      subtitulo: "Pega el enlace de tu lista. Si tienes más de una, agrega cada una.",
      si: { pregunta: "regalos_formas", incluye: "lista" },
      campos: [
        { id: "detalle", etiqueta: "Enlace", placeholder: "https://…" },
        { id: "titulo", etiqueta: "Nombre (opcional)", placeholder: "Ej. Lista para la casa" },
      ],
      textoAgregar: "Agregar otro enlace",
    },
    {
      id: "cuentas_regalos",
      tipo: "lista",
      titulo: "¿A qué cuenta quieren recibir las transferencias?",
      subtitulo: "Agrega cada cuenta. También sirve Zelle o PayPal: pon el correo o teléfono en el número.",
      si: { pregunta: "regalos_formas", incluye: "cuenta" },
      campos: [
        { id: "banco", etiqueta: "Banco", placeholder: "Ej. Banreservas, Popular, BHD" },
        { id: "tipo", etiqueta: "Tipo de cuenta", placeholder: "Ahorros o corriente" },
        { id: "numero", etiqueta: "Número de cuenta", placeholder: "Ej. 9600000000" },
        { id: "titular", etiqueta: "Titular", placeholder: "Nombre como aparece en el banco" },
      ],
      textoAgregar: "Agregar cuenta",
    },
  ],
});

/**
 * El detalle de la vestimenta: de qué colores y cuál evitar. Va justo después
 * del bloque de estilo en los eventos que preguntan el código de vestimenta.
 */
const bVestimenta = (): Bloque => ({
  id: "vestimenta",
  titulo: "Qué ponerse",
  descripcion: "«Formal» no dice de qué colores. Esto lo aclara en la invitación.",
  requiere: sec("dress_code"),
  preguntas: [
    {
      id: "vestimenta_colores",
      tipo: "seleccion",
      multiple: true,
      titulo: "¿Qué colores sugieres a tus invitados?",
      subtitulo: "Marca los que quieras, hasta 10. Si no hay paleta, continúa.",
      opciones: COLORES_VESTIMENTA.map((c) => ({ valor: c.hex, etiqueta: c.nombre, colores: [c.hex] })),
    },
    {
      id: "vestimenta_evitar",
      tipo: "texto",
      titulo: "¿Hay algún color que prefieras que no usen?",
      placeholder: "Ej. blanco (es de la novia)",
    },
    {
      id: "vestimenta_nota",
      tipo: "textarea",
      titulo: "¿Algo más sobre la vestimenta?",
      placeholder: "Ej. Calzado cómodo, el jardín es de grama.",
    },
  ],
});

const bRecordatorio = (placeholder: string): Bloque => ({
  id: "recordatorio",
  titulo: "Recordatorio para invitados",
  requiere: { capacidad: "recordatorios" },
  preguntas: [{
    id: "mensaje_recordatorio",
    tipo: "textarea",
    titulo: "¿Qué mensaje de recordatorio quieres enviar a tus invitados días antes?",
    subtitulo: "Lo enviaremos por WhatsApp a quienes confirmen. Si prefieres, deja el que te sugerimos.",
    placeholder,
  }],
});

/** Lo de Luxury y lo que se compra aparte: diseño a medida, video y dominio. */
const bPersonalizacion = (): Bloque[] => [
  {
    id: "personalizacion",
    titulo: "Diseño 100% personalizado",
    descripcion: "Tu plan Luxury incluye un diseñador dedicado. Cuéntale tu visión.",
    requiere: { capacidad: "diseno_personalizado" },
    preguntas: [{
      id: "preferencias_diseno",
      tipo: "textarea",
      titulo: "Describe la invitación de tus sueños",
      subtitulo: "Referencias, invitaciones que hayas visto y amado, detalles imprescindibles. Puedes pegar links de Pinterest o Instagram.",
      placeholder: "Me encantaría que tuviera...",
    }],
  },
  {
    id: "video",
    titulo: "Video de portada",
    requiere: sec("video_portada"),
    preguntas: [{
      id: "video_fondo",
      tipo: "fotos",
      titulo: "Video de portada (opcional)",
      subtitulo: "Sube un video corto (o compártenos el link en el campo anterior). Se verá en bucle en la portada.",
      maxArchivos: 1,
      aceptaVideo: true,
    }],
  },
  {
    id: "dominio",
    titulo: "Tu dirección web",
    requiere: { capacidad: "dominio_propio", extra: "dominio_propio" },
    preguntas: [{
      id: "dominio_deseado",
      tipo: "texto",
      titulo: "¿Qué dominio web te gustaría?",
      subtitulo: "Tu invitación llevará dominio propio. Danos 2 o 3 ideas por si alguna no está disponible.",
      placeholder: "Ej. camilaylucas.com · bodacamilaylucas.com",
    }],
  },
];

/** Las frases de portada, por evento. */
const frases = (opciones: [string, string, string?][]): OpcionVisual[] =>
  opciones.map(([valor, etiqueta, emoji]) => ({ valor, etiqueta: `«${etiqueta}»`, emoji }));

const DRESS_CODES_LIBRES: OpcionVisual[] = [
  ...DRESS_CODES,
  { valor: "libre", etiqueta: "Vestimenta libre", emoji: "😎", descripcion: "Que vengan cómodos" },
];

// ============================================================
// BODA
// ============================================================

const BLOQUES_BODA: Bloque[] = [
  {
    id: "novios",
    titulo: "Los protagonistas",
    descripcion: "Empecemos por lo más importante: ustedes.",
    preguntas: [
      {
        id: "nombres_novios",
        tipo: "texto",
        titulo: "¿Cuáles son los nombres de los novios?",
        subtitulo: "Tal como quieren que aparezcan en la invitación.",
        placeholder: "Ej. Camila Rodríguez & Lucas Herrera",
        requerida: true,
      },
    ],
  },
  {
    id: "fecha_lugar",
    titulo: "Fecha y lugares",
    descripcion: "Los datos clave para que nadie se pierda tu gran día.",
    preguntas: [
      { id: "fecha_boda", tipo: "fecha", titulo: "¿Qué día es la boda?", requerida: true },
      { id: "hora_ceremonia", tipo: "hora", titulo: "¿A qué hora inicia la ceremonia?", requerida: true },
      {
        id: "lugar_ceremonia",
        tipo: "textarea",
        titulo: "¿Dónde será la ceremonia?",
        subtitulo: "Nombre del lugar y dirección. Con esto crearemos el mapa interactivo.",
        placeholder: "Ej. Iglesia San Estanislao, Altos de Chavón, La Romana",
        requerida: true,
      },
      {
        id: "lugar_recepcion",
        tipo: "textarea",
        titulo: "¿Y la recepción?",
        subtitulo: "Si es en el mismo lugar, escribe «mismo lugar».",
        placeholder: "Ej. Salón Los Almendros, Casa de Campo",
      },
    ],
  },
  {
    id: "estilo",
    titulo: "El estilo de tu invitación",
    descripcion: "Cuéntanos cómo la sueñan. Nuestro equipo se encarga del resto.",
    preguntas: [
      {
        id: "dress_code",
        tipo: "seleccion",
        titulo: "¿Cuál es el código de vestimenta?",
        opciones: DRESS_CODES,
        requerida: true,
      },
      {
        id: "estilo_diseno",
        tipo: "seleccion",
        titulo: "¿Qué estilo de diseño va con ustedes?",
        subtitulo: "Elige el que más se parezca a lo que imaginan.",
        opciones: [
          { valor: "clasico_elegante", etiqueta: "Clásico elegante", emoji: "🥂", descripcion: "Atemporal, sobrio y fino" },
          { valor: "minimalista", etiqueta: "Minimalista moderno", emoji: "◻️", descripcion: "Limpio, tipografía protagonista" },
          { valor: "romantico_floral", etiqueta: "Romántico floral", emoji: "🌸", descripcion: "Flores, suavidad y detalle" },
          { valor: "tropical", etiqueta: "Tropical", emoji: "🌴", descripcion: "Verde, caribeño y fresco" },
          { valor: "rustico", etiqueta: "Rústico", emoji: "🪵", descripcion: "Madera, campo y calidez" },
        ],
        requerida: true,
      },
      {
        id: "paleta_colores",
        tipo: "seleccion",
        titulo: "¿Qué paleta de colores prefieren?",
        subtitulo: "Los círculos muestran los colores exactos de su invitación.",
        opciones: PALETAS_BODA,
        requerida: true,
      },
      PREGUNTA_ADORNO,
      {
        id: "frase_portada",
        tipo: "seleccion",
        titulo: "La frase de portada",
        subtitulo: "Aparece al abrir la invitación. Elige una o escribe la suya.",
        opciones: [
          { valor: "El amor todo lo puede", etiqueta: "«El amor todo lo puede»", emoji: "💛" },
          { valor: "Dos corazones, un solo destino", etiqueta: "«Dos corazones, un solo destino»", emoji: "💍" },
          { valor: "El amor es paciente, el amor es bondadoso — 1 Corintios 13:4", etiqueta: "«El amor es paciente…» (1 Cor. 13:4)", emoji: "🕊️" },
          { valor: "Y ahora permanecen la fe, la esperanza y el amor — 1 Corintios 13:13", etiqueta: "«La fe, la esperanza y el amor» (1 Cor. 13:13)", emoji: "✝️" },
          { valor: "Nuestro para siempre comienza aquí", etiqueta: "«Nuestro para siempre comienza aquí»", emoji: "✨" },
        ],
      },
    ],
  },
  bHistoria({
    preguntaId: "historia_pareja",
    titulo: "Su historia de amor",
    descripcion: "Este toque personal es lo que más enamora a los invitados.",
    pregunta: "Cuéntennos su historia",
    subtitulo: "Como guía: ¿cómo se conocieron? ¿cuándo supieron que era la persona indicada? ¿cómo fue la propuesta? Escríbanlo con sus palabras, nosotros lo pulimos.",
    placeholder: "Nos conocimos en...",
  }),
  bPersonas({
    titulo: "Padrinos y corte de honor",
    descripcion: "Las personas que los acompañan en el altar tienen su propia sección.",
    pregunta: "¿A quiénes quieren nombrar en la invitación?",
    subtitulo: "Padrinos, madrinas, damas de honor, padrinos de velación… Agrega los que quieras. Si prefieres no incluir esta sección, continúa sin llenar nada.",
    rol: "Ej. Padrino de anillos",
    nombre: "Ej. Luis Herrera",
  }),
  bFotos({
    titulo: "Sus fotos",
    descripcion: "Las fotos le dan vida a la invitación.",
    pregunta: "Suban sus fotos favoritas",
    hashtag: {
      titulo: "¿Tienen un hashtag para la boda?",
      subtitulo: "Aparecerá al final de la invitación, para que los invitados etiqueten sus fotos. Si no tienen, continúa.",
      placeholder: "Ej. #CamilaYLucas2026",
    },
  }),
  bMusica(),
  bRsvp(),
  bPreguntasRsvp(),
  bAvisos({ titulo: "Ej. Parqueo", texto: "Ej. Habrá parqueo con valet en la entrada principal." }),
  bCronograma({
    titulo: "Cronograma del día",
    pregunta: "Arma el cronograma de tu boda",
    ejemplo: "Ej.: 4:30 PM Ceremonia · 6:00 PM Cóctel · 8:00 PM Cena · 10:00 PM ¡Hora loca!",
    actividad: "Ej. Ceremonia religiosa",
  }),
  bRegalos({
    pregunta: "¿Dónde pueden aportar o comprar regalos tus invitados?",
    subtitulo: "Una lista de regalos, una cuenta bancaria o las dos.",
  }),
  bRecordatorio("¡Falta poco! Nos vemos este sábado en Altos de Chavón. Recuerda el dress code formal. 🥂"),
  ...bPersonalizacion(),
];

// ============================================================
// XV AÑOS
// ============================================================

const BLOQUES_XV: Bloque[] = [
  {
    id: "festejada",
    titulo: "La quinceañera",
    descripcion: "Empecemos por la protagonista.",
    preguntas: [
      {
        id: "nombre_festejada",
        tipo: "texto",
        titulo: "¿Cómo se llama la quinceañera?",
        subtitulo: "Tal como quiere que aparezca en la invitación.",
        placeholder: "Ej. Valeria Sofía",
        requerida: true,
      },
      {
        id: "anfitriones",
        tipo: "texto",
        titulo: "¿Quiénes la invitan?",
        subtitulo: "Sus padres, su familia… Aparece como «Te invitan…».",
        placeholder: "Ej. Sus padres, Ana y Luis",
      },
    ],
  },
  {
    id: "fecha_lugar",
    titulo: "Fecha y lugares",
    descripcion: "Los datos clave para que nadie se pierda el gran día.",
    preguntas: [
      { id: "fecha_fiesta", tipo: "fecha", titulo: "¿Qué día son los XV?", requerida: true },
      { id: "hora_misa", tipo: "hora", titulo: "¿A qué hora es la misa o ceremonia? (si hay)" },
      {
        id: "lugar_misa",
        tipo: "textarea",
        titulo: "¿Dónde será la misa o ceremonia?",
        subtitulo: "Si no hay, continúa.",
        placeholder: "Ej. Parroquia Santa Teresita, Av. Winston Churchill",
      },
      { id: "hora_fiesta", tipo: "hora", titulo: "¿A qué hora empieza la fiesta?", requerida: true },
      {
        id: "lugar_fiesta",
        tipo: "textarea",
        titulo: "¿Dónde será la fiesta?",
        subtitulo: "Nombre del lugar y dirección para el mapa.",
        placeholder: "Ej. Salón Los Jardines, Santiago",
        requerida: true,
      },
    ],
  },
  {
    id: "estilo",
    titulo: "El estilo de su invitación",
    descripcion: "Cuéntanos cómo la sueña. Nuestro equipo se encarga del resto.",
    preguntas: [
      {
        id: "tema_fiesta",
        tipo: "seleccion",
        titulo: "¿Qué estilo va con ella?",
        opciones: [
          { valor: "quince_princesa", etiqueta: "Princesa", emoji: "👑", descripcion: "Rosa, cristal y brillo" },
          { valor: "elegante_gala", etiqueta: "Elegante / Gala", emoji: "✨", descripcion: "Sofisticado y de etiqueta" },
          { valor: "romantico_floral", etiqueta: "Floral romántico", emoji: "🌸", descripcion: "Flores, suavidad y detalle" },
          { valor: "vintage", etiqueta: "Vintage / Retro", emoji: "📻", descripcion: "De otra época, con encanto" },
          { valor: "neon_fiesta", etiqueta: "Moderno / Fiesta", emoji: "🪩", descripcion: "Colores vivos y baile" },
        ],
        requerida: true,
      },
      {
        id: "paleta_colores",
        tipo: "seleccion",
        titulo: "¿Qué paleta de colores prefiere?",
        subtitulo: "Los círculos muestran los colores exactos de su invitación.",
        opciones: PALETAS_FIESTA,
        requerida: true,
      },
      PREGUNTA_ADORNO,
      { id: "dress_code", tipo: "seleccion", titulo: "¿Hay código de vestimenta?", opciones: DRESS_CODES_LIBRES },
      {
        id: "frase_portada",
        tipo: "seleccion",
        titulo: "La frase de portada",
        subtitulo: "Aparece al abrir la invitación. Elige una o escribe la suya.",
        opciones: frases([
          ["Quince años, un sueño que se hace realidad", "Quince años, un sueño que se hace realidad", "✨"],
          ["Hoy dejo de ser niña para empezar a escribir mi historia", "Hoy dejo de ser niña para empezar a escribir mi historia", "📖"],
          ["Mis quince, mi momento, mi fiesta", "Mis quince, mi momento, mi fiesta", "👑"],
          ["Planes de bienestar y no de calamidad, a fin de darles un futuro y una esperanza — Jeremías 29:11", "Un futuro y una esperanza (Jer. 29:11)", "🕊️"],
        ]),
      },
    ],
  },
  bHistoria({
    preguntaId: "historia_festejada",
    titulo: "Un mensaje de la quinceañera",
    descripcion: "Unas palabras suyas para quienes la acompañan.",
    pregunta: "¿Qué quiere decirles a sus invitados?",
    subtitulo: "Como guía: qué significa este día, a quién quiere agradecer, cómo se siente. Que lo escriba con sus palabras, nosotros lo pulimos.",
    placeholder: "Hoy cumplo quince años y quiero compartir...",
  }),
  bPersonas({
    titulo: "Corte de honor",
    descripcion: "Las personas que la acompañan en su vals tienen su propia sección.",
    pregunta: "¿A quiénes quiere nombrar en la invitación?",
    subtitulo: "Padrinos, damas, chambelanes, hermanos… Agrega los que quieras. Si prefieres no incluir esta sección, continúa sin llenar nada.",
    rol: "Ej. Chambelán de honor",
    nombre: "Ej. Carlos Jiménez",
  }),
  bFotos({
    titulo: "Sus fotos",
    descripcion: "Las fotos le dan vida a la invitación.",
    pregunta: "Suban sus fotos favoritas",
    hashtag: {
      titulo: "¿Tiene un hashtag para los XV?",
      subtitulo: "Aparecerá al final de la invitación, para que los invitados etiqueten sus fotos. Si no tiene, continúa.",
      placeholder: "Ej. #ValeriaXV",
    },
  }),
  bMusica([
    { valor: "balada", etiqueta: "Balada", emoji: "🎤", descripcion: "Suave y emotiva" },
    { valor: "instrumental_romantico", etiqueta: "Instrumental elegante", emoji: "🎻", descripcion: "Piano y cuerdas" },
    { valor: "festiva", etiqueta: "Festiva / alegre", emoji: "🎉", descripcion: "Con ganas de bailar" },
    { valor: "cancion_propia", etiqueta: "Su canción", emoji: "🎧", descripcion: "Indícanos cuál en el siguiente paso" },
  ]),
  bRsvp(),
  bPreguntasRsvp(),
  bAvisos({ titulo: "Ej. Vestimenta de la corte", texto: "Ej. La corte de honor debe llegar a las 5:00 PM." }),
  bCronograma({
    titulo: "Programa de la fiesta",
    pregunta: "Arma el programa de los XV",
    ejemplo: "Ej.: 6:00 PM Misa · 8:00 PM Entrada y vals · 9:00 PM Cena · 10:30 PM Baile",
    actividad: "Ej. Vals de la quinceañera",
  }),
  bRegalos({
    titulo: "Lluvia de sobres y regalos",
    pregunta: "¿Dónde pueden aportar o comprar regalos tus invitados?",
    subtitulo: "Cuentas bancarias, Zelle o listas de regalos. Agrega las que quieras.",
  }),
  bRecordatorio("¡Falta poco para mis XV! Te espero este sábado en el Salón Los Jardines. 👑"),
  ...bPersonalizacion(),
];

// ============================================================
// CUMPLEAÑOS
// ============================================================

const BLOQUES_CUMPLEANOS: Bloque[] = [
  {
    id: "festejado",
    titulo: "El festejado o festejada",
    preguntas: [
      {
        id: "nombre_festejado",
        tipo: "texto",
        titulo: "¿Quién celebra?",
        subtitulo: "Nombre tal como aparecerá en la invitación.",
        placeholder: "Ej. Andrés Felipe",
        requerida: true,
      },
      {
        id: "edad_festejado",
        tipo: "texto",
        titulo: "¿Cuántos años cumple?",
        placeholder: "Ej. 30",
        requerida: true,
      },
    ],
  },
  {
    id: "fecha_lugar",
    titulo: "Fecha y lugar",
    preguntas: [
      { id: "fecha_fiesta", tipo: "fecha", titulo: "¿Qué día es la celebración?", requerida: true },
      { id: "hora_fiesta", tipo: "hora", titulo: "¿A qué hora comienza?", requerida: true },
      {
        id: "lugar_fiesta",
        tipo: "textarea",
        titulo: "¿Dónde será la fiesta?",
        subtitulo: "Nombre del lugar y dirección para el mapa.",
        placeholder: "Ej. Salón de Eventos Hotel Jaragua, Santo Domingo",
        requerida: true,
      },
    ],
  },
  {
    id: "estilo",
    titulo: "Tema y estilo",
    preguntas: [
      {
        id: "tema_fiesta",
        tipo: "seleccion",
        titulo: "¿Cuál es el tema o estilo de la fiesta?",
        opciones: [
          { valor: "elegante_gala", etiqueta: "Elegante / Gala", emoji: "✨", descripcion: "Sofisticado y de etiqueta" },
          { valor: "neon_fiesta", etiqueta: "Neón / Fiesta", emoji: "🪩", descripcion: "Colores vivos y baile" },
          { valor: "tropical", etiqueta: "Tropical / Piscina", emoji: "🌴", descripcion: "Al aire libre y fresco" },
          { valor: "vintage", etiqueta: "Vintage / Retro", emoji: "📻", descripcion: "De otra época, con encanto" },
        ],
        requerida: true,
      },
      {
        id: "paleta_colores",
        tipo: "seleccion",
        titulo: "¿Qué paleta de colores prefieres?",
        subtitulo: "Los círculos muestran los colores exactos de tu invitación.",
        opciones: PALETAS_FIESTA,
        requerida: true,
      },
      PREGUNTA_ADORNO,
      {
        id: "dress_code",
        tipo: "seleccion",
        titulo: "¿Hay código de vestimenta?",
        opciones: [
          ...DRESS_CODES,
          { valor: "libre", etiqueta: "Vestimenta libre", emoji: "😎", descripcion: "Que vengan cómodos" },
        ],
      },
    ],
  },
  bHistoria({
    preguntaId: "mensaje_festejado",
    titulo: "Unas palabras del festejado",
    pregunta: "¿Qué quiere decirles a sus invitados?",
    subtitulo: "Por qué es especial este cumpleaños, a quién quiere agradecer… Escríbelo con tus palabras, nosotros lo pulimos.",
    placeholder: "Este año quiero celebrar con quienes más quiero...",
  }),
  bPersonas({
    titulo: "Personas especiales",
    pregunta: "¿A quién quieres nombrar en la invitación?",
    subtitulo: "Familia que organiza, padrinos, corte de honor… Agrega los que quieras. Si prefieres no incluir esta sección, continúa sin llenar nada.",
    rol: "Ej. Organiza la fiesta",
    nombre: "Ej. María Pérez",
  }),
  bFotos({
    titulo: "Fotos",
    pregunta: "Suban las fotos favoritas",
    hashtag: { titulo: "¿Hay hashtag para la fiesta?", subtitulo: "Si no hay, continúa.", placeholder: "Ej. #AndresCumple30" },
  }),
  bMusica(),
  bRsvp("Configura cómo confirmarán tus invitados."),
  bPreguntasRsvp(),
  bAvisos({ titulo: "Ej. Niños", texto: "Ej. La fiesta es solo para adultos." }),
  bCronograma({
    titulo: "Programa de la fiesta",
    pregunta: "Arma el programa de la fiesta",
    ejemplo: "Ej.: 7:00 PM Llegada · 8:00 PM Cena · 9:30 PM Brindis y pastel · 10:00 PM Baile",
    actividad: "Ej. Brindis y pastel",
  }),
  bRegalos({ titulo: "Regalos", pregunta: "¿Dónde pueden aportar o comprar regalos tus invitados?", subtitulo: "Cuentas bancarias, Zelle o listas de regalos. Agrega las que quieras." }),
  bRecordatorio("¡Falta poco! Te espero este sábado en mi cumpleaños. 🎂"),
  ...bPersonalizacion(),
];

// ============================================================
// BABY SHOWER
// ============================================================

const BLOQUES_BABY_SHOWER: Bloque[] = [
  {
    id: "futura_mama",
    titulo: "Quién espera",
    descripcion: "Empecemos por la mamá y el bebé.",
    preguntas: [
      {
        id: "nombre_mama",
        tipo: "texto",
        titulo: "¿Cómo se llama la futura mamá (o los futuros papás)?",
        subtitulo: "Tal como quieren que aparezca en la invitación.",
        placeholder: "Ej. Camila y Lucas",
        requerida: true,
      },
      {
        id: "nombre_bebe",
        tipo: "texto",
        titulo: "¿Ya tiene nombre el bebé?",
        subtitulo: "Si es sorpresa, continúa.",
        placeholder: "Ej. Mateo",
      },
      {
        id: "sexo_bebe",
        tipo: "seleccion",
        titulo: "¿Qué esperan?",
        opciones: [
          { valor: "nina", etiqueta: "Una niña", emoji: "🎀" },
          { valor: "nino", etiqueta: "Un niño", emoji: "🧸" },
          { valor: "sorpresa", etiqueta: "Es sorpresa", emoji: "🎁" },
        ],
      },
      { id: "anfitriones", tipo: "texto", titulo: "¿Quién organiza el baby shower?", subtitulo: "Aparece como «Te invita…».", placeholder: "Ej. Sus amigas y su familia" },
    ],
  },
  {
    id: "fecha_lugar",
    titulo: "Fecha y lugar",
    preguntas: [
      { id: "fecha_fiesta", tipo: "fecha", titulo: "¿Qué día es el baby shower?", requerida: true },
      { id: "hora_fiesta", tipo: "hora", titulo: "¿A qué hora empieza?", requerida: true },
      {
        id: "lugar_fiesta",
        tipo: "textarea",
        titulo: "¿Dónde será?",
        subtitulo: "Nombre del lugar y dirección para el mapa.",
        placeholder: "Ej. Terraza del Club Naco, Santo Domingo",
        requerida: true,
      },
    ],
  },
  {
    id: "estilo",
    titulo: "Tema y estilo",
    preguntas: [
      {
        id: "tema_fiesta",
        tipo: "seleccion",
        titulo: "¿Qué estilo imaginan?",
        opciones: [
          { valor: "tierno", etiqueta: "Tierno y delicado", emoji: "🕊️", descripcion: "Acuarela y colores suaves" },
          { valor: "romantico_floral", etiqueta: "Jardín / floral", emoji: "🌸", descripcion: "Flores y follaje" },
          { valor: "festivo", etiqueta: "Festivo y colorido", emoji: "🎉", descripcion: "Alegre y divertido" },
          { valor: "elegante", etiqueta: "Elegante", emoji: "✨", descripcion: "Sobrio y fino" },
          { valor: "tropical", etiqueta: "Tropical", emoji: "🌴", descripcion: "Fresco y caribeño" },
        ],
        requerida: true,
      },
      {
        id: "paleta_colores",
        tipo: "seleccion",
        titulo: "¿Qué paleta de colores prefieren?",
        subtitulo: "Los círculos muestran los colores exactos de su invitación.",
        opciones: PALETAS_SUAVES,
        requerida: true,
      },
      PREGUNTA_ADORNO,
      { id: "dress_code", tipo: "seleccion", titulo: "¿Hay código de vestimenta?", opciones: [
        { valor: "tematico", etiqueta: "Del color del tema", emoji: "🎀", descripcion: "Todos de rosa, celeste, blanco…" },
        ...DRESS_CODES_LIBRES.filter((o) => o.valor !== "tematico"),
      ] },
      {
        id: "frase_portada",
        tipo: "seleccion",
        titulo: "La frase de portada",
        subtitulo: "Aparece al abrir la invitación. Elige una o escribe la suya.",
        opciones: frases([
          ["Pequeños pies, grandes sueños", "Pequeños pies, grandes sueños", "👣"],
          ["Un milagro viene en camino", "Un milagro viene en camino", "🌟"],
          ["Esperamos con el corazón lleno de amor", "Esperamos con el corazón lleno de amor", "💛"],
          ["Una dulce espera", "Una dulce espera", "🍼"],
        ]),
      },
    ],
  },
  bHistoria({
    preguntaId: "mensaje_papas",
    titulo: "Un mensaje de los futuros papás",
    pregunta: "¿Qué quieren contarles a sus invitados?",
    subtitulo: "Cómo se sintieron al saberlo, lo que sueñan para su bebé, por qué quieren compartirlo con ellos.",
    placeholder: "Estamos felices de compartir que...",
  }),
  bPersonas({
    titulo: "Quién acompaña",
    pregunta: "¿A quiénes quieren nombrar en la invitación?",
    subtitulo: "Abuelas, madrinas, anfitrionas… Agrega los que quieras. Si prefieres no incluir esta sección, continúa sin llenar nada.",
    rol: "Ej. Madrina del bebé",
    nombre: "Ej. Ana Rodríguez",
  }),
  bFotos({
    titulo: "Fotos",
    pregunta: "Suban sus fotos (la ecografía, los papás…)",
    hashtag: { titulo: "¿Tienen un hashtag para el baby shower?", subtitulo: "Si no tienen, continúen.", placeholder: "Ej. #BienvenidoMateo" },
  }),
  bMusica([
    { valor: "acustico", etiqueta: "Acústico suave", emoji: "🎸", descripcion: "Guitarra y voz, íntimo" },
    { valor: "instrumental_romantico", etiqueta: "Nana instrumental", emoji: "🎹", descripcion: "Piano suave" },
    { valor: "festiva", etiqueta: "Alegre", emoji: "🎉", descripcion: "Para celebrar" },
    { valor: "cancion_propia", etiqueta: "Nuestra canción", emoji: "🎧", descripcion: "Indícanos cuál en el siguiente paso" },
  ]),
  bRsvp(),
  bPreguntasRsvp(),
  bAvisos({ titulo: "Ej. Qué llevar", texto: "Ej. Pañales talla 1 y 2 son bienvenidos." }),
  bCronograma({
    titulo: "Programa del baby shower",
    pregunta: "Arma el programa de la tarde",
    ejemplo: "Ej.: 3:00 PM Recibimiento · 3:30 PM Juegos · 4:30 PM Pastel · 5:00 PM Apertura de regalos",
    actividad: "Ej. Juegos",
  }),
  bRegalos({ titulo: "Lista de regalos", pregunta: "¿Dónde pueden comprar o aportar regalos tus invitados?", subtitulo: "Una lista de regalos, una cuenta bancaria o las dos." }),
  bRecordatorio("¡Falta poco para conocer a nuestro bebé! Te esperamos este sábado en el baby shower. 🍼"),
  ...bPersonalizacion(),
];

// ============================================================
// BAUTIZO
// ============================================================

const BLOQUES_BAUTIZO: Bloque[] = [
  {
    id: "bautizado",
    titulo: "Quién se bautiza",
    preguntas: [
      {
        id: "nombre_bautizado",
        tipo: "texto",
        titulo: "¿Cómo se llama quien se bautiza?",
        subtitulo: "Nombre tal como aparecerá en la invitación.",
        placeholder: "Ej. Sofía Valentina",
        requerida: true,
      },
      { id: "anfitriones", tipo: "texto", titulo: "¿Quiénes invitan?", subtitulo: "Aparece como «Te invitan…».", placeholder: "Ej. Sus papás, Ana y Luis" },
    ],
  },
  {
    id: "fecha_lugar",
    titulo: "Fecha y lugares",
    descripcion: "Los datos clave para que nadie se pierda la ceremonia.",
    preguntas: [
      { id: "fecha_bautizo", tipo: "fecha", titulo: "¿Qué día es el bautizo?", requerida: true },
      { id: "hora_ceremonia", tipo: "hora", titulo: "¿A qué hora es la ceremonia?", requerida: true },
      {
        id: "lugar_ceremonia",
        tipo: "textarea",
        titulo: "¿Dónde será la ceremonia?",
        subtitulo: "Nombre de la iglesia y dirección para el mapa.",
        placeholder: "Ej. Catedral Primada de América, Zona Colonial",
        requerida: true,
      },
      { id: "hora_celebracion", tipo: "hora", titulo: "¿A qué hora es la celebración? (si hay)" },
      {
        id: "lugar_celebracion",
        tipo: "textarea",
        titulo: "¿Y la celebración?",
        subtitulo: "Si es en el mismo lugar, escribe «mismo lugar». Si no hay, continúa.",
        placeholder: "Ej. Salón de la familia, Los Prados",
      },
    ],
  },
  {
    id: "estilo",
    titulo: "El estilo de la invitación",
    preguntas: [
      {
        id: "tema_fiesta",
        tipo: "seleccion",
        titulo: "¿Qué estilo imaginan?",
        opciones: [
          { valor: "tierno", etiqueta: "Tierno y delicado", emoji: "🕊️", descripcion: "Acuarela y colores suaves" },
          { valor: "elegante", etiqueta: "Elegante", emoji: "✨", descripcion: "Sobrio y fino" },
          { valor: "romantico_floral", etiqueta: "Floral", emoji: "🌸", descripcion: "Flores y follaje" },
          { valor: "minimalista", etiqueta: "Minimalista", emoji: "◻️", descripcion: "Limpio y sereno" },
        ],
        requerida: true,
      },
      {
        id: "paleta_colores",
        tipo: "seleccion",
        titulo: "¿Qué paleta de colores prefieren?",
        subtitulo: "Los círculos muestran los colores exactos de su invitación.",
        opciones: PALETAS_SUAVES,
        requerida: true,
      },
      PREGUNTA_ADORNO,
      { id: "dress_code", tipo: "seleccion", titulo: "¿Hay código de vestimenta?", opciones: DRESS_CODES_LIBRES },
      {
        id: "frase_portada",
        tipo: "seleccion",
        titulo: "La frase de portada",
        subtitulo: "Aparece al abrir la invitación. Elige una o escribe la suya.",
        opciones: frases([
          ["Dejen que los niños vengan a mí — Mateo 19:14", "Dejen que los niños vengan a mí (Mt. 19:14)", "🕊️"],
          ["Hoy recibe la luz de Cristo", "Hoy recibe la luz de Cristo", "🕯️"],
          ["Un nuevo hijo de Dios", "Un nuevo hijo de Dios", "✝️"],
          ["Con el corazón agradecido, te invitamos a compartir este día", "Con el corazón agradecido, te invitamos…", "💛"],
        ]),
      },
    ],
  },
  bHistoria({
    preguntaId: "mensaje_papas",
    titulo: "Un mensaje de los papás",
    pregunta: "¿Qué quieren contarles a sus invitados?",
    subtitulo: "Qué significa este día para ustedes, por qué eligieron a los padrinos, lo que le desean.",
    placeholder: "Hoy bautizamos a nuestra hija y queremos...",
  }),
  bPersonas({
    titulo: "Padrinos",
    descripcion: "Quienes acompañan en el bautizo tienen su propia sección.",
    pregunta: "¿A quiénes quieren nombrar en la invitación?",
    subtitulo: "Padrinos, madrinas, abuelos… Agrega los que quieras. Si prefieren no incluir esta sección, continúen sin llenar nada.",
    rol: "Ej. Padrino",
    nombre: "Ej. Luis Herrera",
  }),
  bFotos({
    titulo: "Fotos",
    pregunta: "Suban sus fotos favoritas",
    hashtag: { titulo: "¿Tienen un hashtag para el bautizo?", subtitulo: "Si no tienen, continúen.", placeholder: "Ej. #BautizoDeSofia" },
  }),
  bMusica([
    { valor: "instrumental_romantico", etiqueta: "Instrumental suave", emoji: "🎻", descripcion: "Piano y cuerdas" },
    { valor: "acustico", etiqueta: "Acústico", emoji: "🎸", descripcion: "Guitarra y voz, íntimo" },
    { valor: "balada", etiqueta: "Alabanza / balada", emoji: "🎤", descripcion: "Emotiva y cálida" },
    { valor: "cancion_propia", etiqueta: "Su canción", emoji: "🎧", descripcion: "Indícanos cuál en el siguiente paso" },
  ]),
  bRsvp(),
  bPreguntasRsvp(),
  bAvisos({ titulo: "Ej. Niños", texto: "Ej. Habrá un espacio de juegos para los más pequeños." }),
  bCronograma({
    titulo: "Programa del bautizo",
    pregunta: "Arma el programa del día",
    ejemplo: "Ej.: 11:00 AM Ceremonia · 12:30 PM Almuerzo · 2:00 PM Pastel y brindis",
    actividad: "Ej. Ceremonia religiosa",
  }),
  bRegalos({ titulo: "Regalos", pregunta: "¿Dónde pueden aportar o comprar regalos tus invitados?", subtitulo: "Cuentas bancarias, Zelle o listas de regalos. Agrega las que quieras." }),
  bRecordatorio("¡Falta poco! Te esperamos este sábado en el bautizo de Sofía. 🕊️"),
  ...bPersonalizacion(),
];

// ============================================================
// PRIMERA COMUNIÓN
// ============================================================

const BLOQUES_COMUNION: Bloque[] = [
  {
    id: "comulgante",
    titulo: "Quién hace la comunión",
    preguntas: [
      {
        id: "nombre_comulgante",
        tipo: "texto",
        titulo: "¿Cómo se llama quien hace su primera comunión?",
        subtitulo: "Nombre tal como aparecerá en la invitación.",
        placeholder: "Ej. Mateo Andrés",
        requerida: true,
      },
      { id: "anfitriones", tipo: "texto", titulo: "¿Quiénes invitan?", subtitulo: "Aparece como «Te invitan…».", placeholder: "Ej. Sus papás, Ana y Luis" },
    ],
  },
  {
    id: "fecha_lugar",
    titulo: "Fecha y lugares",
    descripcion: "Los datos clave para que nadie se pierda la misa.",
    preguntas: [
      { id: "fecha_comunion", tipo: "fecha", titulo: "¿Qué día es la primera comunión?", requerida: true },
      { id: "hora_ceremonia", tipo: "hora", titulo: "¿A qué hora es la misa?", requerida: true },
      {
        id: "lugar_ceremonia",
        tipo: "textarea",
        titulo: "¿Dónde será la misa?",
        subtitulo: "Nombre de la iglesia y dirección para el mapa.",
        placeholder: "Ej. Parroquia Santa Teresita, Santo Domingo",
        requerida: true,
      },
      { id: "hora_celebracion", tipo: "hora", titulo: "¿A qué hora es la celebración? (si hay)" },
      {
        id: "lugar_celebracion",
        tipo: "textarea",
        titulo: "¿Y la celebración?",
        subtitulo: "Si es en el mismo lugar, escribe «mismo lugar». Si no hay, continúa.",
        placeholder: "Ej. Salón de la familia, Los Prados",
      },
    ],
  },
  {
    id: "estilo",
    titulo: "El estilo de la invitación",
    preguntas: [
      {
        id: "tema_fiesta",
        tipo: "seleccion",
        titulo: "¿Qué estilo imaginan?",
        opciones: [
          { valor: "tierno", etiqueta: "Tierno y delicado", emoji: "🕊️", descripcion: "Acuarela y colores suaves" },
          { valor: "elegante", etiqueta: "Elegante", emoji: "✨", descripcion: "Sobrio y fino" },
          { valor: "romantico_floral", etiqueta: "Floral", emoji: "🌸", descripcion: "Flores y follaje" },
          { valor: "minimalista", etiqueta: "Minimalista", emoji: "◻️", descripcion: "Limpio y sereno" },
        ],
        requerida: true,
      },
      {
        id: "paleta_colores",
        tipo: "seleccion",
        titulo: "¿Qué paleta de colores prefieren?",
        subtitulo: "Los círculos muestran los colores exactos de su invitación.",
        opciones: PALETAS_SUAVES,
        requerida: true,
      },
      PREGUNTA_ADORNO,
      { id: "dress_code", tipo: "seleccion", titulo: "¿Hay código de vestimenta?", opciones: DRESS_CODES_LIBRES },
      {
        id: "frase_portada",
        tipo: "seleccion",
        titulo: "La frase de portada",
        subtitulo: "Aparece al abrir la invitación. Elige una o escribe la suya.",
        opciones: frases([
          ["Dejen que los niños vengan a mí — Mateo 19:14", "Dejen que los niños vengan a mí (Mt. 19:14)", "🕊️"],
          ["Yo soy el pan de vida — Juan 6:35", "Yo soy el pan de vida (Jn. 6:35)", "🍞"],
          ["Hoy Jesús viene a mi corazón por primera vez", "Hoy Jesús viene a mi corazón por primera vez", "✝️"],
          ["Con el corazón agradecido, te invitamos a compartir este día", "Con el corazón agradecido, te invitamos…", "💛"],
        ]),
      },
    ],
  },
  bHistoria({
    preguntaId: "mensaje_papas",
    titulo: "Un mensaje de la familia",
    pregunta: "¿Qué quieren contarles a sus invitados?",
    subtitulo: "Qué significa este día para ustedes, cómo se preparó, lo que le desean.",
    placeholder: "Hoy nuestro hijo recibe por primera vez a Jesús y queremos...",
  }),
  bPersonas({
    titulo: "Quién acompaña",
    descripcion: "Quienes acompañan en la comunión tienen su propia sección.",
    pregunta: "¿A quiénes quieren nombrar en la invitación?",
    subtitulo: "Padrinos, catequista, abuelos… Agrega los que quieras. Si prefieren no incluir esta sección, continúen sin llenar nada.",
    rol: "Ej. Padrino de comunión",
    nombre: "Ej. Luis Herrera",
  }),
  bFotos({
    titulo: "Fotos",
    pregunta: "Suban sus fotos favoritas",
    hashtag: { titulo: "¿Tienen un hashtag para la comunión?", subtitulo: "Si no tienen, continúen.", placeholder: "Ej. #ComunionDeMateo" },
  }),
  bMusica([
    { valor: "instrumental_romantico", etiqueta: "Instrumental suave", emoji: "🎻", descripcion: "Piano y cuerdas" },
    { valor: "acustico", etiqueta: "Acústico", emoji: "🎸", descripcion: "Guitarra y voz, íntimo" },
    { valor: "balada", etiqueta: "Alabanza / balada", emoji: "🎤", descripcion: "Emotiva y cálida" },
    { valor: "cancion_propia", etiqueta: "Su canción", emoji: "🎧", descripcion: "Indícanos cuál en el siguiente paso" },
  ]),
  bRsvp(),
  bPreguntasRsvp(),
  bAvisos({ titulo: "Ej. Niños", texto: "Ej. Habrá un espacio de juegos para los más pequeños." }),
  bCronograma({
    titulo: "Programa de la comunión",
    pregunta: "Arma el programa del día",
    ejemplo: "Ej.: 10:00 AM Misa · 12:00 PM Almuerzo · 2:00 PM Pastel y brindis",
    actividad: "Ej. Misa de primera comunión",
  }),
  bRegalos({ titulo: "Regalos", pregunta: "¿Dónde pueden aportar o comprar regalos tus invitados?", subtitulo: "Una lista de regalos, una cuenta bancaria o las dos." }),
  bRecordatorio("¡Falta poco! Te esperamos este sábado en la primera comunión de Mateo. 🕊️"),
  ...bPersonalizacion(),
];

// ============================================================
// ANIVERSARIO
// ============================================================

const BLOQUES_ANIVERSARIO: Bloque[] = [
  {
    id: "pareja",
    titulo: "La pareja",
    preguntas: [
      {
        id: "nombres_pareja",
        tipo: "texto",
        titulo: "¿Cómo se llaman?",
        subtitulo: "Los nombres tal como aparecerán en la invitación.",
        placeholder: "Ej. Carmen & José",
        requerida: true,
      },
      {
        id: "anios_juntos",
        tipo: "texto",
        titulo: "¿Cuántos años cumplen juntos?",
        subtitulo: "Solo el número. Si es uno de los clásicos (25, 50…) la invitación dice «Bodas de Plata», «Bodas de Oro».",
        placeholder: "Ej. 25",
      },
      { id: "anfitriones", tipo: "texto", titulo: "¿Quiénes invitan?", subtitulo: "Aparece como «Te invitan…». Si son ustedes, continúen.", placeholder: "Ej. Sus hijos, Ana y Luis" },
    ],
  },
  {
    id: "fecha_lugar",
    titulo: "Fecha y lugares",
    descripcion: "Los datos clave para que nadie se pierda la celebración.",
    preguntas: [
      { id: "fecha_aniversario", tipo: "fecha", titulo: "¿Qué día es la celebración?", requerida: true },
      { id: "hora_ceremonia", tipo: "hora", titulo: "¿A qué hora es la misa o renovación de votos? (si hay)" },
      {
        id: "lugar_ceremonia",
        tipo: "textarea",
        titulo: "¿Dónde será la misa o renovación de votos?",
        subtitulo: "Si no hay ceremonia, continúen.",
        placeholder: "Ej. Iglesia San Estanislao, Altos de Chavón",
      },
      { id: "hora_celebracion", tipo: "hora", titulo: "¿A qué hora es la celebración?", requerida: true },
      {
        id: "lugar_celebracion",
        tipo: "textarea",
        titulo: "¿Dónde será la celebración?",
        subtitulo: "Nombre del lugar y dirección para el mapa. Si es el mismo de la ceremonia, escribe «mismo lugar».",
        placeholder: "Ej. Salón Los Almendros, Casa de Campo",
        requerida: true,
      },
    ],
  },
  {
    id: "estilo",
    titulo: "El estilo de la invitación",
    preguntas: [
      {
        id: "tema_fiesta",
        tipo: "seleccion",
        titulo: "¿Qué estilo imaginan?",
        opciones: [
          { valor: "clasico_elegante", etiqueta: "Clásico elegante", emoji: "🥂", descripcion: "Atemporal, sobrio y fino" },
          { valor: "romantico_floral", etiqueta: "Romántico floral", emoji: "🌸", descripcion: "Flores, suavidad y detalle" },
          { valor: "minimalista", etiqueta: "Minimalista moderno", emoji: "◻️", descripcion: "Limpio, tipografía protagonista" },
          { valor: "tropical", etiqueta: "Tropical", emoji: "🌴", descripcion: "Verde, caribeño y fresco" },
        ],
        requerida: true,
      },
      {
        id: "paleta_colores",
        tipo: "seleccion",
        titulo: "¿Qué paleta de colores prefieren?",
        subtitulo: "Los círculos muestran los colores exactos de su invitación.",
        opciones: PALETAS_BODA,
        requerida: true,
      },
      PREGUNTA_ADORNO,
      { id: "dress_code", tipo: "seleccion", titulo: "¿Hay código de vestimenta?", opciones: DRESS_CODES_LIBRES },
      {
        id: "frase_portada",
        tipo: "seleccion",
        titulo: "La frase de portada",
        subtitulo: "Aparece al abrir la invitación. Elige una o escriban la suya.",
        opciones: frases([
          ["Y seguimos eligiéndonos cada día", "Y seguimos eligiéndonos cada día", "💍"],
          ["Años de historia, toda una vida de amor", "Años de historia, toda una vida de amor", "❤️"],
          ["Gracias por caminar juntos todos estos años", "Gracias por caminar juntos todos estos años", "🥂"],
          ["El amor que se cuida, perdura", "El amor que se cuida, perdura", "🌿"],
        ]),
      },
    ],
  },
  bHistoria({
    preguntaId: "historia_pareja",
    titulo: "Su historia",
    pregunta: "Cuéntennos su historia",
    subtitulo: "Cómo se conocieron, lo que han vivido, lo que significa celebrar estos años. Un par de párrafos bastan.",
    placeholder: "Nos conocimos hace muchos años y desde entonces...",
  }),
  bPersonas({
    titulo: "Quién acompaña",
    descripcion: "La familia y quienes los acompañan tienen su propia sección.",
    pregunta: "¿A quiénes quieren nombrar en la invitación?",
    subtitulo: "Hijos, nietos, padrinos de boda… Agreguen los que quieran. Si prefieren no incluir esta sección, continúen sin llenar nada.",
    rol: "Ej. Hijos",
    nombre: "Ej. Ana y Luis Herrera",
  }),
  bFotos({
    titulo: "Fotos",
    pregunta: "Suban sus fotos favoritas",
    subtitulo: "Una foto de la boda y las de estos años quedan muy bien juntas. La primera será la portada.",
    hashtag: { titulo: "¿Tienen un hashtag para el aniversario?", subtitulo: "Si no tienen, continúen.", placeholder: "Ej. #CarmenYJose25" },
  }),
  bMusica([
    { valor: "instrumental_romantico", etiqueta: "Instrumental romántico", emoji: "🎻", descripcion: "Piano y cuerdas" },
    { valor: "acustico", etiqueta: "Acústico", emoji: "🎸", descripcion: "Guitarra y voz, íntimo" },
    { valor: "balada", etiqueta: "Balada", emoji: "🎤", descripcion: "Emotiva y cálida" },
    { valor: "cancion_propia", etiqueta: "Nuestra canción", emoji: "🎧", descripcion: "Indícanos cuál en el siguiente paso" },
  ]),
  bRsvp(),
  bPreguntasRsvp(),
  bAvisos({ titulo: "Ej. Parqueo", texto: "Ej. Hay parqueo gratuito frente al salón." }),
  bCronograma({
    titulo: "Programa de la celebración",
    pregunta: "Arma el programa del día",
    ejemplo: "Ej.: 5:00 PM Misa · 7:00 PM Cena · 9:00 PM Brindis y vals",
    actividad: "Ej. Renovación de votos",
  }),
  bRegalos({ titulo: "Regalos", pregunta: "¿Dónde pueden aportar o comprar regalos tus invitados?", subtitulo: "Una lista de regalos, una cuenta bancaria o las dos." }),
  bRecordatorio("¡Falta poco! Te esperamos este sábado para celebrar juntos. 🥂"),
  ...bPersonalizacion(),
];

// ============================================================
// GRADUACIÓN
// ============================================================

const BLOQUES_GRADUACION: Bloque[] = [
  {
    id: "graduado",
    titulo: "Quién se gradúa",
    preguntas: [
      {
        id: "nombre_graduado",
        tipo: "texto",
        titulo: "¿Cómo se llama quien se gradúa?",
        subtitulo: "Nombre tal como aparecerá en la invitación.",
        placeholder: "Ej. Dra. Camila Rodríguez",
        requerida: true,
      },
      {
        id: "titulo_obtenido",
        tipo: "texto",
        titulo: "¿Qué título o nivel obtiene?",
        placeholder: "Ej. Licenciatura en Medicina · Bachiller · Maestría en Finanzas",
        requerida: true,
      },
      { id: "institucion", tipo: "texto", titulo: "¿En qué institución?", placeholder: "Ej. Universidad Iberoamericana (UNIBE)" },
      { id: "anfitriones", tipo: "texto", titulo: "¿Quiénes invitan?", subtitulo: "Si invita solo el graduado, continúa.", placeholder: "Ej. Su familia" },
    ],
  },
  {
    id: "fecha_lugar",
    titulo: "Fecha y lugares",
    descripcion: "Los datos clave para que nadie se pierda la ceremonia.",
    preguntas: [
      { id: "fecha_graduacion", tipo: "fecha", titulo: "¿Qué día es la graduación?", requerida: true },
      { id: "hora_ceremonia", tipo: "hora", titulo: "¿A qué hora es la ceremonia?", requerida: true },
      {
        id: "lugar_ceremonia",
        tipo: "textarea",
        titulo: "¿Dónde será la ceremonia?",
        subtitulo: "Nombre del lugar y dirección para el mapa.",
        placeholder: "Ej. Teatro Nacional Eduardo Brito, Santo Domingo",
        requerida: true,
      },
      { id: "hora_celebracion", tipo: "hora", titulo: "¿A qué hora es la celebración? (si hay)" },
      {
        id: "lugar_celebracion",
        tipo: "textarea",
        titulo: "¿Y la celebración?",
        subtitulo: "Si es en el mismo lugar, escribe «mismo lugar». Si no hay, continúa.",
        placeholder: "Ej. Restaurante Mesón de la Cava",
      },
    ],
  },
  {
    id: "estilo",
    titulo: "El estilo de la invitación",
    preguntas: [
      {
        id: "tema_fiesta",
        tipo: "seleccion",
        titulo: "¿Qué estilo imaginas?",
        opciones: [
          { valor: "elegante", etiqueta: "Elegante / académico", emoji: "🎓", descripcion: "Sobrio y con presencia" },
          { valor: "moderno", etiqueta: "Moderno", emoji: "◻️", descripcion: "Limpio, tipografía protagonista" },
          { valor: "neon_fiesta", etiqueta: "Fiesta de graduación", emoji: "🪩", descripcion: "Colores vivos y baile" },
          { valor: "festivo", etiqueta: "Festivo y colorido", emoji: "🎉", descripcion: "Alegre y cercano" },
        ],
        requerida: true,
      },
      {
        id: "paleta_colores",
        tipo: "seleccion",
        titulo: "¿Qué paleta de colores prefieres?",
        subtitulo: "Los círculos muestran los colores exactos de tu invitación. Puedes elegir los de tu universidad.",
        opciones: PALETAS_FIESTA,
        requerida: true,
      },
      PREGUNTA_ADORNO,
      { id: "dress_code", tipo: "seleccion", titulo: "¿Hay código de vestimenta?", opciones: DRESS_CODES_LIBRES },
      {
        id: "frase_portada",
        tipo: "seleccion",
        titulo: "La frase de portada",
        subtitulo: "Aparece al abrir la invitación. Elige una o escribe la suya.",
        opciones: frases([
          ["Lo logramos", "Lo logramos", "🎓"],
          ["Cada final es un nuevo comienzo", "Cada final es un nuevo comienzo", "🌅"],
          ["El éxito es la suma de pequeños esfuerzos repetidos día tras día", "El éxito es la suma de pequeños esfuerzos", "💪"],
          ["Sueña, trabaja, logra", "Sueña, trabaja, logra", "✨"],
        ]),
      },
    ],
  },
  bHistoria({
    preguntaId: "trayectoria_graduado",
    titulo: "Su camino hasta aquí",
    pregunta: "¿Qué quiere contarles a sus invitados?",
    subtitulo: "Lo que fue el camino, a quién quiere agradecer, lo que viene. Escríbelo con tus palabras, nosotros lo pulimos.",
    placeholder: "Llegar hasta aquí no fue fácil, y quiero agradecer a...",
  }),
  bPersonas({
    titulo: "Agradecimientos",
    pregunta: "¿A quiénes quiere nombrar en la invitación?",
    subtitulo: "Padres, mentores, compañeros… Agrega los que quieras. Si prefieres no incluir esta sección, continúa sin llenar nada.",
    rol: "Ej. Mentora",
    nombre: "Ej. Dra. Marta Gómez",
  }),
  bFotos({
    titulo: "Fotos",
    pregunta: "Suban sus fotos favoritas",
    hashtag: { titulo: "¿Hay hashtag para la graduación?", subtitulo: "Si no hay, continúa.", placeholder: "Ej. #CamilaGraduada" },
  }),
  bMusica(),
  bRsvp(),
  bPreguntasRsvp(),
  bAvisos({ titulo: "Ej. Boletos de la ceremonia", texto: "Ej. Cada graduado tiene 4 entradas. Confirma para reservar la tuya." }),
  bCronograma({
    titulo: "Programa de la graduación",
    pregunta: "Arma el programa del día",
    ejemplo: "Ej.: 10:00 AM Ceremonia · 1:00 PM Almuerzo · 3:00 PM Brindis",
    actividad: "Ej. Ceremonia de graduación",
  }),
  bRegalos({ titulo: "Regalos", pregunta: "¿Dónde pueden aportar o comprar regalos tus invitados?", subtitulo: "Cuentas bancarias, Zelle o listas de regalos. Agrega las que quieras." }),
  bRecordatorio("¡Falta poco! Te espero este sábado en mi graduación. 🎓"),
  ...bPersonalizacion(),
];

// ============================================================
// EMPRESARIAL
// ============================================================
// La agenda, el registro y los ponentes son secciones del plan como las de
// cualquier evento. El control de acceso con QR NO se pregunta: el QR del
// sistema es por invitación (hogar) y lo usa el anfitrión en la puerta; no es
// un pase por asistente con registro, que es lo que pediría un congreso.

const BLOQUES_EMPRESARIAL: Bloque[] = [
  {
    id: "empresa",
    titulo: "La empresa y el evento",
    preguntas: [
      {
        id: "nombre_empresa",
        tipo: "texto",
        titulo: "¿Cuál es el nombre de la empresa u organización?",
        placeholder: "Ej. Vitrexi Technologies",
        requerida: true,
      },
      {
        id: "nombre_evento",
        tipo: "texto",
        titulo: "¿Cómo se llama el evento?",
        placeholder: "Ej. Gala Anual de Innovación 2026",
        requerida: true,
      },
      {
        id: "tipo_evento_corp",
        tipo: "seleccion",
        titulo: "¿Qué tipo de evento es?",
        opciones: [
          { valor: "conferencia", etiqueta: "Conferencia", emoji: "🎤", descripcion: "Charlas y ponentes" },
          { valor: "gala", etiqueta: "Gala / Cena", emoji: "🥂", descripcion: "Celebración de etiqueta" },
          { valor: "aniversario", etiqueta: "Aniversario", emoji: "🎊", descripcion: "Celebración corporativa" },
          { valor: "lanzamiento", etiqueta: "Lanzamiento", emoji: "🚀", descripcion: "Producto, marca o local" },
        ],
        requerida: true,
      },
    ],
  },
  {
    id: "fecha_lugar",
    titulo: "Fecha y lugar",
    preguntas: [
      { id: "fecha_evento_corp", tipo: "fecha", titulo: "¿Qué día es el evento?", requerida: true },
      { id: "hora_evento_corp", tipo: "hora", titulo: "¿A qué hora inicia?", requerida: true },
      {
        id: "lugar_evento_corp",
        tipo: "textarea",
        titulo: "¿Dónde se realizará?",
        subtitulo: "Nombre del lugar, salón y dirección. Incluye indicaciones de parqueo si las hay.",
        placeholder: "Ej. Hotel El Embajador, Salón Embassy — Av. Sarasota #65. Parqueo con valet incluido.",
        requerida: true,
      },
    ],
  },
  {
    id: "marca",
    titulo: "Identidad de marca",
    preguntas: [
      {
        id: "logo_empresa",
        tipo: "fotos",
        titulo: "Sube el logo de la empresa",
        subtitulo: "Preferiblemente en PNG con fondo transparente o en alta resolución.",
        maxArchivos: 2,
      },
      {
        id: "paleta_colores",
        tipo: "seleccion",
        titulo: "¿Qué paleta usamos?",
        subtitulo: "Podemos seguir la identidad de tu marca o proponer una elegante.",
        opciones: [
          {
            valor: "colores_marca",
            etiqueta: "Los colores de nuestra marca",
            emoji: "🏢",
            descripcion: "Los tomamos del logo que subiste",
          },
          ...PALETAS_CORPORATIVAS,
        ],
      },
    ],
  },
  bHistoria({
    preguntaId: "sobre_el_evento",
    titulo: "Sobre el evento",
    descripcion: "Unas líneas para que los invitados sepan qué esperar.",
    pregunta: "¿Qué quieres contarles a los invitados?",
    subtitulo: "El propósito del evento, qué van a vivir, por qué no deben faltar.",
    placeholder: "Este año celebramos...",
  }),
  {
    id: "ponentes",
    titulo: "Ponentes o invitados especiales",
    requiere: sec("padrinos"),
    preguntas: [
      {
        id: "lista_ponentes",
        tipo: "lista",
        titulo: "¿Quiénes son los ponentes o invitados de honor?",
        subtitulo: "Si tienes sus fotos, súbelas en el siguiente paso.",
        campos: [
          { id: "nombre", etiqueta: "Nombre", placeholder: "Ej. Ing. María Gómez" },
          { id: "cargo", etiqueta: "Cargo o rol", placeholder: "Ej. CEO, Vitrexi Technologies" },
        ],
        textoAgregar: "Agregar ponente",
      },
      {
        id: "fotos_ponentes",
        tipo: "fotos",
        titulo: "Fotos de los ponentes (opcional)",
        subtitulo: "Preferiblemente retratos profesionales, en el mismo orden de la lista.",
      },
    ],
  },
  bFotos({
    titulo: "Fotos y hashtag del evento",
    pregunta: "Fotos del evento o de la empresa",
    hashtag: { titulo: "¿Hay hashtag oficial del evento?", subtitulo: "Si no hay, continúa.", placeholder: "Ej. #GalaInnovacion2026" },
  }),
  bMusica([
    { valor: "instrumental", etiqueta: "Instrumental elegante", emoji: "🎻", descripcion: "Sobrio y de fondo" },
    { valor: "acustico", etiqueta: "Acústico", emoji: "🎸", descripcion: "Cercano y cálido" },
    { valor: "festiva", etiqueta: "Dinámica", emoji: "🎉", descripcion: "Con energía" },
  ]),
  bRsvp("Configura cómo confirmarán los asistentes."),
  {
    id: "registro",
    titulo: "Registro de asistentes",
    requiere: sec("rsvp"),
    preguntas: [
      {
        id: "datos_registro",
        tipo: "seleccion",
        titulo: "¿Qué datos necesitan de cada asistente al confirmar?",
        subtitulo: "Marca todos los que apliquen.",
        multiple: true,
        opciones: [
          { valor: "nombre", etiqueta: "Nombre completo", emoji: "👤" },
          { valor: "empresa", etiqueta: "Empresa", emoji: "🏢" },
          { valor: "cargo", etiqueta: "Cargo", emoji: "💼" },
          { valor: "email", etiqueta: "Correo electrónico", emoji: "📧" },
          { valor: "telefono", etiqueta: "Teléfono", emoji: "📱" },
        ],
      },
    ],
  },
  bPreguntasRsvp(),
  bAvisos({ titulo: "Ej. Parqueo", texto: "Ej. Parqueo con valet incluido en la entrada del hotel." }),
  bRegalos({
    titulo: "Aportes y donaciones",
    pregunta: "¿Hay cuentas o enlaces para aportes o donaciones?",
    subtitulo: "Si el evento recibe aportes (una causa, un patrocinio, una rifa), agrégalos aquí. Si no aplica, continúa.",
  }),
  bCronograma({
    titulo: "Agenda del evento",
    pregunta: "Construye la agenda del evento",
    ejemplo: "Ej.: 6:30 PM Registro · 7:00 PM Apertura · 8:00 PM Cena · 9:00 PM Premiaciones",
    actividad: "Ej. Registro y bienvenida",
    agregar: "Agregar punto de agenda",
  }),
  bRecordatorio("¡Falta poco! Te esperamos mañana a las 6:30 PM. Recuerda llevar tu confirmación."),
  ...bPersonalizacion(),
];

// ============================================================
// OTRO
// ============================================================

const BLOQUES_OTRO: Bloque[] = [
  {
    id: "evento",
    titulo: "Tu celebración",
    preguntas: [
      {
        id: "nombre_evento",
        tipo: "texto",
        titulo: "¿Qué estamos celebrando?",
        subtitulo: "Ej.: Despedida de soltera, aniversario de bodas, reunión familiar, inauguración…",
        placeholder: "Ej. Aniversario de bodas de Rosa y Pedro",
        requerida: true,
      },
      {
        id: "anfitriones",
        tipo: "texto",
        titulo: "¿Quiénes invitan?",
        placeholder: "Ej. Familia Pérez Rodríguez",
      },
    ],
  },
  {
    id: "fecha_lugar",
    titulo: "Fecha y lugar",
    preguntas: [
      { id: "fecha_fiesta", tipo: "fecha", titulo: "¿Qué día es?", requerida: true },
      { id: "hora_fiesta", tipo: "hora", titulo: "¿A qué hora?", requerida: true },
      {
        id: "lugar_fiesta",
        tipo: "textarea",
        titulo: "¿Dónde será?",
        subtitulo: "Nombre del lugar y dirección para el mapa.",
        requerida: true,
      },
    ],
  },
  {
    id: "estilo",
    titulo: "Estilo",
    preguntas: [
      {
        id: "estilo_diseno",
        tipo: "seleccion",
        titulo: "¿Qué estilo imaginas para la invitación?",
        opciones: [
          { valor: "elegante", etiqueta: "Elegante", emoji: "✨" },
          { valor: "tierno", etiqueta: "Tierno / Delicado", emoji: "🕊️" },
          { valor: "festivo", etiqueta: "Festivo / Colorido", emoji: "🎉" },
          { valor: "minimalista", etiqueta: "Minimalista", emoji: "◻️" },
        ],
      },
      {
        id: "paleta_colores",
        tipo: "seleccion",
        titulo: "¿Paleta de colores?",
        subtitulo: "Los círculos muestran los colores exactos de tu invitación.",
        opciones: PALETAS_SUAVES,
      },
      PREGUNTA_ADORNO,
      {
        id: "dress_code",
        tipo: "seleccion",
        titulo: "¿Código de vestimenta?",
        opciones: [
          ...DRESS_CODES,
          { valor: "libre", etiqueta: "Vestimenta libre", emoji: "😎" },
        ],
      },
    ],
  },
  bHistoria({
    preguntaId: "mensaje_anfitrion",
    titulo: "Unas palabras de los anfitriones",
    pregunta: "¿Qué quieren contarles a sus invitados?",
    subtitulo: "Por qué lo celebran, qué significa para ustedes.",
    placeholder: "Queremos compartir este día contigo porque...",
  }),
  bPersonas({
    titulo: "Personas especiales",
    pregunta: "¿A quién quieres nombrar en la invitación?",
    subtitulo: "Anfitriones, homenajeados… Agrega los que quieras. Si prefieres no incluir esta sección, continúa sin llenar nada.",
    rol: "Ej. Homenajeada",
    nombre: "Ej. Rosa Martínez",
  }),
  bFotos({
    titulo: "Fotos",
    pregunta: "Suban las fotos favoritas",
    hashtag: { titulo: "¿Hay hashtag para el evento?", subtitulo: "Si no hay, continúa.", placeholder: "Ej. #FiestaDeRosa" },
  }),
  bMusica(),
  bRsvp(),
  bPreguntasRsvp(),
  bAvisos({ titulo: "Ej. Parqueo", texto: "Ej. Hay parqueo gratuito frente al local." }),
  bCronograma({
    titulo: "Programa",
    pregunta: "Arma el programa del día",
    ejemplo: "Ej.: 5:00 PM Recibimiento · 6:00 PM Brindis · 7:00 PM Cena",
    actividad: "Ej. Brindis",
  }),
  bRegalos({ titulo: "Regalos", pregunta: "¿Dónde pueden aportar o comprar regalos tus invitados?", subtitulo: "Cuentas bancarias, Zelle o listas de regalos. Agrega las que quieras." }),
  bRecordatorio("¡Falta poco! Te esperamos este sábado. 🎉"),
  ...bPersonalizacion(),
];

/** Añade «Qué ponerse» después del estilo, si el evento pregunta la vestimenta. */
function conVestimenta(bloques: Bloque[]): Bloque[] {
  const i = bloques.findIndex((b) => b.preguntas.some((p) => p.id === "dress_code"));
  if (i < 0) return bloques;
  return [...bloques.slice(0, i + 1), bVestimenta(), ...bloques.slice(i + 1)];
}

/**
 * LA UBICACIÓN, EN DOS PASOS (regla del dueño)
 * =============================================
 * Cada pregunta de lugar (`lugar_*`) pide el NOMBRE y la DIRECCIÓN escritos; justo después se añade
 * `mapa_*` con el ENLACE DE GOOGLE MAPS (Compartir → Copiar enlace). Si el cliente no lo pega, su invitación
 * muestra solo la dirección, sin mapa (lib/mapa.ts). Se aplica a todos los eventos de una vez para que
 * ninguno se quede con la pregunta vieja, y la respuesta `mapa_x` siempre acompaña a `lugar_x`.
 */
const SUBTITULO_LUGAR =
  "Escribe primero el NOMBRE del lugar y, en la línea de abajo, su DIRECCIÓN, tal como quieres que la lean tus invitados.";

function conMapas(bloques: Bloque[]): Bloque[] {
  return bloques.map((b) => ({
    ...b,
    preguntas: b.preguntas.flatMap((p) => {
      if (!p.id.startsWith("lugar_") || p.tipo !== "textarea") return [p];
      const sufijo = p.id.slice("lugar_".length);
      // «Si es el mismo lugar…» ya lo decía la pregunta original: se conserva esa frase.
      const mismoLugar = (p.subtitulo ?? "").split(/(?<=\.)\s+/).find((f) => /mismo lugar/i.test(f));
      const opcional = !p.requerida;
      return [
        { ...p, subtitulo: mismoLugar ? `${SUBTITULO_LUGAR} ${mismoLugar}` : SUBTITULO_LUGAR },
        {
          id: `mapa_${sufijo}`,
          tipo: "texto" as const,
          formato: "enlace_mapa" as const,
          titulo: "Enlace de Google Maps de ese lugar",
          subtitulo:
            "Abre Google Maps, busca el lugar, toca «Compartir» → «Copiar enlace» y pégalo aquí. " +
            "⚠️ Si no lo pegas, tu invitación mostrará solo la dirección que escribiste, sin mapa." +
            (opcional ? " Si es el mismo lugar de antes, déjalo vacío." : ""),
          placeholder: "https://maps.app.goo.gl/…",
          requerida: false,
          ...(p.si ? { si: p.si } : {}),
        },
      ];
    }),
  }));
}

export const FORMULARIOS: Record<TipoEvento, Bloque[]> = {
  boda: conVestimenta(conMapas(BLOQUES_BODA)),
  xv_anos: conVestimenta(conMapas(BLOQUES_XV)),
  cumpleanos: conVestimenta(conMapas(BLOQUES_CUMPLEANOS)),
  baby_shower: conVestimenta(conMapas(BLOQUES_BABY_SHOWER)),
  bautizo: conVestimenta(conMapas(BLOQUES_BAUTIZO)),
  comunion: conVestimenta(conMapas(BLOQUES_COMUNION)),
  aniversario: conVestimenta(conMapas(BLOQUES_ANIVERSARIO)),
  graduacion: conVestimenta(conMapas(BLOQUES_GRADUACION)),
  empresarial: conVestimenta(conMapas(BLOQUES_EMPRESARIAL)),
  otro: conVestimenta(conMapas(BLOQUES_OTRO)),
};


/**
 * El texto de la pregunta de fotos según lo que el plan permite. Con UNA foto (Esencial) no se piden «sus
 * fotos favoritas»: se pide la imagen principal, y se dice que es la única. Con un tope mayor se dice cuál es.
 * Pura: la usa la pantalla del cliente y las pruebas.
 */
export function ajustarPreguntaDeFotos(pregunta: Pregunta, limite: number | null): Pregunta {
  if (pregunta.tipo !== "fotos" || pregunta.aceptaVideo || pregunta.maxArchivos !== undefined) return pregunta;
  if (limite === 1) {
    return {
      ...pregunta,
      titulo: "Sube tu imagen principal",
      subtitulo:
        "Tu plan incluye una imagen: será la portada de tu invitación. Elige la mejor, en buena resolución. " +
        "Si quieres más fotos, puedes pasarte a un plan con galería.",
    };
  }
  if (limite !== null && limite > 1) {
    const base = pregunta.subtitulo ?? "";
    return { ...pregunta, subtitulo: `${base}${base ? " " : ""}Tu plan incluye hasta ${limite} fotos.` };
  }
  return pregunta;
}
