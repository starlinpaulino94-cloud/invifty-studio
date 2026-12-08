import { CATALOGO, ORDEN_PLANES, planIncluye, type EstadoCapacidad } from "./planes";
import type { ContratoCapacidades } from "./capacidades";
import type { Cortesia, DatosInvitacion, Plan } from "./tipos";
import { EFECTOS_POR_DEFECTO } from "./tipos";

/**
 * EL CATÁLOGO DE SECCIONES
 * =========================
 * Qué partes puede llevar una invitación y de quién depende cada una. Es el
 * puente entre lo que el plan ofrece (planes.ts) y lo que la invitación
 * muestra: el formulario del cliente, el generador, el editor y el servidor
 * leen de AQUÍ, así que ya no pueden contradecirse.
 *
 * UNA SECCIÓN ESTÁ DISPONIBLE PARA UN PEDIDO si:
 *   1. su plan la incluye (el contrato congelado al contratar), o
 *   2. se le habilitó aparte como CORTESÍA (regalo o cobrada).
 *
 * La cortesía no cambia el plan ni el contrato: es una lista aparte
 * (`pedidos.cortesias`), con quién la dio y cuándo. Cambiar un plan sigue sin
 * mover lo ya contratado.
 */

export type SeccionId =
  | "portada" | "cuenta_regresiva" | "detalles" | "dress_code" | "calendario" | "mensaje_final"
  | "rsvp" | "historia" | "galeria" | "musica" | "padrinos" | "notas" | "sobre" | "rsvp_preguntas"
  | "cronograma" | "regalos" | "video_portada";

/** Cómo se enciende la sección en los datos de la invitación. */
export type Control =
  | { tipo: "fija" }
  | { tipo: "seccion"; clave: "historia" | "galeria" | "cronograma" | "regalos" | "rsvp" | "padrinos" | "notas" }
  | { tipo: "efecto"; clave: "sobre" | "musica" | "videoPortada" }
  | { tipo: "rsvp_preguntas" };

export interface Seccion {
  id: SeccionId;
  nombre: string;
  descripcion: string;
  /** Ids de capacidad (planes.ts) que la dan; basta con una. Vacío = siempre incluida. */
  capacidades: string[];
  control: Control;
  /**
   * true = el catálogo la nombró DESPUÉS de que existieran contratos
   * congelados: una foto vieja no la trae aunque el plan sí la incluya, y se
   * lee del plan. Si no, un cliente Popular de ayer quedaría sin algo que
   * hoy forma parte de su plan.
   */
  posteriorAlContrato?: boolean;
}

export const SECCIONES: Seccion[] = [
  { id: "portada", nombre: "Portada", descripcion: "Nombres, fecha y frase de apertura.", capacidades: [], control: { tipo: "fija" } },
  { id: "cuenta_regresiva", nombre: "Cuenta regresiva", descripcion: "Los días, horas y minutos que faltan.", capacidades: ["cuenta_regresiva"], control: { tipo: "fija" } },
  { id: "detalles", nombre: "Lugar, fecha y hora", descripcion: "Con botones a Google Maps y Waze.", capacidades: ["ubicacion_maps"], control: { tipo: "fija" } },
  { id: "dress_code", nombre: "Código de vestimenta", descripcion: "Cómo se espera que vayan los invitados.", capacidades: ["dress_code"], control: { tipo: "fija" } },
  { id: "calendario", nombre: "Guardar la fecha", descripcion: "Botones para Google Calendar y Apple/Outlook.", capacidades: ["calendario"], control: { tipo: "fija" } },
  { id: "mensaje_final", nombre: "Mensaje final", descripcion: "La despedida de la invitación.", capacidades: [], control: { tipo: "fija" } },

  { id: "rsvp", nombre: "Confirmación de asistencia", descripcion: "Los invitados confirman en línea y el anfitrión ve quién viene.", capacidades: ["rsvp"], control: { tipo: "seccion", clave: "rsvp" } },
  { id: "rsvp_preguntas", nombre: "Preguntas extra en la confirmación", descripcion: "Menú, alergias, transporte u otras propias del evento.", capacidades: ["rsvp_preguntas"], control: { tipo: "rsvp_preguntas" }, posteriorAlContrato: true },
  { id: "historia", nombre: "Historia o mensaje", descripcion: "La historia de la pareja, o unas palabras del festejado o los anfitriones.", capacidades: ["historia"], control: { tipo: "seccion", clave: "historia" } },
  { id: "padrinos", nombre: "Corte de honor y padrinos", descripcion: "Las personas especiales del evento, con su rol.", capacidades: ["padrinos"], control: { tipo: "seccion", clave: "padrinos" }, posteriorAlContrato: true },
  { id: "galeria", nombre: "Galería de fotos", descripcion: "Las fotos del cliente. La cantidad depende del plan.", // «galeria_15» y «galeria_ilimitada» ya no se venden, pero los pedidos contratados antes las conservan (contrato congelado).
    capacidades: ["galeria_5", "galeria_10", "galeria_15", "galeria_ilimitada"], control: { tipo: "seccion", clave: "galeria" } },
  { id: "musica", nombre: "Música de fondo", descripcion: "Un reproductor flotante con la canción elegida.", capacidades: ["musica"], control: { tipo: "efecto", clave: "musica" } },
  { id: "notas", nombre: "Avisos para los invitados", descripcion: "Parqueo, niños, hospedaje y otros recordatorios.", capacidades: ["notas_avisos"], control: { tipo: "seccion", clave: "notas" }, posteriorAlContrato: true },
  { id: "sobre", nombre: "Sobre de apertura", descripcion: "La invitación llega dentro de un sobre que se abre.", capacidades: ["sobre_apertura"], control: { tipo: "efecto", clave: "sobre" }, posteriorAlContrato: true },

  { id: "cronograma", nombre: "Itinerario", descripcion: "El programa del día, hora por hora.", capacidades: ["cronograma"], control: { tipo: "seccion", clave: "cronograma" } },
  { id: "regalos", nombre: "Mesa de regalos", descripcion: "Cuentas y listas donde aportar, listas para copiar.", capacidades: ["regalos"], control: { tipo: "seccion", clave: "regalos" } },

  { id: "video_portada", nombre: "Video de portada", descripcion: "Un video corto en bucle detrás de la portada.", capacidades: ["video_portada"], control: { tipo: "efecto", clave: "videoPortada" } },
];

