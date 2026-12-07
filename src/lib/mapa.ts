/**
 * EL MAPA DE UN LUGAR — solo si el cliente pegó su enlace de Google Maps
 * ======================================================================
 * Regla del dueño: el cliente escribe el NOMBRE y la DIRECCIÓN del lugar y, aparte, pega el enlace de Google
 * Maps (Compartir → Copiar enlace). Si pega el enlace, la invitación muestra el mapa y los botones para llegar;
 * si NO lo pega, muestra solo la dirección escrita: ni mapa, ni botones.
 *
 * Seguridad: el enlace lo escribe una persona y acaba en un `href` y en un `iframe`. Por eso:
 *  · solo se aceptan https y dominios de Google Maps (lista cerrada); cualquier otra cosa se descarta;
 *  · el `iframe` NUNCA usa el enlace pegado: se arma una URL propia de Google (`output=embed`) con las
 *    coordenadas del enlace o, si el enlace es corto (maps.app.goo.gl) y no las trae, con la dirección escrita;
 *  · todo esto se aplica al MOSTRAR, así un valor guardado a mano en la base tampoco puede colar nada.
 */

const HOST_GOOGLE = /^(www\.)?google\.[a-z]{2,3}(\.[a-z]{2})?$/i;
const HOST_MAPS_GOOGLE = /^maps\.google\.[a-z]{2,3}(\.[a-z]{2})?$/i;

/** El primer enlace que haya en lo que el cliente pegó («Mira este lugar: https://maps.app.goo.gl/abc»). */
function primerEnlace(entrada: string): string | null {
  // Sin «https://» solo vale si el dominio empieza la palabra (no a mitad de «ftp://…» ni de «algo//…»).
  const m = /(https?:\/\/[^\s<>"']+|(?<![\w/.:@-])(?:maps\.app\.goo\.gl|goo\.gl\/maps|(?:www\.)?google\.[a-z.]{2,7}\/maps|maps\.google\.[a-z.]{2,7})[^\s<>"']*)/i.exec(entrada);
  if (!m) return null;
  let url = m[1].replace(/[)\].,;]+$/, "");
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  return url.replace(/^http:\/\//i, "https://");
}

/** El enlace de Google Maps, limpio y con https; `null` si no es de Google Maps (o está vacío). */
export function enlaceDeGoogleMaps(entrada: unknown): string | null {
  if (typeof entrada !== "string" || !entrada.trim() || entrada.length > 2000) return null;
  const candidato = primerEnlace(entrada.trim());
  if (!candidato) return null;
  let u: URL;
  try { u = new URL(candidato); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password) return null;
  const host = u.hostname.toLowerCase();
  const ruta = u.pathname;
  const esMaps =
    host === "maps.app.goo.gl" ||
    (host === "goo.gl" && /^\/maps(\/|$)/.test(ruta)) ||
    (HOST_GOOGLE.test(host) && /^\/maps(\/|$)/.test(ruta)) ||
    HOST_MAPS_GOOGLE.test(host);
  return esMaps ? u.toString() : null;
}

export interface Coordenadas { lat: number; lng: number }

const rango = (lat: number, lng: number): boolean => Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

/** Las coordenadas que el enlace largo trae (`@18.47,-69.89`, `!3d…!4d…`, `q=lat,lng`); los cortos no las traen. */
export function coordenadasDeEnlace(url: string): Coordenadas | null {
  const num = "(-?\\d{1,3}(?:\\.\\d+)?)";
  const patrones = [
    new RegExp(`!3d${num}!4d${num}`),
    new RegExp(`@${num},${num}`),
    new RegExp(`[?&](?:q|ll|query|center|destination)=${num}(?:,|%2C)\\s*${num}`, "i"),
  ];
  for (const p of patrones) {
    const m = p.exec(url);
    if (m) {
      const lat = Number(m[1]), lng = Number(m[2]);
      if (Number.isFinite(lat) && Number.isFinite(lng) && rango(lat, lng)) return { lat, lng };
    }
  }
  return null;
}

export interface MapaDeLugar {
  /** El enlace que pegó el cliente (para el botón «Google Maps»). */
  enlace: string;
  /** La dirección del mapa incrustado: siempre una URL de Google que armamos nosotros. */
  incrustado: string;
  /** Para llegar con Waze. */
  waze: string;
}

/**
 * ¿Este lugar lleva mapa? Solo con enlace válido de Google Maps. `null` = mostrar nada más que la dirección.
 */
export function mapaDeLugar(lugar: { detalle: string; mapaUrl?: string | null }): MapaDeLugar | null {
  const enlace = enlaceDeGoogleMaps(lugar.mapaUrl);
  if (!enlace) return null;
  const c = coordenadasDeEnlace(enlace);
  const direccion = lugar.detalle.replace(/\s*\n\s*/g, ", ").trim();
  const consulta = c ? `${c.lat},${c.lng}` : encodeURIComponent(direccion);
  return {
    enlace,
    incrustado: `https://www.google.com/maps?q=${consulta}&output=embed`,
    waze: c ? `https://waze.com/ul?ll=${c.lat},${c.lng}&navigate=yes` : `https://waze.com/ul?q=${encodeURIComponent(direccion)}&navigate=yes`,
  };
}

/** Lo que el formulario le dice al cliente mientras escribe el enlace. */
export function estadoDelEnlaceDeMapa(valor: string): "vacio" | "valido" | "invalido" {
  if (!valor.trim()) return "vacio";
  return enlaceDeGoogleMaps(valor) ? "valido" : "invalido";
}

/**
 * Un enlace de búsqueda de Google Maps para los lugares de EJEMPLO (galería de modelos, muestras del panel):
 * así las demos enseñan cómo luce el mapa. Las invitaciones reales solo llevan el enlace que pega el cliente.
 */
export const buscarEnMaps = (consulta: string): string =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(consulta)}`;
