import { crearClienteAdmin } from "./supabase/admin";
import { cruzarLista, type InvitadoDeLista, type ConfirmacionCruzada, type Cruce } from "./lista";
import type { HogarDeLista } from "@/components/lista/Hogares";
import type { EntradaDeLista } from "@/components/lista/Recepcion";
import type { DatosInvitacion } from "./tipos";
import { tieneGaleria } from "./galeria";
import { tieneRecordatorios } from "./recordatorios";
import { tieneMesaRegalos } from "./regalos";
import { contratoDePedido } from "./capacidades";
import { tieneQr } from "./checkin";
import { normalizarNombre } from "./nombres";
import type { InvitadoCompleto, RespuestaDeInvitado } from "./invitados";
import type { MesaNumerada } from "./plano-de-mesas";
import type { HogarAsignable } from "./mesas";

/**
 * LO QUE NECESITA CUALQUIER PANTALLA DE LA LISTA DEL CLIENTE
 * ===========================================================
 * Una sola carga para las dos puertas: el enlace secreto `/lista/<token>` (sin cuenta) y el portal del
 * cliente `/portal/pedidos/<id>/…` (con cuenta). El llamador decide cómo llegó al token (el portal lo
 * saca por el RLS de la cuenta; el enlace, de la URL); aquí solo se lee.
 *
 * Cada bloque nuevo (hogares, mesas numeradas, datos de invitados) va en consulta APARTE y con respaldo:
 * si su migración aún no corrió, esa consulta falla sola y el panel clásico sigue completo.
 */

export interface DatosDeLista {
  token: string;
  invitacionId: string;
  slug: string;
  estado: string;
  titulo: string;
  fechaEvento: string | null;
  publicada: boolean;
  fechaLimiteRsvp: string | null;
  invitados: InvitadoDeLista[];
  /** Lo mismo con personas, teléfono, nota, grupo y mesa (sin migrar: valores por defecto). */
  invitadosCompletos: InvitadoCompleto[];
  /** Última respuesta de cada nombre (clave: nombre normalizado). */
  respuestas: Record<string, RespuestaDeInvitado>;
  cruce: Cruce;
  hogares: HogarDeLista[];
  hogaresAsignables: HogarAsignable[];
  entradas: EntradaDeLista[];
  confirmadosPorHogar: Record<string, number>;
  hogaresQueRespondieron: string[];
  respuestasPorInvitado: Record<string, Record<string, string>>;
  etiquetasRsvp: Record<string, string>;
  /** null = la migración de mesas no corrió. */
  mesas: MesaNumerada[] | null;
  incluye: { galeria: boolean; galeriaAbierta: boolean; recordatorios: boolean; qr: boolean; regalos: boolean };
}

