import type { Canal } from "./canales";
// Tipos compartidos de Invifty Studio

/**
 * Cada tipo tiene su propio formulario (config/formularios.ts). `otro` es
 * para lo que no encaja en los demás: despedidas, aniversarios, reuniones…
 */
export type TipoEvento =
  | "boda" | "xv_anos" | "cumpleanos" | "baby_shower" | "bautizo" | "comunion" | "aniversario" | "graduacion" | "empresarial" | "otro";
export type Plan = "esencial" | "popular" | "premium" | "luxury";

/**
 * Una sección que el plan del cliente NO incluye y se le habilitó aparte.
 *  - "regalo":  cortesía de Invifty, sin costo.
 *  - "cobrada": se acordó un precio por ella (`monto`, en pesos).
 * Vive en `pedidos.cortesias`; nunca cambia el plan ni el contrato congelado.
 */
export interface Cortesia {
  /** Id de la sección (ver lib/secciones.ts). */
  seccion: string;
  origen: "regalo" | "cobrada";
  /** Solo en las cobradas: lo que se sumó al precio del pedido. */
  monto: number | null;
  nota: string;
  /** Correo de quien la otorgó. */
  por: string | null;
  /** Cuándo (ISO). */
  en: string;
}

export type EstadoPedido =
  | "nuevo"
  | "formulario_enviado"
  | "formulario_completado"
  | "en_diseno"
  | "revision_cliente"
  | "entregada"
  | "activa"
  | "vencida"
  | "cancelado";

export type EstadoFormulario = "pendiente" | "en_progreso" | "completado";

export interface Cliente {
  id: string;
  nombre: string;
  telefono: string | null;
  email: string | null;
  como_nos_conocio: string | null;
  creado_en: string;
}

export interface Pedido {
  id: string;
  cliente_id: string;
  tipo_evento: TipoEvento;
  plan: Plan;
  extras: string[];
  fecha_evento: string | null;
  estado: EstadoPedido;
  precio: number;
  url_entregada: string | null;
  fecha_entrega: string | null;
  fecha_vencimiento: string | null;
  /** Cuándo se avisó al equipo de que esta invitación está por vencer. */
  aviso_vencimiento_en: string | null;
  notas: string | null;
  /** Agencia por cuyo enlace llegó el cliente (si llegó por el espacio de plantillas). */
  agencia_id?: string | null;
  /** A cuánto vendió la agencia esta invitación (lo declara ella); null = sin dato. */
  precio_venta_agencia?: number | null;
  /** Lo que le costó a la agencia el cupo gastado, congelado al gastarlo. */
  costo_cupo?: number | null;
  /** Plan del cupo que tiene gastado (null = ninguno). */
  cupo_plan?: Plan | null;
  /**
   * 'equipo' = lo creó el panel; 'catalogo' = el cliente eligió plantilla solo;
   * 'paypal' = llegó de pagar con PayPal en Invifty Web (pago por verificar).
   */
  origen?: "equipo" | "catalogo" | "paypal";
  /** Id de la plantilla que escogió (del sistema o una HTML aprobada). */
  plantilla_elegida?: string | null;
  /** De dónde vino el cliente (lib/canales.ts). Los pedidos viejos son «sin_clasificar». */
  canal?: Canal;
  canal_detalle?: string | null;
  utm?: Record<string, string>;
  lead_id?: string | null;
  primer_contacto_en?: string | null;
  canal_corregido_en?: string | null;
  canal_corregido_por?: string | null;
  canal_corregido_motivo?: string | null;
  creado_en: string;
  actualizado_en: string;
}

export interface Pago {
  id: string;
  pedido_id: string;
  monto: number;
  metodo: string | null;
  nota: string | null;
  tipo: "pago" | "reembolso" | "ajuste";
  /** Un pago anulado se tacha, no se borra: el balance lo ignora (lib/pagos.ts). */
  anulado_en: string | null;
  anulado_por: string | null;
  motivo_anulacion: string | null;
  /** Número de transferencia/Zelle, para cruzar con el banco. */
  referencia: string | null;
  /** Cuándo ENTRÓ el dinero (no cuándo se anotó). */
  fecha_efectiva: string | null;
  usuario_id: string | null;
  usuario_email: string | null;
  clave_idempotencia: string | null;
  /** Ruta del voucher en el bucket privado (comprobantes/<pedido>/...). */
  comprobante_ruta: string | null;
  fecha: string;
}

export interface Formulario {
  id: string;
  pedido_id: string;
  token: string;
  estado: EstadoFormulario;
  respuestas: Record<string, unknown>;
  fecha_completado: string | null;
  creado_en: string;
  actualizado_en: string;
}

/** Interesado llegado desde la web pública (POST /api/public/leads). */
export type EstadoLead = "nuevo" | "contactado" | "calificado" | "convertido" | "perdido";