export function seccionPorId(id: string): Seccion | undefined {
  return SECCIONES.find((s) => s.id === id);
}

/** Las que se encienden y apagan (las demás siempre van). */
export const SECCIONES_CONMUTABLES = SECCIONES.filter((s) => s.control.tipo !== "fija");

/* ============================================================
   QUÉ PLAN LA INCLUYE
   ============================================================ */

const ESTADOS_QUE_CUENTAN: EstadoCapacidad[] = ["activa", "manual"];

/** El plan más bajo cuyo catálogo de HOY incluye la sección. */
export function planMinimoDe(seccion: Seccion): Plan {
  if (seccion.capacidades.length === 0) return ORDEN_PLANES[0];
  const plan = ORDEN_PLANES.find((p) =>
    CATALOGO[p].capacidades.some(
      (c) => seccion.capacidades.includes(c.id) && ESTADOS_QUE_CUENTAN.includes(c.estado)
    )
  );
  return plan ?? "luxury";
}

/** ¿El contrato (la foto de lo que se vendió) incluye esta sección? */
export function incluidaEnContrato(contrato: ContratoCapacidades, seccion: Seccion): boolean {
  if (seccion.capacidades.length === 0) return true;

  const enFoto = contrato.capacidades.some(
    (c) => seccion.capacidades.includes(c.id) && ESTADOS_QUE_CUENTAN.includes(c.estado)
  );
  if (enFoto) return true;

  // Una foto anterior al nombre de la sección: manda el plan de hoy.
  if (seccion.posteriorAlContrato) {
    const lasConocia = contrato.capacidades.some((c) => seccion.capacidades.includes(c.id));
    if (!lasConocia) return planIncluye(contrato.plan, planMinimoDe(seccion));
  }
  return false;
}

export type OrigenSeccion = "plan" | "cortesia" | null;

/** De dónde le viene la sección al pedido: su plan, una cortesía, o de ningún lado. */
export function origenDeSeccion(
  contrato: ContratoCapacidades,
  seccion: Seccion,
  cortesias: Cortesia[] = []
): OrigenSeccion {
  if (incluidaEnContrato(contrato, seccion)) return "plan";
  return cortesias.some((c) => c.seccion === seccion.id) ? "cortesia" : null;
}

export function seccionDisponible(
  contrato: ContratoCapacidades,
  id: SeccionId,
  cortesias: Cortesia[] = []
): boolean {
  const s = seccionPorId(id);
  return !!s && origenDeSeccion(contrato, s, cortesias) !== null;
}

/** Las secciones que el pedido tiene (plan + cortesías), en el orden del catálogo. */
export function seccionesDelPedido(contrato: ContratoCapacidades, cortesias: Cortesia[] = []): Seccion[] {
  return SECCIONES.filter((s) => origenDeSeccion(contrato, s, cortesias) !== null);
}

/* ============================================================
   LO QUE HAY ENCENDIDO EN UNA INVITACIÓN
   ============================================================ */

