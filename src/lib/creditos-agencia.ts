/**
 * CRÉDITOS DE LA AGENCIA ORGANIZADORA
 * ====================================
 * Los datos de la sección discreta que cierra una invitación de muestra
 * hecha para una agencia: su logo, cómo se llama y cómo contactarla.
 *
 * Todo lo que no es obligatorio se OMITE cuando falta: nunca se inventa un
 * Instagram ni una ciudad para que la sección «se vea completa».
 */
export interface CreditosAgencia {
  /** Nombre tal como debe leerse bajo el logo. */
  nombre: string;
  /** Ruta pública del logo: negro sobre fondo transparente (se tiñe con la paleta). */
  logo: string;
  /** Descripción del logo para lectores de pantalla. */
  logoAlt: string;
  /** WhatsApp solo con dígitos y código de país (18299104199). */
  whatsapp: string;
  /** Teléfono tal como se muestra (829-910-4199). */
  telefono: string;
  /** Usuario de Instagram, con o sin @. Opcional. */
  instagram?: string;
  /** Ciudad o zona de servicio. Opcional. */
  zona?: string;
}

/** https://wa.me/<dígitos>; null si el número no sirve. */
export function enlaceWhatsApp(numero: string): string | null {
  const digitos = numero.replace(/\D/g, "");
  return digitos.length >= 10 ? `https://wa.me/${digitos}` : null;
}

/** «@usuario» limpio y su enlace, o null si no hay (o no es un usuario válido). */
export function instagramDe(valor: string | undefined): { texto: string; url: string } | null {
  const usuario = (valor ?? "").trim().replace(/^@/, "");
  if (!/^[A-Za-z0-9._]{1,30}$/.test(usuario)) return null;
  return { texto: `@${usuario}`, url: `https://instagram.com/${usuario}` };
}
