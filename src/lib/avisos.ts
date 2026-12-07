import type { SupabaseClient } from "@supabase/supabase-js";
import { configuracionEnvio, enviarCorreo, escaparHtml, plantillaCorreo } from "./notificaciones";
import { registrarError } from "./registro";
import { esEntornoDePruebas } from "./entorno";

/**
 * LA BANDEJA DE SALIDA (outbox de avisos)
 * ========================================
 * Antes, un aviso era un fetch a Resend en medio de la petición: si
 * fallaba, desaparecía sin dejar ni el intento. Ahora cada aviso es una
 * FILA en `avisos` — se encola primero, se intenta enviar después, y la
 * fila recuerda el resultado. De ahí salen tres garantías:
 *
 *  1. NADA SE ESFUMA. El fallo queda escrito (estado, intentos, error) y
 *     el repaso diario del cron lo reintenta hasta 5 veces.
 *  2. LA PETICIÓN NO ESPERA AL CORREO. Encolar es un insert; el envío va
 *     después y en paralelo (y si no llega a tiempo, lo barre el cron).
 *  3. SE PUEDE AUDITAR. "¿Le avisamos al equipo cuando el cliente
 *     aprobó?" es una consulta, no un acto de fe.
 *
 * Solo correos INTERNOS al equipo: el destinatario sale de
 * NOTIFICACIONES_EMAIL, nunca de datos del cliente o del invitado.
 */

export const MAX_INTENTOS = 5;

/** Un aviso fallado se reintenta hasta agotar los intentos. */
export function debeReintentar(intentos: number): boolean {
  return intentos < MAX_INTENTOS;
}

export type TipoAviso =
  | "formulario_completado"
  | "revision_aprobada"
  | "revision_cambios"
  | "comentario_nuevo"
  | "portal_activado"
  | "portal_colaborador"
  | "portal_textos"
  | "portal_password"
  | "pago_reportado"
  | "plantilla_elegida"
  | "pago_paypal"
  | "agencia_activada"
  | "agencia_pide_cupos"
  | "venta_portal_agencia"
  | "alerta_control"
  | "resumen_semanal"
  | "error_nuevo";

export interface ContextoAviso {
  /** Nombre del cliente o del evento; se escapa aquí, no en quien llama. */
  nombre: string;
  /** Detalle corto adicional (plan, sección comentada…). Opcional. */
  detalle?: string;
  /** Ruta del panel a la que lleva el botón (ej. /panel/pedidos/<id>). */
  rutaPanel: string;
  /** Base pública (https://studio.invifty.com); va como parámetro para poder probarse. */
  urlBase: string;
}

/**
 * El asunto y el cuerpo de cada tipo de aviso. Pura: mismos datos, mismo
 * correo — así las pruebas pueden afirmar qué sale y qué NO sale (jamás
 * un teléfono ni una lista de invitados).
 */
