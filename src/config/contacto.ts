/**
 * CONTACTO DEL EQUIPO PARA LAS AGENCIAS — edítalo AQUÍ
 * =====================================================
 * El portal de agencias manda a «escríbenos por WhatsApp». Si este
 * número se deja vacío, el portal dice «el WhatsApp con el que te contactamos»
 * en vez de inventar uno. Formato internacional, solo dígitos: "18095550000".
 *
 * Es el mismo WhatsApp comercial que usa la web de Invifty (VITE_WHATSAPP_NUMBER).
 */
export const WHATSAPP_SOPORTE_AGENCIAS = "18096134260";

/** Enlace de WhatsApp con un texto prellenado, o null si todavía no hay número. */
export function enlaceWhatsAppSoporte(texto: string): string | null {
  const n = WHATSAPP_SOPORTE_AGENCIAS.replace(/\D/g, "");
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(texto)}` : null;
}

/**
 * DÓNDE VIVEN LOS TEXTOS LEGALES
 * ==============================
 * Los Términos y la Política de privacidad se publican en la web de Invifty (una sola
 * copia, para que nunca digan cosas distintas). Studio solo enlaza a ellos desde donde
 * se piden datos: el formulario del cliente, /empezar, la entrada al portal y la
 * confirmación de asistencia de los invitados.
 */
export const URL_PRIVACIDAD = "https://invifty.com/privacidad";
export const URL_TERMINOS = "https://invifty.com/terminos";