export async function cargarLista(token: string): Promise<DatosDeLista | null> {
  const supabase = crearClienteAdmin();

  const { data: invitacion } = await supabase
    .from("invitaciones")
    .select("id, slug, datos, estado, galeria_abierta, pedidos(extras, plan, capacidades_contratadas)")
    .eq("token_lista", token)
    .maybeSingle();
  if (!invitacion) return null;

  const [
    invitadosCompletosR, invitadosBasicosR, { data: confirmacionesData }, { data: hogaresData }, { data: entradasData },
    { data: confirmacionesConHogar }, { data: confirmacionesConRespuestas }, mesasR, { data: cuentasRegaloProbe },
  ] = await Promise.all([
    supabase.from("invitados")
      .select("id, nombre, nombre_normalizado, personas, telefono, nota, grupo, mesa_id, hogar_id")
      .eq("invitacion_id", invitacion.id).order("creado_en"),
    supabase.from("invitados").select("id, nombre, nombre_normalizado").eq("invitacion_id", invitacion.id).order("creado_en"),
    supabase.from("confirmaciones").select("nombre, nombre_normalizado, asiste, cantidad, nota, creado_en")
      .eq("invitacion_id", invitacion.id).order("creado_en", { ascending: false }),
    supabase.from("hogares").select("id, nombre, cupo, token, mesa_id").eq("invitacion_id", invitacion.id).order("creado_en"),
    supabase.from("entradas").select("id, hogar_id, nombre, personas, operador, anulada_en, creado_en")
      .eq("invitacion_id", invitacion.id).order("creado_en", { ascending: false }).limit(200),
    supabase.from("confirmaciones").select("hogar_id, asiste, cantidad").eq("invitacion_id", invitacion.id).not("hogar_id", "is", null),
    supabase.from("confirmaciones").select("nombre_normalizado, respuestas").eq("invitacion_id", invitacion.id).neq("respuestas", "{}"),
    supabase.from("mesas").select("id, numero, nombre, capacidad").eq("invitacion_id", invitacion.id).order("creado_en"),
    supabase.from("invitaciones").select("cuentas_regalo").eq("id", invitacion.id).maybeSingle(),
  ]);

  // Mesas: si «numero» no existe aún, se reintenta sin él (las numera la pantalla por orden).
  let mesas: MesaNumerada[] | null = null;
  if (!mesasR.error) {
    mesas = (mesasR.data ?? []).map((m) => ({ id: m.id as string, numero: (m.numero as number | null) ?? null, nombre: m.nombre as string, capacidad: m.capacidad as number }));
  } else {
    const { data: viejas, error } = await supabase.from("mesas").select("id, nombre, capacidad").eq("invitacion_id", invitacion.id).order("creado_en");
    if (!error) mesas = (viejas ?? []).map((m, i) => ({ id: m.id as string, numero: i + 1, nombre: m.nombre as string, capacidad: m.capacidad as number }));
  }

  const basicos = (invitadosBasicosR.data ?? []) as InvitadoDeLista[];
  const completos: InvitadoCompleto[] = invitadosCompletosR.error
    ? basicos.map((i) => ({ ...i, personas: 1, telefono: null, nota: null, grupo: null, mesa_id: null, hogar_id: null }))
    : ((invitadosCompletosR.data ?? []) as InvitadoCompleto[]);

  const confirmadosPorHogar: Record<string, number> = {};
  for (const c of (confirmacionesConHogar ?? []) as { hogar_id: string; asiste: boolean; cantidad: number }[]) {
    if (c.asiste) confirmadosPorHogar[c.hogar_id] = (confirmadosPorHogar[c.hogar_id] ?? 0) + c.cantidad;
  }

  const confirmaciones = (confirmacionesData ?? []) as ConfirmacionCruzada[];
  const cruce = cruzarLista(basicos, confirmaciones);

  // La última respuesta de cada nombre (las confirmaciones vienen de la más nueva a la más vieja).
  const respuestas: Record<string, RespuestaDeInvitado> = {};
  for (const c of confirmaciones) {
    const clave = c.nombre_normalizado || normalizarNombre(c.nombre);
    if (!(clave in respuestas)) respuestas[clave] = { asiste: c.asiste, cantidad: c.cantidad };
  }

  const datos = (invitacion.datos ?? {}) as DatosInvitacion;
  const respuestasPorInvitado: Record<string, Record<string, string>> = {};
  for (const c of (confirmacionesConRespuestas ?? []) as { nombre_normalizado: string; respuestas: Record<string, string> }[]) {
    if (c.respuestas && Object.keys(c.respuestas).length > 0) respuestasPorInvitado[c.nombre_normalizado] = c.respuestas;
  }
  const etiquetasRsvp = Object.fromEntries((datos.rsvp?.preguntas ?? []).map((p) => [p.id, p.texto]));

  const pedido = invitacion.pedidos as unknown as { extras: string[]; plan: string; capacidades_contratadas: unknown } | null;
  const contrato = pedido ? contratoDePedido(pedido) : null;
  const hogares = (hogaresData ?? []) as (HogarDeLista & { mesa_id?: string | null })[];

  return {
    token,
    invitacionId: invitacion.id as string,
    slug: invitacion.slug as string,
    estado: invitacion.estado as string,
    titulo: datos.titulo || "Tu evento",
    fechaEvento: datos.fechaEvento ?? null,
    publicada: invitacion.estado === "publicada",
    fechaLimiteRsvp: datos.rsvp?.fechaLimite || null,
    invitados: basicos,
    invitadosCompletos: completos,
    respuestas,
    cruce,
    hogares: hogares.map(({ mesa_id: _m, ...h }) => h),
    hogaresAsignables: hogares.map((h) => ({ id: h.id, nombre: h.nombre, cupo: h.cupo, mesa_id: h.mesa_id ?? null })),
    entradas: (entradasData ?? []) as EntradaDeLista[],
    confirmadosPorHogar,
    hogaresQueRespondieron: [...new Set(((confirmacionesConHogar ?? []) as { hogar_id: string }[]).map((c) => c.hogar_id))],
    respuestasPorInvitado,
    etiquetasRsvp,
    mesas,
    incluye: {
      galeria: Boolean(pedido && invitacion.galeria_abierta !== undefined && contrato && tieneGaleria(pedido, contrato)),
      galeriaAbierta: Boolean(invitacion.galeria_abierta),
      recordatorios: Boolean(contrato && tieneRecordatorios(contrato)),
      qr: Boolean(contrato && tieneQr(contrato)),
      regalos: Boolean(pedido && cuentasRegaloProbe && contrato && tieneMesaRegalos(contrato)),
    },
  };
}
