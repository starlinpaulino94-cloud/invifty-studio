import type { Plan, TipoEvento, EstadoPedido } from "./tipos";
import { fechaSinDiaSemana } from "./fechas";

/**
 * CATÁLOGO COMERCIAL DE INVIFTY — LA fuente de verdad
 * ====================================================
 * Edita AQUÍ precios, vigencias, límites y qué incluye cada plan. Todo lo
 * demás se deriva: el panel, los formularios, la API pública que consulta
 * la web (api/public/catalog) y los mensajes de WhatsApp leen de esto.
 * Cambiar un precio en dos sitios ya no es posible porque no HAY dos sitios.
 *
 * CADA CAPACIDAD DICE LA VERDAD sobre su estado:
 *  - "activa":  el sistema la cumple solo. Sale a la web.
 *  - "manual":  se vende y el equipo la cumple a mano (ej. bilingüe).
 *    También sale a la web: es real, aunque no esté automatizada.
 *  - "vendida_sin_implementar": la web la anuncia pero el sistema NO la
 *    tiene. NO sale por la API pública — así la brecha entre lo vendido y
 *    lo real se ve aquí, en una línea, en vez de descubrirla un cliente.
 *  - "no_disponible": apagada. No sale.
 */

export type EstadoCapacidad = "activa" | "manual" | "vendida_sin_implementar" | "no_disponible";

export interface Capacidad {
  id: string;
  nombre: string;
  estado: EstadoCapacidad;
}

/**
 * UNA OFERTA: el plan se vende a `precioDOP` en vez de a su precio de lista. `hasta: null` = por tiempo
 * indefinido (sin fecha de fin); con fecha («2027-01-31»), vale hasta el final de ese día en hora de
 * República Dominicana y después el plan vuelve solo a su precio de lista. Para quitarla: borra `oferta`.
 */
export interface OfertaPlan {
  precioDOP: number;
  /** El mismo precio en dólares (para quien paga desde fuera del país). Opcional. */
  precioUSD?: number;
  hasta: string | null;
  etiqueta: string;
}

export interface FichaPlan {
  nombre: string;
  descripcion: string;
  /** El precio de LISTA (el de siempre). Lo que se cobra hoy es `precioVigenteDOP(ficha)`: con oferta, el de la oferta. */
  precioDOP: number;
  /**
   * El precio de lista en dólares. Los precios en pesos son la verdad comercial; los de dólares son el mismo
   * precio para quien paga en dólares (hoy a unos RD$50 por dólar) y se fijan a mano, no se calculan: así
   * nadie cobra 13.8 dólares. Los planes que se cotizan (Luxury) no lo llevan.
   */
  precioUSD?: number;
  oferta?: OfertaPlan;
  /**
   * VIGENCIA (meses desde la entrega). ESTE ES EL ÚNICO SITIO DONDE SE
   * CAMBIA: el repaso diario (lib/vencimientos.ts) apaga las invitaciones
   * solo. Política vigente: la misma que anuncia la página pública,
   * 3/6/9/12. Si vuelve a cambiar: (1) alinea la página pública, y (2) los
   * pedidos YA entregados llevan su fecha congelada — para aplicarles la
   * política nueva ejecuta scripts/recalcular-vencimientos.mts (primero sin
   * argumentos para simular, luego con --aplicar); solo alarga, nunca acorta.
   */
  vigenciaMeses: number;
  /** Fotos que puede subir el cliente. Infinity = sin límite. */
  limiteFotos: number;
  /**
   * Revisiones incluidas. null = DECISIÓN COMERCIAL PENDIENTE: nadie la ha
   * tomado y no la inventamos. Mientras sea null, no se anuncia.
   */
  revisiones: number | null;
  capacidades: Capacidad[];
}

/** Cámbiala al editar el catálogo: es la versión que ve la web (ETag). */
export const CATALOGO_ACTUALIZADO = "2026-12-09";

const cap = (id: string, nombre: string, estado: EstadoCapacidad = "activa"): Capacidad =>
  ({ id, nombre, estado });

const BASE: Capacidad[] = [
  cap("invitacion_interactiva", "Invitación digital interactiva"),
  cap("cuenta_regresiva", "Cuenta regresiva al evento"),
  cap("ubicacion_maps", "Ubicación con Google Maps y Waze"),
  cap("dress_code", "Código de vestimenta"),
  cap("calendario", "Botón «guardar la fecha» (Google y Apple)"),
  cap("vista_whatsapp", "Vista previa al compartir por WhatsApp"),
];

