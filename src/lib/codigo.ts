import type { FotoInvitacion } from "./tipos";
import { htmlSinMedios } from "./codigo-medios";

/**
 * INVITACIONES CON CÓDIGO PROPIO
 * ===============================
 * Permite publicar en el sistema una invitación hecha fuera de él —por
 * ejemplo con IA— y administrarla como cualquier otra: su dirección, su
 * vista previa al compartir, su contador de visitas y su vencimiento.
 *
 * SEGURIDAD — por qué va en un iframe aislado
 * --------------------------------------------
 * Este HTML lo escribe una herramienta externa y puede traer JavaScript.
 * Servido tal cual en nuestro dominio compartiría origen con /panel, así
 * que un script podría leer la sesión del equipo.
 *
 * Por eso se sirve dentro de un iframe con `sandbox` SIN `allow-same-origin`
 * (ver ATRIBUTOS_SANDBOX): el navegador le asigna un origen opaco, y desde
 * ahí no puede tocar cookies, ni almacenamiento, ni la página que lo
 * contiene. Puede pintar y animar lo que quiera, y nada más.
 *
 * De ahí que NO se filtre ni se limpie el HTML: el aislamiento es la
 * frontera de seguridad, y limpiarlo solo rompería código legítimo.
 */

/** Valor de `plantilla` que marca una invitación de código propio. */
export const PLANTILLA_CODIGO = "codigo";

export function esInvitacionDeCodigo(plantilla?: string | null): boolean {
  return plantilla === PLANTILLA_CODIGO;
}

/**
 * Tope del código pegado, en bytes. Existe por dos razones que no se
 * arreglan con configuración: el cuerpo de una función de Vercel admite
 * 4,5 MB, y un HTML más pesado que esto tarda en bajar al celular del
 * invitado justo cuando abre la invitación. next.config.ts deja 4 MB de
 * margen para el resto del JSON que viaja con él.
 */
export const LIMITE_CODIGO_BYTES = 3 * 1024 * 1024;

/** Peso real en bytes (UTF-8): un «é» pesa dos, y es lo que viaja. */
export function pesoCodigo(html: string): number {
  return new TextEncoder().encode(html).length;
}