/** ¿Esta sección está encendida en los datos? (las fijas siempre) */
export function seccionActiva(datos: DatosInvitacion, seccion: Seccion): boolean {
  const c = seccion.control;
  switch (c.tipo) {
    case "fija":
      return true;
    case "seccion":
      return !!datos.secciones?.[c.clave];
    case "efecto":
      return ({ ...EFECTOS_POR_DEFECTO, ...(datos.efectos ?? {}) })[c.clave] === true;
    case "rsvp_preguntas":
      return (datos.rsvp?.preguntas?.length ?? 0) > 0;
  }
}

/** Pone una sección en el estado pedido, sin tocar lo demás. */
export function conSeccion(datos: DatosInvitacion, seccion: Seccion, encendida: boolean): DatosInvitacion {
  const c = seccion.control;
  switch (c.tipo) {
    case "fija":
      return datos;
    case "seccion":
      return { ...datos, secciones: { ...datos.secciones, [c.clave]: encendida } };
    case "efecto":
      return { ...datos, efectos: { ...EFECTOS_POR_DEFECTO, ...(datos.efectos ?? {}), [c.clave]: encendida } };
    case "rsvp_preguntas":
      // Apagarla = quitar las preguntas; encenderla no inventa ninguna.
      return encendida ? datos : { ...datos, rsvp: { ...datos.rsvp, preguntas: [] } };
  }
}

/**
 * La invitación NACE con lo que su pedido tiene: lo que no está incluido se
 * apaga; lo incluido se deja como lo dejó el contenido (el generador ya lo
 * enciende cuando el cliente llenó algo).
 */
export function aplicarSeccionesDelPedido(
  datos: DatosInvitacion,
  contrato: ContratoCapacidades,
  cortesias: Cortesia[] = []
): DatosInvitacion {
  let resultado = datos;
  for (const s of SECCIONES_CONMUTABLES) {
    if (origenDeSeccion(contrato, s, cortesias) === null) resultado = conSeccion(resultado, s, false);
  }
  return resultado;
}

/**
 * LO QUE EL SERVIDOR HACE CUMPLIR. Secciones que se están ENCENDIENDO ahora
 * (antes apagadas, ahora encendidas) y que el pedido no tiene.
 *
 * Solo las que se encienden: una invitación de antes que ya tiene algo fuera
 * de su plan no se toca (nada retroactivo); lo que no puede hacer nadie es
 * encender una más sin que quede registrada como cortesía.
 */
export function seccionesNoPermitidas(
  contrato: ContratoCapacidades,
  cortesias: Cortesia[],
  previos: DatosInvitacion | null,
  nuevos: DatosInvitacion
): Seccion[] {
  return SECCIONES_CONMUTABLES.filter((s) => {
    if (!seccionActiva(nuevos, s)) return false;
    if (previos && seccionActiva(previos, s)) return false;
    return origenDeSeccion(contrato, s, cortesias) === null;
  });
}

/* ============================================================
   PARA EL EDITOR
   ============================================================ */

export interface EstadoDeSeccion {
  seccion: Seccion;
  origen: OrigenSeccion;
  activa: boolean;
  /** El plan que la trae, para ofrecer la mejora. */
  desdePlan: Plan;
  cortesia?: Cortesia;
}

export function estadoDeSecciones(
  contrato: ContratoCapacidades,
  cortesias: Cortesia[],
  datos: DatosInvitacion
): EstadoDeSeccion[] {
  return SECCIONES_CONMUTABLES.map((seccion) => ({
    seccion,
    origen: origenDeSeccion(contrato, seccion, cortesias),
    activa: seccionActiva(datos, seccion),
    desdePlan: planMinimoDe(seccion),
    cortesia: cortesias.find((c) => c.seccion === seccion.id),
  }));
}

/* ============================================================
   SANEAR LO QUE LLEGA DEL NAVEGADOR
   ============================================================ */

/** Deja la lista de cortesías con forma válida. Ignora lo que no entiende. */
export function sanearCortesias(crudas: unknown): Cortesia[] {
  if (!Array.isArray(crudas)) return [];
  const vistas = new Set<string>();
  const limpias: Cortesia[] = [];
  for (const c of crudas) {
    if (!c || typeof c !== "object") continue;
    const x = c as Record<string, unknown>;
    const s = typeof x.seccion === "string" ? seccionPorId(x.seccion) : undefined;
    if (!s || s.control.tipo === "fija" || vistas.has(s.id)) continue;
    const origen = x.origen === "cobrada" ? "cobrada" : "regalo";
    const monto = typeof x.monto === "number" && Number.isFinite(x.monto) && x.monto > 0 ? x.monto : null;
    vistas.add(s.id);
    limpias.push({
      seccion: s.id,
      origen: origen === "cobrada" && monto === null ? "regalo" : origen,
      monto: origen === "cobrada" ? monto : null,
      nota: typeof x.nota === "string" ? x.nota.slice(0, 200) : "",
      por: typeof x.por === "string" ? x.por.slice(0, 120) : null,
      en: typeof x.en === "string" ? x.en : "",
    });
  }
  return limpias;
}