const CON_RSVP: Capacidad[] = [
  cap("rsvp", "Confirmación de asistencia en línea"),
  cap("panel_confirmaciones", "Panel del anfitrión: quién viene y quién falta"),
  cap("musica", "Música de fondo"),
  cap("historia", "Sección de historia de la pareja o del evento"),
  // Desde 2026-12-02 son parte del plan Popular (decisión comercial). El
  // sistema ya las tenía; antes no las nombraba ningún plan.
  cap("padrinos", "Corte de honor, padrinos o personas especiales"),
  cap("notas_avisos", "Avisos para los invitados (parqueo, niños, hospedaje…)"),
  cap("sobre_apertura", "Sobre de apertura animado"),
  cap("rsvp_preguntas", "Preguntas extra en la confirmación (menú, alergias, transporte…)"),
];

/** Oferta sin fecha de fin (desde 2026-12-09, decisión comercial): Esencial 690, Popular 1,190, Premium 1,690. Luxury se cotiza. */
const OFERTA_INDEFINIDA = (precioDOP: number, precioUSD: number): OfertaPlan => ({ precioDOP, precioUSD, hasta: null, etiqueta: "Oferta" });

export const CATALOGO: Record<Plan, FichaPlan> = {
  esencial: {
    nombre: "Esencial",
    descripcion: "Toda la información del evento en un enlace elegante, con una imagen principal.",
    precioDOP: 1200,
    precioUSD: 25,
    oferta: OFERTA_INDEFINIDA(690, 14),
    vigenciaMeses: 3,
    // Desde 2026-12-08 (decisión comercial): Esencial 1 imagen (la principal), Popular 5, Premium 10.
    limiteFotos: 1,
    revisiones: null,
    capacidades: [...BASE, cap("foto_principal", "Una imagen principal")],
  },
  popular: {
    nombre: "Popular",
    descripcion: "La invitación completa, con confirmaciones y fotos.",
    precioDOP: 2500,
    precioUSD: 49,
    oferta: OFERTA_INDEFINIDA(1190, 24),
    vigenciaMeses: 6,
    limiteFotos: 5,
    revisiones: null,
    capacidades: [...BASE, ...CON_RSVP, cap("galeria_5", "Galería de hasta 5 fotos")],
  },
  premium: {
    nombre: "Premium",
    descripcion: "Hasta 10 fotos, con itinerario y mesa de regalos.",
    precioDOP: 4000,
    precioUSD: 79,
    oferta: OFERTA_INDEFINIDA(1690, 34),
    vigenciaMeses: 9,
    limiteFotos: 10,
    revisiones: null,
    capacidades: [
      ...BASE,
      ...CON_RSVP,
      cap("galeria_10", "Galería de hasta 10 fotos"),
      cap("cronograma", "Itinerario del evento"),
      cap("regalos", "Mesa de regalos y cuentas"),
      // Desde 2026-12-03 es real: una hoja imprimible con un QR por invitación
      // (hogar) que abre su enlace personal, y el registro de entrada en la
      // puerta el día del evento. Solo Premium y Luxury lo incluyen.
      cap("qr_individual", "Código QR por invitación y registro de entrada en la puerta"),
      // Desde 2026-08-26 es real: el panel del anfitrión genera los
      // recordatorios personalizados por hogar, listos para reenviar.
      cap("recordatorios", "Recordatorios a los invitados"),
    ],
  },
  luxury: {
    nombre: "Luxury",
    descripcion: "Diseño a medida, video de portada y dominio propio.",
    precioDOP: 6500,
    vigenciaMeses: 12,
    limiteFotos: Infinity,
    revisiones: null,
    capacidades: [
      ...BASE,
      ...CON_RSVP,
      cap("galeria_ilimitada", "Galería sin límite de fotos"),
      cap("cronograma", "Itinerario del evento"),
      cap("regalos", "Mesa de regalos y cuentas"),
      // Luxury incluye todo lo de Premium. Antes no nombraba los recordatorios
      // ni el QR: un plan superior con menos que el de abajo. (Lo detectó la
      // prueba «cada plan incluye lo del anterior».)
      cap("qr_individual", "Código QR por invitación y registro de entrada en la puerta"),
      cap("recordatorios", "Recordatorios a los invitados"),
      cap("video_portada", "Video en bucle de portada"),
      cap("dominio_propio", "Dominio web propio"),
      cap("diseno_personalizado", "Diseño personalizado a medida", "manual"),
      // Desde 2026-08-26 el sistema la tiene de verdad: /galeria/<slug>.
      cap("galeria_post_evento", "Galería colaborativa del evento"),
    ],
  },
};

