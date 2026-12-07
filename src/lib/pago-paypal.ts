import { normalizarTelefono, telefonoValido } from "./telefono";
import { TIPOS_EVENTO } from "./planes";
import type { Plan, TipoEvento } from "./tipos";

/**
 * PAGO CON PAYPAL EN INVIFTY WEB → FORMULARIO DE STUDIO
 * ======================================================
 * Invifty Web cobra con enlaces de pago de PayPal (uno por plan). Cada enlace
 * se configura en PayPal para devolver al cliente, al terminar de pagar, a:
 *
 *     https://studio.invifty.com/empezar?plan=<id del plan en la web>
 *
 * Esa página (app/empezar) pide primero los datos de contacto y crea el
 * pedido con su formulario (api/public/empezar); después lleva al cliente a
 * /f/<token> para que cuente su evento.
 *
 * LO QUE ESTE FLUJO NO PUEDE SABER: si el pago fue real. PayPal devuelve al
 * cliente a una dirección fija; quien conozca esa dirección puede abrirla sin
 * haber pagado. Por eso el pedido nace marcado «pago por verificar» y el
 * equipo lo contrasta con PayPal antes de producir (el aviso y la nota del
 * pedido lo dicen). Verificarlo de forma automática exigiría un webhook de
 * PayPal con su clave secreta en el servidor; no se hizo todavía.
 *
 * Todo lo de aquí es puro (sin base ni red) para poder probarse con lupa:
 * la ruta pública solo hace de cartero.
 */

/**
 * Los planes tal como los llama la web y a qué plan de Studio corresponden.
 * La web vende en dólares y Studio cobra en pesos. Para no mezclar monedas, el
 * pedido entra con precio 0 y el monto en USD que pagó queda escrito en sus
 * notas: el equipo registra el pago real (en pesos) cuando lo confirme.
 *
 * «A medida» (el plan Luxury de Studio) NO está aquí A PROPÓSITO: es un diseño
 * desde cero con precio «Desde» que se cotiza por WhatsApp, no se cobra con un
 * botón de PayPal. Por eso /empezar?plan=a-medida no es una dirección válida.
 */
export const PLANES_WEB: Readonly<Record<string, { plan: Plan; nombre: string; usd: number }>> = {
  esencial: { plan: "esencial", nombre: "Esencial", usd: 25 },
  popular: { plan: "popular", nombre: "Popular", usd: 49 },
  premium: { plan: "premium", nombre: "Premium", usd: 79 },
};

/** ¿Es un plan que la web cobra con PayPal? Acepta solo los ids exactos. */
export function planWebValido(id: unknown): id is keyof typeof PLANES_WEB {
  return typeof id === "string" && Object.hasOwn(PLANES_WEB, id);
}

export interface InicioPagoValidado {
  planWeb: string;
  nombre: string;
  telefono: string;
  email: string | null;
  tipoEvento: TipoEvento;
  clave: string;
}

export type ResultadoInicioPago =
  | { ok: true; inicio: InicioPagoValidado }
  | { ok: false; error: string };

const texto = (v: unknown, max: number): string =>
  typeof v === "string" ? v.trim().slice(0, max) : "";

/** Forma razonable de correo; no prueba que exista (eso lo hace quien le escribe). */
const FORMA_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * La aduana de POST /api/public/empezar: recibe texto de cualquiera. Mejor
 * rechazar de más que crear un pedido que nadie puede atender.
 */
export function validarInicioPago(body: unknown): ResultadoInicioPago {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Datos inválidos." };
  }
  const b = body as Record<string, unknown>;

  if (!planWebValido(b.plan)) return { ok: false, error: "No reconocemos ese plan." };

  const nombre = texto(b.nombre, 100);
  if (nombre.length < 2) return { ok: false, error: "Escribe tu nombre completo." };

  const telefono = normalizarTelefono(texto(b.telefono, 30));
  if (!telefonoValido(telefono)) {
    return { ok: false, error: "El WhatsApp no parece válido. Revísalo: es como te escribiremos." };
  }

  // El correo es opcional, pero si viene tiene que parecer un correo.
  const correo = texto(b.email, 120).toLowerCase();
  if (correo && !FORMA_CORREO.test(correo)) {
    return { ok: false, error: "El correo no parece válido. Revísalo o déjalo en blanco." };
  }

  const tipo = texto(b.tipo_evento, 40);
  if (!Object.hasOwn(TIPOS_EVENTO, tipo)) return { ok: false, error: "Elige el tipo de evento." };

  // Dato personal que se nos confía para contactarlo: sin consentimiento no hay pedido.
  if (b.consentimiento !== true) return { ok: false, error: "Falta aceptar que te contactemos." };

  // La genera el navegador (un UUID por intento): convierte el doble clic en un solo pedido.
  const clave = texto(b.clave_idempotencia, 64);
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(clave)) return { ok: false, error: "Falta la clave de envío." };

  return {
    ok: true,
    inicio: {
      planWeb: b.plan as string,
      nombre,
      telefono,
      email: correo || null,
      tipoEvento: tipo as TipoEvento,
      clave,
    },
  };
}

/**
 * La clave que se guarda en `pedidos.clave_eleccion` (índice único). Lleva un
 * prefijo propio para no chocar nunca con las claves del espacio de plantillas.
 */
export function claveDePedidoPaypal(clave: string): string {
  return `pp:${clave}`;
}

/**
 * La nota que queda en el pedido para quien lo atienda. Sin datos del
 * cliente (ya están en su ficha) y sin afirmar que el pago es un hecho.
 */
export function notaDePagoPaypal(planWeb: string): string {
  const p = PLANES_WEB[planWeb];
  return (
    `Llegó desde PayPal a «${p.nombre}» (US$${p.usd}). PAGO POR VERIFICAR: ` +
    "la web no puede comprobar el cobro; confírmalo en PayPal antes de producir " +
    "y registra el pago en pesos desde la ficha. Si no aparece en PayPal, no se produce."
  );
}

/** La dirección del formulario del cliente. */
export function rutaDelFormulario(token: string): string {
  return `/f/${token}`;
}