export function construirAviso(
  tipo: TipoAviso,
  ctx: ContextoAviso
): { asunto: string; cuerpo_html: string } {
  const nombre = escaparHtml(ctx.nombre);
  const detalle = ctx.detalle ? escaparHtml(ctx.detalle) : "";
  const url = `${ctx.urlBase}${ctx.rutaPanel}`;

  const piezas: Record<TipoAviso, { asunto: string; titulo: string; texto: string; boton: string }> = {
    formulario_completado: {
      asunto: `📋 Formulario completado — ${ctx.nombre}`,
      titulo: "✅ Formulario completado",
      texto: `<strong>${nombre}</strong> terminó de llenar su formulario${detalle ? ` (${detalle})` : ""}. El pedido está listo para pasar a diseño.`,
      boton: "Ver pedido en el panel →",
    },
    revision_aprobada: {
      asunto: `🎉 ¡${ctx.nombre} aprobó su invitación!`,
      titulo: "🎉 Invitación aprobada",
      texto: `<strong>${nombre}</strong> aprobó su invitación${detalle ? ` (${detalle})` : ""}. Quedó bloqueada contra cambios accidentales: ya se puede publicar.`,
      boton: "Ver invitación →",
    },
    revision_cambios: {
      asunto: `✏️ ${ctx.nombre} pidió cambios en su invitación`,
      titulo: "✏️ Cambios solicitados",
      texto: `<strong>${nombre}</strong> revisó su invitación y pidió cambios${detalle ? `: “${detalle}”` : ""}. Sus comentarios están en el panel.`,
      boton: "Ver comentarios →",
    },
    comentario_nuevo: {
      asunto: `💬 Comentario nuevo de ${ctx.nombre}`,
      titulo: "💬 Comentario nuevo",
      texto: `<strong>${nombre}</strong> dejó un comentario en su revisión${detalle ? ` (sección ${detalle})` : ""}.`,
      boton: "Ver comentario →",
    },
    portal_activado: {
      asunto: `🔑 ${ctx.nombre} activó su portal`,
      titulo: "🔑 Portal activado",
      texto: `<strong>${nombre}</strong> activó su cuenta del portal de clientes${detalle ? ` (${detalle})` : ""}. Ya puede entrar con su propia contraseña.`,
      boton: "Ver en el panel →",
    },
    agencia_activada: {
      asunto: `🤝 ${ctx.nombre} activó su portal de agencia`,
      titulo: "🤝 Portal de agencia activado",
      texto: `<strong>${nombre}</strong> activó su acceso al portal de agencias${detalle ? ` (${detalle})` : ""}. Ya puede ver sus invitaciones, cupos y ganancias.`,
      boton: "Ver la agencia →",
    },
    venta_portal_agencia: {
      asunto: `🛒 ${ctx.nombre}: venta registrada por una agencia`,
      titulo: "🛒 Venta desde el portal de agencia",
      texto: `Una agencia registró una venta para <strong>${nombre}</strong>${detalle ? ` (${detalle})` : ""}. Ya se le envió el formulario y se gastó su cupo.`,
      boton: "Ver el pedido →",
    },
    agencia_pide_cupos: {
      asunto: `📦 ${ctx.nombre} pide más cupos`,
      titulo: "📦 Solicitud de cupos",
      texto: `<strong>${nombre}</strong> pidió más cupos desde su portal${detalle ? `: ${detalle}` : ""}. Coordina el paquete y el pago con la agencia.`,
      boton: "Ver la agencia →",
    },
    portal_colaborador: {
      asunto: `👥 Colaborador nuevo en la cuenta de ${ctx.nombre}`,
      titulo: "👥 Colaborador activado",
      texto: `Un colaborador de <strong>${nombre}</strong> activó su acceso al portal${detalle ? ` (${detalle})` : ""}.`,
      boton: "Ver en el panel →",
    },
    portal_textos: {
      asunto: `📝 ${ctx.nombre} editó los textos de su invitación`,
      titulo: "📝 Textos editados",
      texto: `<strong>${nombre}</strong> ajustó los textos de su invitación desde el portal${detalle ? ` (${detalle})` : ""}. Échales un vistazo antes del próximo envío.`,
      boton: "Ver invitación →",
    },
    pago_reportado: {
      asunto: `💰 ${ctx.nombre} reportó un pago${detalle ? ` de ${ctx.detalle}` : ""}`,
      titulo: "💰 Pago reportado",
      texto: `<strong>${nombre}</strong> dice haber transferido${detalle ? ` <strong>${detalle}</strong>` : ""}. Revisa el comprobante contra el banco y confírmalo o recházalo — el balance no se mueve hasta entonces.`,
      boton: "Revisar en la ficha →",
    },
    plantilla_elegida: {
      asunto: `🎨 ${ctx.nombre} eligió una plantilla`,
      titulo: "🎨 Un cliente eligió su plantilla",
      texto: `<strong>${nombre}</strong> eligió una plantilla desde el espacio compartido${detalle ? ` (${detalle})` : ""}. Todavía NO tiene el formulario: escríbele por WhatsApp para confirmar el plan y el pago, y cuando el pago esté confirmado, envíaselo desde la ficha del pedido.`,
      boton: "Ver el pedido →",
    },
    pago_paypal: {
      asunto: `💳 ${ctx.nombre} llegó de pagar con PayPal`,
      titulo: "💳 Un cliente llegó de pagar con PayPal",
      texto: `<strong>${nombre}</strong> volvió de PayPal${detalle ? ` (${detalle})` : ""} y ya está llenando el formulario de su invitación. <strong>El pago está por verificar</strong>: la web no puede comprobarlo. Confírmalo en PayPal antes de producir y registra el pago desde la ficha.`,
      boton: "Verificar y ver el pedido →",
    },
    alerta_control: {
      asunto: `🚨 ${ctx.nombre}`,
      titulo: `🚨 ${nombre}`,
      texto: `${detalle ? detalle.replace(/\n/g, "<br>") : "Revisa el panel."}`,
      boton: "Abrir en el panel →",
    },
    resumen_semanal: {
      asunto: `📊 ${ctx.nombre}`,
      titulo: `📊 ${nombre}`,
      texto: `${detalle ? detalle.replace(/\n/g, "<br>") : ""}`,
      boton: "Ver los canales →",
    },
    error_nuevo: {
      asunto: `⚠️ Error en Studio — ${ctx.nombre}`,
      titulo: "⚠️ Error nuevo en Invifty Studio",
      texto: `Apareció un error en <strong>${nombre}</strong>${detalle ? `: ${detalle}` : ""}. No lleva datos de clientes. Si se repite mucho, te volveremos a avisar.`,
      boton: "Ver los errores →",
    },
    portal_password: {
      asunto: `🔐 ${ctx.nombre} usó su enlace de recuperación`,
      titulo: "🔐 Contraseña restablecida",
      texto: `<strong>${nombre}</strong> eligió una contraseña nueva con el enlace de recuperación. Si nadie la pidió, hay que revisarlo.`,
      boton: "Ver en el panel →",
    },
  };

  const p = piezas[tipo];
  return {
    asunto: p.asunto,
    cuerpo_html: plantillaCorreo(`
      <h1 style="font-size: 18px; color: #111; margin: 0 0 6px;">${p.titulo}</h1>
      <p style="font-size: 14px; color: #555; margin: 0 0 20px; line-height: 1.6;">${p.texto}</p>
      <a href="${url}"
         style="display: inline-block; background: #D4AF37; color: #000; text-decoration: none; font-weight: bold; font-size: 13px; padding: 12px 24px; border-radius: 10px;">
        ${p.boton}
      </a>`),
  };
}