/* ---------- Orden de los planes ---------- */

/** De menor a mayor. «Incluye» siempre se lee hacia arriba: Premium incluye lo de Popular. */
export const ORDEN_PLANES: Plan[] = ["esencial", "popular", "premium", "luxury"];

export function planIncluye(planPedido: Plan, desdePlan?: Plan): boolean {
  if (!desdePlan) return true;
  return ORDEN_PLANES.indexOf(planPedido) >= ORDEN_PLANES.indexOf(desdePlan);
}

/* ---------- Derivados: la forma que el resto del código ya conocía ---------- */

const porPlan = <T,>(f: (ficha: FichaPlan) => T): Record<Plan, T> =>
  Object.fromEntries(
    Object.entries(CATALOGO).map(([id, ficha]) => [id, f(ficha)])
  ) as Record<Plan, T>;

/**
 * La oferta de un plan si está vigente, o null. `hasta` es un día («2027-01-31») que cuenta entero, en hora
 * de Santo Domingo (UTC-4, sin horario de verano); sin `hasta` no vence.
 */
export function ofertaVigente(ficha: FichaPlan, ahora: Date = new Date()): OfertaPlan | null {
  const o = ficha.oferta;
  if (!o) return null;
  if (o.hasta === null) return o;
  const fin = new Date(`${o.hasta}T23:59:59.999-04:00`).getTime();
  return Number.isFinite(fin) && ahora.getTime() <= fin ? o : null;
}

/** Lo que se cobra HOY por el plan: el precio de la oferta si hay una vigente, y si no el de lista. */
export function precioVigenteDOP(ficha: FichaPlan, ahora: Date = new Date()): number {
  return ofertaVigente(ficha, ahora)?.precioDOP ?? ficha.precioDOP;
}

/** Lo que se cobra HOY en dólares, o null si el plan no tiene precio en dólares (se cotiza). */
export function precioVigenteUSD(ficha: FichaPlan, ahora: Date = new Date()): number | null {
  const o = ofertaVigente(ficha, ahora);
  if (o) return o.precioUSD ?? null;
  return ficha.precioUSD ?? null;
}

/**
 * `precioDOP` siempre es el precio vigente (con la oferta puesta): quien solo quiere cobrar o mostrar «el precio»
 * no tiene que saber que hay una oferta. Es un getter para que una oferta con fecha de fin deje de aplicarse sola
 * sin reiniciar el servidor.
 */
export const PLANES: Record<Plan, { nombre: string; precioDOP: number }> = porPlan((p) => ({
  nombre: p.nombre,
  get precioDOP() {
    return precioVigenteDOP(p);
  },
}));

export const VIGENCIA_MESES: Record<Plan, number> = porPlan((p) => p.vigenciaMeses);

export const LIMITE_FOTOS: Record<Plan, number> = porPlan((p) => p.limiteFotos);

export const EXTRAS: { id: string; nombre: string; precioDOP: number; estado: EstadoCapacidad }[] = [
  { id: "bilingue", nombre: "Versión Bilingüe / Inglés", precioDOP: 900, estado: "manual" },
  { id: "dominio_propio", nombre: "Dominio Web Propio", precioDOP: 1500, estado: "activa" },
  { id: "galeria_post_evento", nombre: "Galería Post-Evento", precioDOP: 900, estado: "activa" },
  { id: "urgente_24h", nombre: "Entrega Urgente 24h", precioDOP: 800, estado: "manual" },
];

export const TIPOS_EVENTO: Record<TipoEvento, string> = {
  boda: "Boda",
  xv_anos: "XV años",
  cumpleanos: "Cumpleaños",
  baby_shower: "Baby shower",
  bautizo: "Bautizo",
  comunion: "Primera comunión",
  aniversario: "Aniversario",
  graduacion: "Graduación",
  empresarial: "Empresarial",
  otro: "Otro",
};