export interface Lead {
  id: string;
  nombre: string;
  telefono: string;
  tipo_evento: string;
  fecha_evento: string | null;
  plan_id: Plan | null;
  demo_slug: string | null;
  mensaje: string | null;
  idioma: string;
  fuente: string;
  utm: Record<string, string>;
  consentimiento: boolean;
  clave_idempotencia: string;
  estado: EstadoLead;
  cliente_id: string | null;
  convertido_en: string | null;
  convertido_por: string | null;
  /** Agencia por cuyo enlace llegó (ya comprobada en la base) y canal resuelto. */
  agencia_id?: string | null;
  canal?: Canal | null;
  creado_en: string;
  actualizado_en: string;
}

/** Marca de "esta invitación se enseña de demo en la web" (GET /api/public/demos). */
export interface Demo {
  id: string;
  invitacion_id: string;
  tipo_evento: string;
  plan_minimo: Plan;
  orden: number;
  destacada: boolean;
  activa: boolean;
  idioma: string;
  creado_en: string;
}

export interface PedidoConCliente extends Pedido {
  clientes: Cliente;
}

export interface FotoSubida {
  nombre: string;
  ruta: string;
  url?: string;
}

/**
 * Foto ya lista para mostrarse en una invitación, con sus dos tamaños:
 * `url` es la versión a pantalla completa y `urlMiniatura` la de la
 * cuadrícula. En fotos subidas antes de las versiones ligeras, ambas
 * apuntan al mismo original.
 */
export interface FotoInvitacion {
  nombre: string;
  url?: string;
  urlMiniatura?: string;
}

export type EstadoInvitacion = "borrador" | "publicada";

/** Cuánto adorno lleva la invitación. */
export type DensidadOrnamental = "sobrio" | "equilibrado" | "extravagante";

/** Contenido editable de una invitación generada (columna datos, JSONB). */
export interface DatosInvitacion {
  titulo: string;            // "Camila & Lucas" / "Mis 15 Años — Valeria"
  subtitulo: string;         // "¡Nos casamos!" / "Te invitamos a celebrar"
  frase: string;             // frase o versículo de portada
  fechaEvento: string;       // YYYY-MM-DD
  horaEvento: string;        // HH:MM
  /**
   * `mapaUrl`: el enlace de Google Maps que pegó el cliente. SIN él no hay mapa ni botones para llegar:
   * solo la dirección escrita (ver lib/mapa.ts).
   */
  lugares: { nombre: string; detalle: string; mapaUrl?: string }[];
  dressCode: string;
  paleta: string;            // id de paleta (ver config/diseno.ts)
  historia: string;
  cronograma: { hora: string; actividad: string }[];
  regalos: { titulo: string; detalle: string }[];
  rsvp: {
    whatsapp: string;        // número que recibe los avisos de confirmación ("" si las ve en su panel)
    /**
     * Cómo eligió el cliente recibir las confirmaciones (lib/acceso-anfitrion.ts). "panel" = sin
     * número de WhatsApp: los invitados confirman y queda guardado, sin abrir WhatsApp.
     */
    canal?: "whatsapp" | "panel";
    /**
     * Más números que reciben los avisos de confirmación, además del principal (hasta 5 en total).
     * Cada invitado ve un botón de aviso por número: un enlace de WhatsApp solo abre un chat.
     */
    whatsappAdicionales?: { nombre: string; numero: string }[];
    fechaLimite: string;
    acompanantes: boolean;
    /**
     * Preguntas extra configurables (menú, alergias, transporte o
     * propias del evento). Solo se pregunta lo que el equipo activa:
     * "no pedir información innecesaria". Ver lib/rsvp.ts.
     */
    preguntas?: import("./rsvp").PreguntaRsvp[];
  };
  secciones: {
    historia: boolean;
    galeria: boolean;
    cronograma: boolean;
    regalos: boolean;
    rsvp: boolean;
    padrinos?: boolean;
    notas?: boolean;
  };

  /* ---------- Detalle premium (todo opcional: las invitaciones
     creadas antes siguen funcionando con valores por defecto) ---------- */

