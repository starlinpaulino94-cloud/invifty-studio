/**
 * CONTACTO DEL EQUIPO PARA LAS AGENCIAS — edítalo AQUÍ
 * =====================================================
 * El portal de agencias manda a «escríbenos por WhatsApp». Mientras este
 * número esté vacío, el portal dice «el WhatsApp con el que te contactamos»
 * en vez de inventar uno. Formato internacional, solo dígitos: "18095550000".
 *
 * ⚠️ PENDIENTE (tarjeta 0.5): el número real de soporte lo pone el propietario.
 */
export const WHATSAPP_SOPORTE_AGENCIAS = "";

/** Enlace de WhatsApp con un texto prellenado, o null si todavía no hay número. */
export function enlaceWhatsAppSoporte(texto: string): string | null {
  const n = WHATSAPP_SOPORTE_AGENCIAS.replace(/\D/g, "");
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(texto)}` : null;
}
