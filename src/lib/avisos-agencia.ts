import { escaparHtml, plantillaCorreo } from "./notificaciones";
import { debeAvisar as debeAvisarPref, type TipoAvisoAgencia } from "./venta-agencia";

/**
 * EL CORREO QUE RECIBE LA AGENCIA
 * ================================
 * Solo lo que la agencia ya puede ver en su portal: el nombre de su cliente, el
 * plan y el estado. Nunca respuestas del formulario, teléfonos, correos, pagos,
 * ni el enlace del formulario del cliente. Pura: mismos datos, mismo correo.
 */

export interface ContextoAvisoAgencia {
  agencia: string;
  /** Nombre del cliente (ya visible para la agencia). */
  cliente?: string;
  /** Plan o dato corto ya visible en el portal. */
  detalle?: string;
  /** URL base pública, para el botón al portal. */
  urlBase: string;
  /** A qué parte del portal lleva (sin barra inicial). */
  seccion?: string;
}

export function construirAvisoAgencia(tipo: TipoAvisoAgencia, ctx: ContextoAvisoAgencia): { asunto: string; cuerpo_html: string } {
  const cliente = escaparHtml(ctx.cliente ?? "tu cliente");
  const detalle = ctx.detalle ? escaparHtml(ctx.detalle) : "";
  const textos: Record<TipoAvisoAgencia, { asunto: string; titulo: string; texto: string; boton: string }> = {
    formulario_completo: {
      asunto: `📝 ${ctx.cliente ?? "Tu cliente"} ya llenó su formulario`,
      titulo: "📝 Formulario completo",
      texto: `<strong>${cliente}</strong> ya llenó su formulario. Empezamos a trabajar en su invitación.`,
      boton: "Ver mis invitaciones →",
    },
    publicada: {
      asunto: `🎉 La invitación de ${ctx.cliente ?? "tu cliente"} ya está publicada`,
      titulo: "🎉 Invitación publicada",
      texto: `La invitación de <strong>${cliente}</strong> ya está en línea. Puedes ver su enlace en tu portal.`,
      boton: "Ver la invitación →",
    },
    cupos_bajos: {
      asunto: `📦 Te quedan pocos cupos${ctx.detalle ? ` (${ctx.detalle})` : ""}`,
      titulo: "📦 Cupos bajos",
      texto: `${detalle ? `<strong>${detalle}</strong>. ` : ""}Pide más desde tu portal antes de quedarte sin ellos.`,
      boton: "Ir a mis cupos →",
    },
    regalo: {
      asunto: `🎁 Invifty te regaló invitaciones${ctx.detalle ? ` (${ctx.detalle})` : ""}`,
      titulo: "🎁 ¡Tienes invitaciones de regalo!",
      texto: `${detalle ? `Invifty te regaló <strong>${detalle}</strong>. ` : ""}Ya están en tus cupos: úsalas como cualquier otra. ¡Gracias por tu trabajo!`,
      boton: "Ver mis cupos →",
    },
  };
  const t = textos[tipo];
  const base = ctx.urlBase.replace(/\/+$/, "");
  const ruta = ctx.seccion ? `/agencia/${ctx.seccion}` : "/agencia";
  const cuerpo = `
    <h2 style="margin:0 0 12px;font-size:18px;color:#0D0D0F;">${t.titulo}</h2>
    <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#333;">${t.texto}</p>
    <p style="margin:0 0 24px;"><a href="${escaparHtml(base + ruta)}" style="background:#0D0D0F;color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;font-size:13px;">${t.boton}</a></p>
    <p style="margin:0;font-size:11px;color:#999;">Recibes este correo porque tienes un portal de agencia en Invifty. Puedes apagar cada aviso en «Avisos» dentro de tu portal.</p>`;
  return { asunto: t.asunto, cuerpo_html: plantillaCorreo(cuerpo) };
}

/* ---------- ¿a quién, y si de verdad se manda? ---------- */

export interface CuentaParaAviso {
  email: string;
  estado: string;
  avisos: unknown;
}

export interface DecisionAvisoAgencia {
  destinatario: string;
  asunto: string;
  cuerpo_html: string;
}

/**
 * Decide si se manda el aviso y a quién. El destinatario SIEMPRE es el correo de
 * la cuenta de ESA agencia (lo que el llamador buscó por agencia_id): nunca un
 * dato del cliente. No se manda si la cuenta no está activa (pendiente o
 * suspendida), si la agencia apagó ese aviso, o si el envío no está configurado.
 */
export function decidirAvisoAgencia(e: {
  cuenta: CuentaParaAviso | null;
  tipo: TipoAvisoAgencia;
  ctx: ContextoAvisoAgencia;
  envioConfigurado: boolean;
  esPruebas?: boolean;
}): DecisionAvisoAgencia | null {
  if (!e.envioConfigurado || !e.cuenta) return null;
  if (e.cuenta.estado !== "activa") return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.cuenta.email)) return null;
  if (!debeAvisarPref(e.cuenta.avisos, e.tipo)) return null;
  const c = construirAvisoAgencia(e.tipo, e.ctx);
  return { destinatario: e.cuenta.email, asunto: e.esPruebas ? `[PRUEBAS] ${c.asunto}` : c.asunto, cuerpo_html: c.cuerpo_html };
}
