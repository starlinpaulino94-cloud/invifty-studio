import { NextRequest, NextResponse } from "next/server";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { limitar } from "@/lib/limite";
import { construirFormulario, contextoDePedido } from "@/config/formularios";
import { bloquesNuevosPorCortesia } from "@/lib/cortesias-formulario";
import { PLANES, TIPOS_EVENTO } from "@/lib/planes";
import { contratoDePedido } from "@/lib/capacidades";
import { Plan, TipoEvento } from "@/lib/tipos";
import { avisarALaAgencia } from "@/lib/avisos-agencia-servidor";
import { encolarAvisoEquipo } from "@/lib/avisos";
import { listarArchivos, rutaOriginal } from "@/lib/fotos";
import { urlBase } from "@/lib/url";
import { avisarCorreccion, correccionAbierta } from "@/lib/correccion-formulario";
import {
  leerConfigConfirmaciones, problemaDeConfirmaciones, sanearRespuestasConfirmaciones,
} from "@/lib/acceso-anfitrion";

/**
 * API pública del formulario del cliente, autenticada por el token único
 * del link. Usa la service_role key en el servidor; el cliente nunca
 * habla con Supabase directamente.
 */

/**
 * El autosave guarda 800 ms después de cada cambio (components/formulario/
 * Asistente.tsx), así que un cliente escribiendo sin parar durante diez
 * minutos no llega ni de lejos a 300 guardados. Un bucle sí.
 *
 * Se cuenta por token y no por IP: una boda entera rellenando el formulario
 * desde el mismo wifi de la casa no tiene por qué compartir cupo.
 */
const FRENO_GUARDADO = { max: 300, ventanaMs: 10 * 60 * 1000 };

async function buscarFormulario(token: string) {
  const supabase = crearClienteAdmin();
  const { data, error } = await supabase
    .from("formularios")
    .select("*, pedidos(*, clientes(*))")
    .eq("token", token)
    .single();
  if (error || !data) return null;
  return data;
}

/**
 * ¿El cliente ya envió este formulario? También cuenta el reabierto por una
 * cortesía que después se quitó: no le queda nada nuevo que contestar.
 */
function yaEnviado(formulario: NonNullable<Awaited<ReturnType<typeof buscarFormulario>>>): boolean {
  if (formulario.estado === "completado") return true;
  if (formulario.estado !== "en_progreso" || !formulario.fecha_completado) return false;
  const pedido = formulario.pedidos;
  return !bloquesNuevosPorCortesia(
    pedido.tipo_evento as TipoEvento, contextoDePedido(pedido), formulario.fecha_completado
  ).length;
}

const CERRADO = "Tu invitación ya está cerrada para cambios. Escríbenos por WhatsApp y lo ajustamos.";

// GET /api/formulario/[token] → estructura del formulario + progreso guardado
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const formulario = await buscarFormulario(token);
  if (!formulario) {
    return NextResponse.json({ error: "Formulario no encontrado" }, { status: 404 });
  }

  const pedido = formulario.pedidos;
  const contexto = contextoDePedido(pedido);
  let bloques = construirFormulario(pedido.tipo_evento as TipoEvento, contexto);
  let estado: string = formulario.estado;

  // Formulario reabierto por una cortesía: solo se pide lo nuevo. Si ya no
  // queda nada nuevo (la cortesía se quitó), está completo como antes.
  let ampliacion = false;
  if (estado === "en_progreso" && formulario.fecha_completado) {
    const nuevos = bloquesNuevosPorCortesia(pedido.tipo_evento as TipoEvento, contexto, formulario.fecha_completado);
    if (nuevos.length) {
      bloques = nuevos;
      ampliacion = true;
    } else {
      estado = "completado";
    }
  }
  // El límite que el cliente CONTRATÓ (la foto del contrato), no el del catálogo de hoy:
  // si el catálogo cambia, un pedido ya vendido conserva lo que compró.
  const limiteFotos = contratoDePedido(pedido).limiteFotos;

  // Fotos ya subidas (sin la subcarpeta de derivados: el cliente solo
  // debe ver los archivos que él mismo subió)
  const supabase = crearClienteAdmin();
  const archivos = await listarArchivos(supabase, pedido.id, 200);

  // El acceso que el cliente ya creó para su panel (sin el PIN: ese ni existe en claro).
  const { data: acceso } = await supabase
    .from("accesos_anfitrion")
    .select("usuario, telefono")
    .eq("pedido_id", pedido.id)
    .maybeSingle();

  return NextResponse.json({
    // Ya enviado: ¿puede volver a completar o corregir lo que contestó?
    editable: estado === "completado" && (await correccionAbierta(supabase, pedido)),
    acceso: acceso ? { usuario: acceso.usuario as string, telefono: acceso.telefono as string } : null,
    telefonoCliente: (pedido.clientes?.telefono as string | null) ?? "",
    estado,
    ampliacion,
    respuestas: formulario.respuestas ?? {},
    bloques,
    limiteFotos: Number.isFinite(limiteFotos) ? limiteFotos : null,
    plan: pedido.plan,
    // Quien llegó solo desde el espacio de plantillas no ha oído hablar de planes
    // (no se le enseñaron precios): el plan lo confirma el equipo después.
    mostrarPlan: pedido.origen !== "catalogo",
    tipoEvento: pedido.tipo_evento,
    nombreCliente: pedido.clientes?.nombre ?? "",
    fotos: archivos.map((a) => ({ nombre: a.nombre, ruta: rutaOriginal(pedido.id, a.nombre) })),
  });
}