  /** Pareja tipográfica (ver config/diseno.ts) */
  tipografia?: string;
  /**
   * Cuánto adorno lleva la invitación (ver DENSIDADES en config/diseno.ts).
   * Si se omite vale "equilibrado", que es exactamente el aspecto que ha
   * tenido siempre: ninguna invitación existente cambia por esto.
   */
  densidad?: DensidadOrnamental;
  /**
   * Orden en que se muestran las fotos, por nombre de archivo. La primera
   * es la PORTADA. Las que no estén aquí van después, en el orden en que
   * las subió el cliente. Si se omite, manda ese orden de subida.
   */
  ordenFotos?: string[];
  /** Fotos que el cliente subió pero que no salen en la invitación. */
  fotosOcultas?: string[];
  /** Iniciales del monograma; si se omite se derivan del título */
  monograma?: string;
  /** Etiqueta social del evento, ej. "#CamilaYLucas2026" */
  hashtag?: string;
  /** Despedida al final de la invitación */
  mensajeFinal?: string;
  /** Enlace directo a un audio (mp3) para la música de fondo */
  musicaUrl?: string;
  /**
   * La imagen que sale al compartir el enlace (WhatsApp, Instagram…), subida desde el panel: un marcador
   * {{MEDIO_…}} (como la canción). Vacía = automática: la primera imagen del diseño o la portada del pedido.
   */
  imagenCompartir?: string;
  /**
   * Detalle de la vestimenta: muestras de color sugeridas, el color que se
   * prefiere evitar y una nota. Todo opcional; sin esto solo sale el código.
   */
  dressCodeDetalle?: { colores: string[]; evitar: string; nota: string };
  /** Enseñar el mapa de cada lugar dentro de la invitación. Por defecto sí. */
  mapaIncrustado?: boolean;
  /** Corte de honor, padrinos, damas, ponentes… */
  padrinos?: { rol: string; nombre: string }[];
  /** Avisos para los invitados: parqueo, niños, hospedaje, etc. */
  notas?: { titulo: string; texto: string }[];
  /**
   * Lo que pidió el cliente en su formulario y el equipo tiene que aplicar
   * a mano (canción, ambiente musical, referencias de diseño…).
   * NUNCA se publica: solo se ve en el editor del panel.
   */
  notasEquipo?: { titulo: string; texto: string }[];
  /**
   * ARTE A MEDIDA: monograma, divisor y esquina DIBUJADOS para este
   * evento (ver lib/ia/arte.ts). Cada pieza que exista sustituye al
   * ornamento de la plantilla; las que falten siguen saliendo como
   * siempre, así que ninguna invitación existente cambia por esto.
   *
   * El SVG que se guarda aquí ya pasó la aduana (lib/ia/svg.ts). Nada
   * que no haya pasado por ahí puede escribirse en este campo.
   */
  arte?: import("./ia/arte").ArteInvitacion;
  /**
   * Invitación de código propio convertida en plantilla editable: los
   * campos que se detectaron en el HTML (colores, textos, imágenes…) y lo
   * que se cambió. El HTML guardado lleva los marcadores {{C_1}}, {{T_2}}…
   * Ver lib/plantilla-html.ts. Si se omite, el código se muestra tal cual.
   */
  plantillaHtml?: import("./plantilla-html").PlantillaHtml;
  /** Efectos de la experiencia */
  efectos?: {
    sobre: boolean;         // apertura tipo sobre lacrado
    textura: boolean;       // grano de papel + viñeta
    musica: boolean;        // reproductor flotante
    videoPortada: boolean;  // el video del cliente, en bucle, de portada
  };
}

/** Valores por defecto de los campos nuevos (compatibilidad hacia atrás). */
export const EFECTOS_POR_DEFECTO = {
  sobre: true,
  textura: true,
  musica: false,
  // Encendido por defecto: si el cliente subió un video es porque lo quiere
  // en su portada, que es justo lo que le vendió el plan Luxury. Sin video
  // no cambia nada. El equipo puede apagarlo desde el editor.
  videoPortada: true,
};

/** Confirmación de asistencia enviada por un invitado desde la invitación. */
export interface Confirmacion {
  id: string;
  invitacion_id: string;
  nombre: string;
  nombre_normalizado: string;
  asiste: boolean;
  /** Personas en total, incluyendo al invitado. 0 si no asiste. */
  cantidad: number;
  nota: string | null;
  /** Respuestas a las preguntas extra: { "<id de pregunta>": "<respuesta>" }. */
  respuestas?: Record<string, string>;
  creado_en: string;
  actualizado_en: string;
}

export interface Invitacion {
  id: string;
  pedido_id: string;
  slug: string;
  plantilla: string;
  datos: DatosInvitacion;
  /**
   * HTML de una invitación hecha fuera del sistema (por ejemplo con IA).
   * Solo se usa cuando `plantilla` es PLANTILLA_CODIGO.
   */
  codigo_html: string | null;
  /**
   * Dominio propio del cliente (extra del catálogo), sin protocolo ni
   * "www". Vacío en la mayoría: la invitación vive en /i/<slug>.
   */
  dominio: string | null;
  /**
   * Enlace secreto del panel del anfitrión: /lista/<token_lista>. Se crea
   * junto con la invitación (ver acciones-invitacion.ts).
   */
  token_lista: string | null;
  /**
   * El candado de la aprobación: cuando el cliente aprueba una versión,
   * aquí queda la fecha y el editor deja de guardar. Desbloquear es un
   * acto explícito que firma en auditoría (acciones-revision.ts).
   */
  bloqueada_en: string | null;
  estado: EstadoInvitacion;
  publicada_en: string | null;
  creado_en: string;
  actualizado_en: string;
}
