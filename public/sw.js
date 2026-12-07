/*
 * EL SERVICE WORKER DE LAS APPS DE INVIFTY (agencias y clientes)
 * ===============================================================
 * Hace UNA cosa: si abres la app sin conexión, muestra una pantalla que lo dice en vez del error del
 * navegador. NO guarda páginas, datos, respuestas de la API ni nada con sesión: lo que ves siempre sale
 * del servidor, así que nunca queda una copia de tu lista de invitados ni de tus cuentas en el teléfono.
 */
const VERSION = "invifty-sin-conexion-v1";
const PAGINA = "/sin-conexion.html";

self.addEventListener("install", (evento) => {
  evento.waitUntil(caches.open(VERSION).then((c) => c.add(PAGINA)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches.keys().then((claves) => Promise.all(claves.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (evento) => {
  const peticion = evento.request;
  // Solo las navegaciones (abrir una pantalla). Todo lo demás pasa directo, sin tocar.
  if (peticion.mode !== "navigate") return;
  evento.respondWith(fetch(peticion).catch(() => caches.match(PAGINA).then((r) => r || Response.error())));
});
