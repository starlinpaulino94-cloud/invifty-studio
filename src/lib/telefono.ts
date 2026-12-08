/**
 * TELÉFONOS COMPARABLES
 * ======================
 * "809-269-3214", "(809) 269 3214" y "18092693214" son el mismo WhatsApp.
 * Vive aparte porque lo comparten dos sitios que TIENEN que coincidir: el
 * alta de pedidos del panel (lib/acciones.ts) y la llegada de leads desde
 * la web (api/public/leads). Si cada uno normalizara a su manera, el mismo
 * cliente entraría dos veces y la conversión del lead no lo encontraría.
 */

/** Solo dígitos, en formato WhatsApp: a los 10 dígitos dominicanos se les antepone el 1. */
export function normalizarTelefono(t: string): string {
  const digitos = (t ?? "").replace(/\D/g, "");
  return digitos.length === 10 ? `1${digitos}` : digitos;
}

/**
 * ¿Tiene forma de teléfono real? Entre 10 y 15 dígitos ya normalizado
 * (lo que admite la numeración internacional). No comprueba que exista:
 * eso lo hace el equipo al escribirle por WhatsApp.
 */
export function telefonoValido(normalizado: string): boolean {
  return /^\d{10,15}$/.test(normalizado);
}

/**
 * Qué le falta o le sobra a un WhatsApp escrito a mano, dicho en claro, o null
 * si está bien. Sirve para avisar en el formulario QUÉ corregir, en vez de un
 * «obligatorio» que no ayuda cuando el campo trae algo (letras, un número corto).
 */
export function problemaDeTelefono(escrito: string): string | null {
  const crudo = (escrito ?? "").trim();
  if (!crudo) return "Escribe el WhatsApp del cliente.";
  const digitos = normalizarTelefono(crudo);
  if (!digitos) return `El WhatsApp «${crudo.slice(0, 30)}» no tiene ningún número. Escríbelo así: 809-555-0101.`;
  if (!telefonoValido(digitos)) {
    const n = digitos.length;
    return n < 10
      ? `Al WhatsApp le faltan números: tiene ${n} y necesita al menos 10 (por ejemplo 809-555-0101).`
      : `El WhatsApp tiene ${n} números y es demasiado largo (máximo 15, con el código del país).`;
  }
  return null;
}

/**
 * El WhatsApp de un cliente es OPCIONAL: un pedido puede nacer solo con el
 * nombre. Vacío (o solo espacios) = «sin número» (`null`, nunca ''), porque en
 * la base dos '' chocarían en el índice único y varios NULL conviven. Si SÍ
 * se escribió algo, tiene que ser un número de verdad: es mejor avisar que
 * guardar «829-45» como si fuera un contacto.
 */
export function leerTelefonoOpcional(escrito: string): { telefono: string | null } | { error: string } {
  if (!(escrito ?? "").trim()) return { telefono: null };
  const problema = problemaDeTelefono(escrito);
  if (problema) return { error: problema };
  return { telefono: normalizarTelefono(escrito) };
}