// PATCH /api/formulario/[token] → guardar progreso (autosave)
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;

  const freno = limitar(`formulario:${token}`, FRENO_GUARDADO);
  if (!freno.ok) {
    return NextResponse.json(
      { error: "Demasiados guardados seguidos. Espera un momento." },
      { status: 429, headers: { "Retry-After": String(freno.esperaS) } }
    );
  }

  const formulario = await buscarFormulario(token);
  if (!formulario) {
    return NextResponse.json({ error: "Formulario no encontrado" }, { status: 404 });
  }
  const body = await req.json().catch(() => null);
  if (!body || typeof body.respuestas !== "object") {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }

  const supabase = crearClienteAdmin();
  const correccion = yaEnviado(formulario);
  if (correccion && !(await correccionAbierta(supabase, formulario.pedidos))) {
    return NextResponse.json({ error: CERRADO }, { status: 409 });
  }

  // Corregir un formulario enviado no lo devuelve a «en progreso»: el panel lo sigue viendo completado.
  const respuestas = sanearRespuestasConfirmaciones(body.respuestas);
  const { error } = await supabase
    .from("formularios")
    .update(correccion ? { respuestas } : { respuestas, estado: "en_progreso" })
    .eq("id", formulario.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (correccion) await avisarCorreccion(supabase, formulario.pedidos);
  return NextResponse.json({ ok: true });
}

// POST /api/formulario/[token] → marcar como completado
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const formulario = await buscarFormulario(token);
  if (!formulario) {
    return NextResponse.json({ error: "Formulario no encontrado" }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));
  const supabase = crearClienteAdmin();
  const respuestasFinales = sanearRespuestasConfirmaciones(body.respuestas ?? formulario.respuestas);

  const correccion = yaEnviado(formulario);
  if (correccion && !(await correccionAbierta(supabase, formulario.pedidos))) {
    return NextResponse.json({ error: CERRADO }, { status: 409 });
  }

  // ¿Cómo quiere recibir las confirmaciones? Solo se exige si el formulario de ESTE pedido lo pregunta
  // (la pregunta de RSVP depende del plan): sin ella, todo sigue como antes.
  const pideCanal = construirFormulario(
    formulario.pedidos.tipo_evento as TipoEvento,
    contextoDePedido(formulario.pedidos)
  ).some((b) => b.preguntas.some((q) => q.tipo === "rsvp"));
  // (Una ampliación por cortesía no vuelve a preguntarlo: el cliente ya había terminado antes de que existiera.)
  // Al corregir solo se revisa si eligió un canal: un formulario anterior a esa pregunta no queda atrapado.
  const config = leerConfigConfirmaciones(respuestasFinales["config_rsvp"]);
  if (pideCanal && (!formulario.fecha_completado || (correccion && config.canal))) {
    const { data: acceso } = await supabase
      .from("accesos_anfitrion")
      .select("usuario")
      .eq("pedido_id", formulario.pedido_id)
      .maybeSingle();
    const problema = problemaDeConfirmaciones(config, !!acceso);
    if (problema) return NextResponse.json({ error: problema }, { status: 400 });
    // Si al final eligió WhatsApp, el usuario y el PIN que pudo haber creado antes ya no valen.
    if (config.canal === "whatsapp" && acceso) {
      await supabase.from("accesos_anfitrion").delete().eq("pedido_id", formulario.pedido_id);
    }
  }

  const { error } = await supabase
    .from("formularios")
    .update({
      respuestas: respuestasFinales,
      estado: "completado",
      // Una corrección conserva la fecha del primer envío (de ella dependen las cortesías).
      ...(correccion && formulario.fecha_completado ? {} : { fecha_completado: new Date().toISOString() }),
    })
    .eq("id", formulario.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  // El equipo ya recibió su aviso con el primer cambio (PATCH).
  if (correccion) return NextResponse.json({ ok: true });

  // Avanza el pedido en el pipeline si aún estaba en etapas iniciales
  const pedido = formulario.pedidos;
  if (["nuevo", "formulario_enviado"].includes(pedido.estado)) {
    await supabase
      .from("pedidos")
      .update({ estado: "formulario_completado" })
      .eq("id", pedido.id);
  }

  // Si el pedido es de una agencia, ella también se entera (solo la primera vez que se completa).
  if (pedido.agencia_id && !formulario.fecha_completado) {
    await avisarALaAgencia(supabase, pedido.agencia_id as string, "formulario_completo", { cliente: pedido.clientes?.nombre ?? undefined });
  }

  // Aviso al equipo por la bandeja de salida (lib/avisos.ts): queda
  // encolado con reintentos aunque Resend falle ahora mismo, y la
  // respuesta al cliente no espera al correo.
  await encolarAvisoEquipo(
    supabase,
    "formulario_completado",
    {
      nombre: pedido.clientes?.nombre ?? "Cliente",
      detalle:
        (formulario.fecha_completado ? "Respondió lo nuevo de su invitación (cortesía) · " : "") +
        `${TIPOS_EVENTO[pedido.tipo_evento as TipoEvento]} · Plan ${PLANES[pedido.plan as Plan].nombre}`,
      rutaPanel: `/panel/pedidos/${pedido.id}`,
      urlBase: urlBase(),
    },
    { tipo: "pedido", id: pedido.id }
  );

  return NextResponse.json({ ok: true });
}