/** «1,4 MB» / «820 KB», para los mensajes. */
export function pesoLegible(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * Mensaje de rechazo por tamaño, o null si cabe.
 *
 * `contandoMedios`:
 *  - false (el editor, al pegar y al guardar): las imágenes y videos
 *    embebidos NO cuentan, porque el guardado los saca a parte antes de
 *    enviar nada (lib/codigo-medios.ts). Lo que pesa es el HTML que queda.
 *  - true (el servidor): se mide lo que de verdad llegó. Si trae archivos
 *    sin sacar, el cliente que lo mandó no hizo su trabajo.
 */
export function errorDePesoCodigo(
  html: string,
  { contandoMedios = false }: { contandoMedios?: boolean } = {}
): string | null {
  const peso = pesoCodigo(contandoMedios ? html : htmlSinMedios(html));
  if (peso <= LIMITE_CODIGO_BYTES) return null;
  return (
    `El código pesa ${pesoLegible(peso)} sin contar imágenes ni videos, y el máximo es ` +
    `${pesoLegible(LIMITE_CODIGO_BYTES)}. Las imágenes, videos, música y tipografías pegados ` +
    "como base64 se alojan aparte solos al guardar; lo que pesa aquí es otra cosa " +
    "(SVG, CSS o JavaScript enormes, o datos en otro formato)."
  );
}

/**
 * Permisos del iframe. Falta `allow-same-origin` a propósito: es lo que
 * mantiene el código en un origen opaco, sin acceso a la sesión del panel.
 * Los demás permisos son para que la invitación se comporte con
 * naturalidad: animaciones, enlaces que abren, formularios propios.
 */
export const ATRIBUTOS_SANDBOX =
  "allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms allow-modals";

/* ============================================================
   MARCADORES
   ============================================================ */

/**
 * Marcadores que el equipo puede dejar en el HTML para que el sistema
 * ponga los datos reales del pedido. Sin esto habría que pegar a mano las
 * direcciones de las fotos, que además caducan.
 */
export const MARCADORES_DISPONIBLES = [
  { marcador: "{{PORTADA}}", descripcion: "Dirección de la foto de portada" },
  { marcador: "{{FOTO_1}}", descripcion: "Primera foto (FOTO_2, FOTO_3… para el resto)" },
  { marcador: "{{TITULO}}", descripcion: "Título de la invitación" },
  { marcador: "{{FECHA}}", descripcion: "Fecha del evento, en palabras" },
];

/**
 * Sustituye los marcadores por los datos reales.
 *
 * Un marcador que no tenga valor —una foto que no existe— se reemplaza por
 * cadena vacía en vez de quedarse escrito: es preferible una imagen que no
 * carga a que el invitado lea "{{FOTO_7}}" en su invitación.
 */
export function aplicarMarcadores(
  html: string,
  datos: {
    fotos: FotoInvitacion[];
    titulo?: string;
    fecha?: string;
    /** Archivos sacados del HTML al guardar: id → dirección firmada (codigo-medios.ts). */
    archivos?: Record<string, string>;
  }
): string {
  const { fotos, titulo = "", fecha = "", archivos = {} } = datos;

  return html.replace(/\{\{\s*([A-Z][A-Z0-9_]*)\s*\}\}/g, (_todo, nombre: string) => {
    const medio = /^MEDIO_([0-9A-F]{16})$/.exec(nombre);
    // Un archivo que ya no está en el almacenamiento queda vacío, como una
    // foto que no existe: mejor un hueco que «{{MEDIO_…}}» a la vista.
    if (medio) return archivos[medio[1]] ?? "";

    if (nombre === "TITULO") return titulo;
    if (nombre === "FECHA") return fecha;
    if (nombre === "PORTADA") return fotos[0]?.url ?? "";

    const foto = /^FOTO_(\d+)$/.exec(nombre);
    if (foto) return fotos[Number(foto[1]) - 1]?.url ?? "";

    // Un marcador desconocido se deja tal cual: probablemente sea parte
    // del propio diseño (una plantilla de texto, por ejemplo).
    return _todo;
  });
}

/* ============================================================
   PUENTE DE CONFIRMACIONES
   ============================================================ */

/** Nombre del canal de mensajes. Cualquier otro mensaje se ignora. */
export const CANAL = "invifty";

/**
 * Guion que se inyecta en el código pegado para que sus confirmaciones
 * lleguen al sistema.
 *
 * Hace falta porque el iframe va aislado: desde un origen opaco no se
 * puede llamar a nuestra API ni leer cookies. Lo único que sí puede es
 * mandarle un mensaje a la página que lo contiene, y que sea ella quien
 * guarde. El puente esconde ese ir y venir.
 *
 * Dos formas de usarlo, según lo que sepa quien escribe el HTML:
 *
 *  1. Un formulario normal marcado con `data-invifty-rsvp`, cuyos campos
 *     se llamen nombre / asiste / cantidad / nota. Cero JavaScript.
 *  2. `invifty.confirmar({...})`, que devuelve una promesa, para flujos
 *     propios.
 */
const PUENTE = `
<script>
(function () {
  var pendientes = {}, n = 0;

  window.invifty = {
    confirmar: function (datos) {
      return new Promise(function (resolver) {
        var id = "m" + (++n);
        pendientes[id] = resolver;
        parent.postMessage({ canal: "${CANAL}", accion: "rsvp", id: id, datos: datos }, "*");
      });
    }
  };

  window.addEventListener("message", function (e) {
    var m = e.data;
    if (!m || m.canal !== "${CANAL}" || m.accion !== "rsvp:respuesta") return;
    var resolver = pendientes[m.id];
    if (resolver) { delete pendientes[m.id]; resolver(m.resultado); }
  });

  // Cableado automático de <form data-invifty-rsvp>
  document.addEventListener("submit", function (e) {
    var f = e.target;
    if (!f || !f.matches || !f.matches("[data-invifty-rsvp]")) return;
    e.preventDefault();

    var d = new FormData(f);
    f.setAttribute("data-invifty-estado", "enviando");

    window.invifty.confirmar({
      nombre: d.get("nombre"),
      asiste: d.get("asiste") !== "no",
      cantidad: Number(d.get("cantidad") || 1),
      nota: d.get("nota") || ""
    }).then(function (res) {
      f.setAttribute("data-invifty-estado", res && res.ok ? "ok" : "error");
      var aviso = f.querySelector("[data-invifty-mensaje]");
      if (aviso) {
        aviso.textContent = res && res.ok
          ? "¡Gracias por confirmar!"
          : (res && res.error) || "No se pudo guardar tu confirmación.";
      }
    });
  });
})();
</script>`;

/**
 * Añade el puente al final del código pegado. Si el HTML tiene </body> se
 * pone justo antes, para que el guion corra con el documento ya montado.
 */
export function inyectarPuente(html: string): string {
  if (!html.trim()) return html;
  const cierre = /<\/body\s*>/i;
  return cierre.test(html) ? html.replace(cierre, `${PUENTE}\n</body>`) : html + PUENTE;
}

/* ============================================================
   MÚSICA DE UNA INVITACIÓN DE CÓDIGO PROPIO
   ============================================================ */

/**
 * ¿El HTML ya trae su propia música? Los diseños que la llevan la cargan con
 * `__xvMusica("…")` (ver lib/fotos-codigo.ts), que es lo que se cambia desde el
 * panel. Si ya la trae, NO se añade un segundo reproductor encima.
 */
export function tieneMusicaPropia(html: string): boolean {
  return /__xvMusica\(/.test(html);
}

/**
 * Un botón flotante de música para un HTML que no trae la suya: abajo a la
 * derecha, activa y pausa la canción, y la empieza sola con el primer toque en
 * cualquier parte (el navegador no deja sonar nada sin un gesto de la persona).
 * Va dentro del iframe aislado: solo toca su propio documento.
 */
function botonDeMusica(url: string): string {
  // En un <script> una dirección con «</» cerraría la etiqueta antes de tiempo.
  const direccion = JSON.stringify(url).replace(/</g, "\\u003c");
  return `<script>(function(){
  var URL_MUSICA=${direccion};
  var audio=new Audio(URL_MUSICA);audio.loop=true;audio.preload="none";
  var btn=document.createElement("button");
  btn.type="button";btn.setAttribute("aria-label","Activar o pausar la música");
  btn.style.cssText="position:fixed;right:14px;bottom:14px;z-index:2147483000;width:44px;height:44px;border-radius:50%;border:1px solid rgba(255,255,255,.35);background:rgba(20,20,22,.72);color:#fff;font:20px/1 system-ui,sans-serif;cursor:pointer;backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:0";
  function pintar(){btn.textContent=audio.paused?"\u266A":"\u275A\u275A";btn.style.opacity=audio.paused?".75":"1"}
  function alternar(){if(audio.paused){audio.play().catch(function(){})}else{audio.pause()}}
  audio.addEventListener("play",pintar);audio.addEventListener("pause",pintar);
  btn.addEventListener("click",function(e){e.stopPropagation();alternar()});
  var empezo=false;
  function primerToque(){if(empezo)return;empezo=true;audio.play().catch(function(){})}
  document.addEventListener("pointerdown",function(e){if(e.target!==btn)primerToque()},{once:true});
  pintar();document.body.appendChild(btn);
})();<\/script>`;
}

/**
 * Añade el botón de música a un HTML que NO trae la suya. Solo se llama con una
 * dirección real (http/https): un marcador sin resolver o un valor raro no suena.
 */
export function inyectarMusica(html: string, url: string): string {
  if (!html.trim() || !/^https?:\/\//i.test(url) || tieneMusicaPropia(html)) return html;
  const boton = botonDeMusica(url);
  const cierre = /<\/body\s*>/i;
  return cierre.test(html) ? html.replace(cierre, () => `${boton}\n</body>`) : html + boton;
}

/** Lo que el código pegado manda al confirmar. */
export interface MensajeRsvp {
  canal: typeof CANAL;
  accion: "rsvp";
  id: string;
  datos: { nombre?: unknown; asiste?: unknown; cantidad?: unknown; nota?: unknown };
}

/** Comprueba que un mensaje recibido es una confirmación con la forma esperada. */
export function esMensajeRsvp(dato: unknown): dato is MensajeRsvp {
  if (!dato || typeof dato !== "object") return false;
  const m = dato as Record<string, unknown>;
  return (
    m.canal === CANAL &&
    m.accion === "rsvp" &&
    typeof m.id === "string" &&
    !!m.datos &&
    typeof m.datos === "object"
  );
}

/* ============================================================
   REVISIÓN AL PEGAR EL CÓDIGO
   ============================================================ */

export interface AvisoCodigo {
  tipo: "error" | "aviso";
  texto: string;
}

/**
 * Comprobaciones rápidas sobre el código pegado. No bloquean nada: son
 * avisos para que el equipo detecte antes de publicar los descuidos que
 * de otro modo vería el invitado.
 */
export function revisarCodigo(html: string): AvisoCodigo[] {
  const avisos: AvisoCodigo[] = [];
  const limpio = html.trim();

  if (!limpio) {
    return [{ tipo: "error", texto: "Todavía no has pegado el código de la invitación." }];
  }

  const errorPeso = errorDePesoCodigo(limpio);
  if (errorPeso) avisos.push({ tipo: "error", texto: errorPeso });

  if (!/<[a-z][\s\S]*>/i.test(limpio)) {
    avisos.push({ tipo: "error", texto: "Esto no parece HTML: no se encontró ninguna etiqueta." });
  }

  if (/<script[^>]*\ssrc\s*=\s*["']?http:\/\//i.test(limpio)) {
    avisos.push({
      tipo: "aviso",
      texto: "Hay un script cargado por http:// sin cifrar; muchos navegadores lo bloquearán.",
    });
  }

  if (/\ssrc\s*=\s*["']http:\/\//i.test(limpio)) {
    avisos.push({
      tipo: "aviso",
      texto: "Hay imágenes o recursos por http:// sin cifrar: no se verán en la invitación publicada.",
    });
  }

  if (/\s(href|src)\s*=\s*["']\.{0,2}\//i.test(limpio)) {
    avisos.push({
      tipo: "aviso",
      texto:
        "Hay rutas relativas (empiezan por / o ./). El código se sirve aislado y no puede " +
        "resolverlas: usa direcciones completas o los marcadores de foto.",
    });
  }

  // Una imagen embebida (data:) o ya alojada (MEDIO_) es una decisión de
  // diseño, no un olvido: el aviso es para las que apuntan a otra parte.
  const hayImagenAjena = /<img[^>]*\ssrc\s*=\s*["'](?!data:|\{\{)/i.test(limpio);
  if (!/\{\{\s*(PORTADA|FOTO_\d+|MEDIO_[0-9A-F]{16})\s*\}\}/.test(limpio) && hayImagenAjena) {
    avisos.push({
      tipo: "aviso",
      texto:
        "Hay imágenes pero ningún marcador de foto. Si querías usar las fotos del cliente, " +
        "pon {{PORTADA}} o {{FOTO_1}} en el src.",
    });
  }

  return avisos;
}