/* ============================================================
   NOVEDADES: el timbre del panel
   ============================================================ */

/**
 * Lo que se ve en la campana del panel. Sale del MISMO sitio que el correo
 * (encolarAvisoEquipo), así que toda novedad que ya avisaba por email aparece
 * también dentro del sistema, y al revés: con el correo sin configurar el
 * equipo sigue enterándose al abrir el panel.
 *
 * Texto plano (React lo escapa al pintarlo) y sin datos de contacto del
 * cliente: ni teléfono ni correo, igual que el email.
 */
export function construirNovedad(
  tipo: TipoAviso,
  ctx: ContextoAviso
): { titulo: string; detalle: string | null; ruta: string } {
  const n = ctx.nombre;
  const titulos: Record<TipoAviso, string> = {
    formulario_completado: `${n} completó su formulario`,
    revision_aprobada: `${n} aprobó su invitación`,
    revision_cambios: `${n} pidió cambios en su invitación`,
    comentario_nuevo: `Comentario nuevo de ${n}`,
    portal_activado: `${n} activó su portal`,
    portal_colaborador: `Colaborador nuevo en la cuenta de ${n}`,
    agencia_activada: `${n} activó su portal de agencia`,
    agencia_pide_cupos: `${n} pide más cupos`,
    venta_portal_agencia: `Venta de agencia: ${n}`,
    portal_textos: `${n} editó los textos de su invitación`,
    portal_password: `${n} restableció su contraseña`,
    pago_reportado: `${n} reportó un pago`,
    plantilla_elegida: `${n} eligió una plantilla`,
    pago_paypal: `${n} llegó de pagar con PayPal (por verificar)`,
    alerta_control: n,
    resumen_semanal: n,
    error_nuevo: `Error nuevo en ${n}`,
  };
  return { titulo: titulos[tipo], detalle: ctx.detalle?.trim() || null, ruta: ctx.rutaPanel };
}

/**
 * Deja la novedad en la tabla. Nunca lanza: si la tabla aún no está migrada
 * o falla la base, se anota y quien llama sigue (el cliente no debe notar que
 * al equipo no le llegó el timbre).
 */
export async function registrarNovedad(
  admin: SupabaseClient,
  tipo: TipoAviso,
  ctx: ContextoAviso
): Promise<void> {
  // Los errores tienen su propia pantalla; meterlos aquí solo duplicaría ruido.
  if (tipo === "error_nuevo") return;
  try {
    const n = construirNovedad(tipo, ctx);
    const { error } = await admin.from("novedades").insert({
      tipo, titulo: n.titulo, detalle: n.detalle, ruta: n.ruta,
    });
    if (error) registrarError("novedades", error, { tipo, codigo: error.code, paso: "registrar" });
  } catch (e) {
    registrarError("novedades", e, { tipo, paso: "registrar" });
  }
}