/** El orden en que se ofrecen (selectores, catálogo público). */
export const ORDEN_TIPOS_EVENTO: TipoEvento[] = [
  "boda", "aniversario", "xv_anos", "cumpleanos", "baby_shower", "bautizo", "comunion", "graduacion", "empresarial", "otro",
];

export const ESTADOS: { id: EstadoPedido; nombre: string; color: string }[] = [
  { id: "nuevo", nombre: "Nuevo", color: "bg-slate-200 text-slate-700" },
  { id: "formulario_enviado", nombre: "Formulario enviado", color: "bg-sky-100 text-sky-700" },
  { id: "formulario_completado", nombre: "Formulario completado", color: "bg-violet-100 text-violet-700" },
  { id: "en_diseno", nombre: "En diseño", color: "bg-amber-100 text-amber-700" },
  { id: "revision_cliente", nombre: "Revisión del cliente", color: "bg-orange-100 text-orange-700" },
  { id: "entregada", nombre: "Entregada", color: "bg-emerald-100 text-emerald-700" },
  { id: "activa", nombre: "Activa", color: "bg-green-100 text-green-700" },
  { id: "vencida", nombre: "Vencida", color: "bg-red-100 text-red-600" },
  { id: "cancelado", nombre: "Cancelado", color: "bg-gray-200 text-gray-500" },
];

export function nombreEstado(id: EstadoPedido): string {
  return ESTADOS.find((e) => e.id === id)?.nombre ?? id;
}

export function colorEstado(id: EstadoPedido): string {
  return ESTADOS.find((e) => e.id === id)?.color ?? "bg-slate-200 text-slate-700";
}

export function formatoDOP(monto: number): string {
  return `RD$ ${Number(monto).toLocaleString("es-DO", { minimumFractionDigits: 0 })}`;
}

/** «US$ 24». Los dólares del catálogo son enteros. */
export function formatoUSD(monto: number): string {
  return `US$ ${Number(monto).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export function formatoFecha(fecha: string | null | undefined): string {
  if (!fecha) return "—";
  const d = new Date(fecha.includes("T") ? fecha : fecha + "T12:00:00");
  return d.toLocaleDateString("es-DO", { day: "numeric", month: "short", year: "numeric" });
}

/**
 * Mensaje para ofrecerle al cliente la renovación antes de que su
 * invitación deje de estar en línea. Se copia desde la vista Vencimientos.
 */
export function mensajeWhatsAppRenovacion(
  nombreCliente: string,
  plan: Plan,
  fechaVencimiento: string,
  urlInvitacion: string | null
): string {
  const primerNombre = nombreCliente.split(" ")[0];
  return (
    `¡Hola ${primerNombre}! 💛 Te escribimos de Invifty.\n\n` +
    // fechaSinDiaSemana en vez de formatoFecha: este mensaje lo lee el
    // cliente, y "30 de junio de 2026" se lee mejor que "30 jun de 2026".
    `Tu invitación digital estará en línea hasta el *${fechaSinDiaSemana(fechaVencimiento)}*. ` +
    `Después de esa fecha el enlace deja de funcionar.\n\n` +
    (urlInvitacion ? `${urlInvitacion}\n\n` : "") +
    `Si quieres conservarla más tiempo —para que tus invitados sigan viendo las fotos ` +
    `y los recuerdos del evento— podemos renovarla. Cuéntanos y te pasamos las opciones. ` +
    `Tu plan actual es *${PLANES[plan].nombre}*. ¡Fue un placer ser parte de tu celebración! ✨`
  );
}

/** Mensaje amigable para enviar el link del formulario por WhatsApp. */
export function mensajeWhatsAppFormulario(nombreCliente: string, plan: Plan, urlFormulario: string): string {
  const primerNombre = nombreCliente.split(" ")[0];
  return (
    `¡Hola ${primerNombre}! 🎉 Gracias por confiar en Invifty para tu invitación digital.\n\n` +
    `Para comenzar a diseñarla, completa este formulario con los datos de tu celebración ` +
    `(puedes llenarlo desde tu celular y guardar tu progreso en cualquier momento):\n\n` +
    `✨ ${urlFormulario}\n\n` +
    `Tu plan *${PLANES[plan].nombre}* incluye todo lo que necesitas. ` +
    `Cuando termines, nuestro equipo comienza el diseño de inmediato. ¡Cualquier duda estamos aquí! 💛`
  );
}