export interface ReferenciaAviso {
  tipo: "pedido" | "invitacion" | "revision" | "cliente" | "error" | "agencia";
  id: string;
}

/**
 * Encola un aviso para todo el equipo (una fila por destinatario) e
 * intenta enviarlo YA, sin bloquear a quien llama. Si el intento no
 * llega, la fila queda pendiente y el repaso diario la barre.
 *
 * Sin NOTIFICACIONES_EMAIL configurado no se encola ningún CORREO (una cola
 * que crece sin nadie que la reciba solo acumula basura), pero la novedad
 * del panel sí queda registrada.
 */
export async function encolarAvisoEquipo(
  admin: SupabaseClient,
  tipo: TipoAviso,
  ctx: ContextoAviso,
  /** null = el aviso no es de un pedido, invitación o cliente en concreto (alertas y resúmenes). */
  referencia: ReferenciaAviso | null
): Promise<void> {
  // El timbre del panel va PRIMERO y no depende del correo: sin Resend
  // configurado el equipo igual se entera al abrir el panel.
  await registrarNovedad(admin, tipo, ctx);

  const config = configuracionEnvio();
  if (!config) return;

  const construido = construirAviso(tipo, ctx);
  // En el entorno de pruebas el correo lo dice en el asunto: que nadie
  // confunda un aviso de prueba con uno de un cliente de verdad.
  const asunto = esEntornoDePruebas() ? `[PRUEBAS] ${construido.asunto}` : construido.asunto;
  const cuerpo_html = construido.cuerpo_html;
  const filas = config.destinatarios.map((destinatario) => ({
    tipo,
    canal: "email",
    destinatario,
    referencia_tipo: referencia?.tipo ?? null,
    referencia_id: referencia?.id ?? null,
    asunto,
    cuerpo_html,
  }));

  const { error } = await admin.from("avisos").insert(filas);
  if (error) {
    // Tabla aún sin migrar o fallo real: se anota y la operación sigue.
    registrarError("avisos", error, { tipo, codigo: error.code, paso: "encolar" });
    return;
  }

  // Intento inmediato, sin await de quien llama arriba: la petición del
  // cliente no debe esperar a Resend.
  procesarAvisosPendientes(admin, filas.length).catch((e) =>
    registrarError("avisos", e, { tipo, paso: "intento inmediato" })
  );
}

/**
 * Barre la bandeja: toma pendientes con intentos disponibles y los envía
 * uno a uno, anotando el resultado. La llama el cron diario (garantía) y
 * el intento inmediato tras encolar (rapidez). Reprocesar no duplica: un
 * aviso enviado deja de estar pendiente.
 */
export async function procesarAvisosPendientes(
  admin: SupabaseClient,
  maximo = 25
): Promise<{ enviados: number; fallidos: number }> {
  const { data, error } = await admin
    .from("avisos")
    .select("id, destinatario, asunto, cuerpo_html, intentos")
    .eq("estado", "pendiente")
    .lte("programado_en", new Date().toISOString())
    .order("programado_en")
    .limit(maximo);

  if (error) {
    registrarError("avisos", error, { codigo: error.code, paso: "listar" });
    return { enviados: 0, fallidos: 0 };
  }

  let enviados = 0;
  let fallidos = 0;

  for (const aviso of data ?? []) {
    const fallo = await enviarCorreo([aviso.destinatario], aviso.asunto, aviso.cuerpo_html);
    const intentos = aviso.intentos + 1;

    if (!fallo) {
      enviados++;
      await admin
        .from("avisos")
        .update({ estado: "enviado", intentos, error: null, enviado_en: new Date().toISOString() })
        .eq("id", aviso.id);
    } else {
      // Sigue pendiente mientras queden intentos; después, fallido y visible.
      const agotado = !debeReintentar(intentos);
      if (agotado) fallidos++;
      await admin
        .from("avisos")
        .update({ estado: agotado ? "fallido" : "pendiente", intentos, error: fallo })
        .eq("id", aviso.id);
    }
  }

  return { enviados, fallidos };
}
