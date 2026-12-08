import type { DatosInvitacion } from "./tipos";
import { TIPOGRAFIAS } from "@/config/diseno";
import { fechaCorta, fechaLarga, fechaSinDiaSemana, hora12 } from "./fechas";
import { idsDeMedios } from "./codigo-medios";
import { seccionPorId, type SeccionId } from "./secciones";
import {
  decodificarEntidades, escaparAtributo, escaparTexto, tokenizar, esVacia, type Token,
} from "./html-tokens";

/**
 * PLANTILLAS EDITABLES A PARTIR DE UN HTML
 * =========================================
 * Una invitación de código propio es un HTML cerrado: para cambiarle un
 * color o un nombre había que abrir el código. Aquí se convierte en una
 * PLANTILLA: se detecta lo que se puede personalizar y se deja un marcador
 * en su sitio; lo detectado se edita con un formulario, sin tocar código.
 *
 *   <h1>Camila &amp; Lucas</h1>  →  <h1>{{T_1}}</h1>      + campo T_1
 *   color:#d4af37                →  color:{{C_2}}          + campo C_2
 *   <img src="https://…/a.jpg">  →  <img src="{{I_1}}">    + campo I_1
 *
 * Qué se detecta (v1):
 *   colores · textos · imágenes · enlaces · tipografías · secciones
 *
 * El diseño NO se reescribe: el HTML original se conserva byte a byte salvo
 * los valores sustituidos. Y el resultado es reversible: aplicar los valores
 * por defecto devuelve una página equivalente a la original.
 *
 * Los marcadores se parecen a los de siempre ({{FOTO_1}}, {{MEDIO_…}}) y
 * conviven con ellos: primero se resuelven los campos y después las fotos.
 *
 * Todo esto es puro (sin red, sin DOM): corre igual en el editor, en el
 * servidor y en las pruebas.
 */

/* ============================================================
   TIPOS
   ============================================================ */

export type TipoCampo = "color" | "texto" | "imagen" | "enlace" | "fuente" | "seccion";

export interface Campo {
  /** "C_1", "T_12"… Es también el nombre del marcador: {{C_1}}. */
  id: string;
  tipo: TipoCampo;
  etiqueta: string;
  /** Para agrupar en el formulario ("Colores", "Sección: Cuándo y dónde"…). */
  grupo: string;
  /** El valor que tenía el diseño original. */
  defecto: string;
  /** Texto atado a un dato del pedido (ver VINCULOS): se actualiza solo. */
  vinculo?: string;
  /** Cuántas veces aparece en el diseño (colores, imágenes, enlaces). */
  usos?: number;
  /**
   * Solo en las secciones: la sección del PLAN a la que corresponde (ver
   * lib/secciones.ts). Si el pedido no la tiene —ni por plan ni por cortesía—
   * esta parte del diseño se oculta sola. Sin valor, siempre se ve.
   */
  seccion?: SeccionId;
}

export interface PlantillaHtml {
  campos: Campo[];
  /** Solo lo que se cambió: lo que falte vale el `defecto` del campo. */
  valores: Record<string, string>;
}

export interface ResultadoAnalisis {
  /** El HTML con los marcadores puestos. */
  html: string;
  campos: Campo[];
  /** Conteo por tipo, y si se dejó algo sin convertir por exceso. */
  resumen: Record<TipoCampo, number> & { recortado: boolean };
}

/* ============================================================
   DATOS DEL PEDIDO A LOS QUE SE PUEDE ATAR UN TEXTO
   ============================================================ */

export const VINCULOS: {
  id: string;
  etiqueta: string;
  leer: (d: DatosInvitacion) => string;
}[] = [
  { id: "titulo", etiqueta: "Título (nombres)", leer: (d) => d.titulo ?? "" },
  { id: "subtitulo", etiqueta: "Subtítulo", leer: (d) => d.subtitulo ?? "" },
  { id: "frase", etiqueta: "Frase de portada", leer: (d) => d.frase ?? "" },
  { id: "monograma", etiqueta: "Monograma", leer: (d) => d.monograma ?? "" },
  { id: "fecha", etiqueta: "Fecha completa", leer: (d) => (d.fechaEvento ? fechaLarga(d.fechaEvento) : "") },
  { id: "fecha_sin_dia", etiqueta: "Fecha sin día de la semana", leer: (d) => (d.fechaEvento ? fechaSinDiaSemana(d.fechaEvento) : "") },
  { id: "fecha_dia", etiqueta: "Día (número)", leer: (d) => (d.fechaEvento ? fechaCorta(d.fechaEvento).dia : "") },
  { id: "fecha_mes", etiqueta: "Mes", leer: (d) => (d.fechaEvento ? fechaCorta(d.fechaEvento).mes : "") },
  { id: "fecha_anio", etiqueta: "Año", leer: (d) => (d.fechaEvento ? fechaCorta(d.fechaEvento).anio : "") },
  { id: "fecha_dia_semana", etiqueta: "Día de la semana", leer: (d) => (d.fechaEvento ? fechaCorta(d.fechaEvento).diaSemana : "") },
  { id: "hora", etiqueta: "Hora", leer: (d) => (d.horaEvento ? hora12(d.horaEvento) : "") },
  { id: "lugar1_nombre", etiqueta: "Lugar 1: nombre", leer: (d) => d.lugares?.[0]?.nombre ?? "" },
  { id: "lugar1_detalle", etiqueta: "Lugar 1: dirección", leer: (d) => d.lugares?.[0]?.detalle ?? "" },
  { id: "lugar2_nombre", etiqueta: "Lugar 2: nombre", leer: (d) => d.lugares?.[1]?.nombre ?? "" },
  { id: "lugar2_detalle", etiqueta: "Lugar 2: dirección", leer: (d) => d.lugares?.[1]?.detalle ?? "" },
  { id: "dresscode", etiqueta: "Código de vestimenta", leer: (d) => d.dressCode ?? "" },
  { id: "hashtag", etiqueta: "Hashtag", leer: (d) => d.hashtag ?? "" },
  { id: "mensajeFinal", etiqueta: "Mensaje final", leer: (d) => d.mensajeFinal ?? "" },
  { id: "historia", etiqueta: "Historia", leer: (d) => d.historia ?? "" },
];

function normalizar(texto: string): string {
  return texto.replace(/\s+/g, " ").trim().toLowerCase();
}

/* ============================================================
   COLORES
   ============================================================ */

interface ColorLeido {
  /** "#rrggbb", en minúsculas. */
  hex: string;
  alfa: number;
}

const aHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");

function hslARgb(h: number, s: number, l: number): [number, number, number] {
  const hh = ((h % 360) + 360) % 360 / 360;
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const canal = (t: number) => {
    const x = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  return [canal(hh + 1 / 3) * 255, canal(hh) * 255, canal(hh - 1 / 3) * 255];
}

/** Interpreta #hex, rgb()/rgba() y hsl()/hsla(). Null si no es un color literal. */
export function leerColor(texto: string): ColorLeido | null {
  const t = texto.trim();

  const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(t);
  if (hex) {
    let h = hex[1].toLowerCase();
    if (h.length <= 4) h = [...h].map((c) => c + c).join("");
    const alfa = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
    return { hex: `#${h.slice(0, 6)}`, alfa };
  }

  const funcion = /^(rgba?|hsla?)\(([^()]*)\)$/i.exec(t);
  if (!funcion) return null;
  const partes = funcion[2].split(/[\s,/]+/).filter(Boolean);
  if (partes.length < 3 || partes.length > 4) return null;

  const numero = (p: string, escalaPorcentaje: number): number | null => {
    const porcentaje = p.endsWith("%");
    const v = Number(porcentaje ? p.slice(0, -1) : p.replace(/(deg|turn|rad)$/i, ""));
    if (!Number.isFinite(v)) return null;
    return porcentaje ? (v / 100) * escalaPorcentaje : v;
  };

  const alfaTexto = partes[3];
  let alfa = 1;
  if (alfaTexto !== undefined) {
    const a = numero(alfaTexto, 1);
    if (a === null) return null;
    alfa = Math.max(0, Math.min(1, a));
  }

  if (funcion[1].toLowerCase().startsWith("rgb")) {
    const r = numero(partes[0], 255);
    const g = numero(partes[1], 255);
    const b = numero(partes[2], 255);
    if (r === null || g === null || b === null) return null;
    return { hex: `#${aHex(r)}${aHex(g)}${aHex(b)}`, alfa };
  }

  const h = numero(partes[0], 360);
  const s = numero(partes[1], 1);
  const l = numero(partes[2], 1);
  if (h === null || s === null || l === null) return null;
  const [r, g, b] = hslARgb(h, s > 1 ? s / 100 : s, l > 1 ? l / 100 : l);
  return { hex: `#${aHex(r)}${aHex(g)}${aHex(b)}`, alfa };
}

function colorACss(hex: string, alfaPct: number | null): string {
  if (alfaPct === null) return hex;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alfaPct / 100})`;
}

/* ============================================================
   CSS: LO QUE SE ENCUENTRA DENTRO DE UN <style> O DE style="…"
   ============================================================ */

interface OcurrenciaColor { ini: number; fin: number; hex: string; alfa: number; rol: string }
interface OcurrenciaFuente { ini: number; fin: number; nombre: string }
interface OcurrenciaValor { ini: number; fin: number; valor: string; contexto: string }

interface HallazgosCss {
  colores: OcurrenciaColor[];
  fuentes: OcurrenciaFuente[];
  imagenes: OcurrenciaValor[];
}

const GENERICAS = new Set([
  "serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui", "ui-serif",
  "ui-sans-serif", "ui-monospace", "ui-rounded", "inherit", "initial", "unset", "revert",
]);

const REGEX_COLOR = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})(?![0-9a-z_-])|(?:rgba?|hsla?)\([^()]*\)/gi;
const REGEX_URL_CSS = /url\(\s*(["']?)(\{\{[A-Z][A-Z0-9_]*\}\}|https?:\/\/[^)"'\s]+)\1\s*\)/gi;
const REGEX_ARCHIVO_DE_TIPOGRAFIA = /\.(woff2?|ttf|otf|eot)(\?|#|$)|fonts\.(googleapis|gstatic)\.com/i;

/** Mismo largo, sin llaves: así un {{marcador}} no corta las declaraciones. */
function sinMarcadores(css: string): string {
  return css.replace(/\{\{[^}]*\}\}/g, (m) => "_".repeat(m.length));
}

function rolDeColor(propiedad: string): string {
  const p = propiedad.toLowerCase();
  if (p.startsWith("--")) return `variable ${p}`;
  if (p.startsWith("background") || p === "bgcolor") return "fondo";
  if (p === "color" || p.endsWith("text-fill-color") || p === "caret-color") return "texto";
  if (p.startsWith("border") || p.startsWith("outline") || p.includes("rule")) return "borde";
  if (p.includes("shadow")) return "sombra";
  if (p === "fill" || p === "stroke" || p.endsWith("-color")) return "dibujo";
  return "otro";
}

function escanearCss(css: string, base: number): HallazgosCss {
  const hallazgos: HallazgosCss = { colores: [], fuentes: [], imagenes: [] };
  // Un @font-face DEFINE una tipografía: renombrarla la dejaría sin cargar.
  const mascara = sinMarcadores(css).replace(/@font-face\s*\{[^}]*\}/gi, (m) => " ".repeat(m.length));

  // Imágenes: url(...) con dirección completa o marcador.
  for (const m of css.matchAll(REGEX_URL_CSS)) {
    const valor = m[2];
    if (REGEX_ARCHIVO_DE_TIPOGRAFIA.test(valor) || MARCADOR_DE_CAMPO.test(valor)) continue;
    const ini = (m.index ?? 0) + m[0].indexOf(valor, 4);
    hallazgos.imagenes.push({ ini: base + ini, fin: base + ini + valor.length, valor, contexto: "fondo CSS" });
  }

  // Colores y tipografías: dentro de declaraciones «propiedad: valor».
  const declaracion = /([a-zA-Z-]+)\s*:\s*([^;{}]*)/g;
  for (const d of mascara.matchAll(declaracion)) {
    const propiedad = d[1];
    const valor = d[2];
    const fin = (d.index ?? 0) + d[0].length;

    // «a:hover{» o «(min-width:600px){»: lo que sigue a «{» es un selector.
    const siguiente = mascara[fin];
    if (siguiente === "{") continue;

    const inicioValor = (d.index ?? 0) + d[0].length - valor.length;

    // Tipografía
    if (propiedad.toLowerCase() === "font-family") {
      const f = /^(\s*)(?:'([^']+)'|"([^"]+)"|([^,;'"!]+?))\s*(?=,|!|$)/.exec(valor);
      if (f) {
        const nombre = (f[2] ?? f[3] ?? f[4] ?? "").trim();
        const largo = f[0].length - f[1].length;
        // Sin letras = un {{marcador}} enmascarado: ya es un campo.
        if (nombre && /[A-Za-z]/.test(nombre) && !GENERICAS.has(nombre.toLowerCase()) && !/[(&{}]/.test(nombre)) {
          const ini = base + inicioValor + f[1].length;
          hallazgos.fuentes.push({ ini, fin: ini + largo, nombre });
        }
      }
      continue;
    }

    // Colores (fuera de url(...))
    const sinUrl = valor.replace(/url\([^)]*\)/gi, (u) => " ".repeat(u.length));
    for (const c of sinUrl.matchAll(REGEX_COLOR)) {
      const leido = leerColor(c[0]);
      if (!leido) continue;
      const ini = base + inicioValor + (c.index ?? 0);
      hallazgos.colores.push({
        ini, fin: ini + c[0].length, hex: leido.hex, alfa: leido.alfa, rol: rolDeColor(propiedad),
      });
    }
  }

  return hallazgos;
}

/* ============================================================
   TIPOGRAFÍAS DISPONIBLES
   ============================================================ */

/** Las que el sistema ya sabe cargar de Google Fonts (las de sus parejas tipográficas). */
export const FUENTES_DISPONIBLES: { nombre: string; familia: string }[] = (() => {
  const vistas = new Map<string, string>();
  for (const t of Object.values(TIPOGRAFIAS)) {
    for (const familia of t.familias) {
      const nombre = familia.split(":")[0].replace(/\+/g, " ");
      if (!vistas.has(nombre)) vistas.set(nombre, familia);
    }
  }
  return [...vistas.entries()]
    .map(([nombre, familia]) => ({ nombre, familia }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre));
})();

/* ============================================================
   ESTRUCTURA: QUÉ HAY ABIERTO EN CADA TOKEN
   ============================================================ */

interface InfoToken {
  ancestros: string[];
  /** Índice del contenedor de primer nivel (sección, cabecera o pie), o -1. */
  contenedor: number;
}

interface Contenedor {
  etiqueta: string;
  /** Texto del primer encabezado que contiene. */
  encabezado?: string;
}

const CONTENEDORES = new Set(["section", "header", "footer"]);

function recorrer(tokens: Token[]): { info: InfoToken[]; contenedores: Contenedor[]; inicios: number[] } {
  const pila: string[] = [];
  const info: InfoToken[] = [];
  const contenedores: Contenedor[] = [];
  /** Índice del token que abrió cada contenedor (para insertar el marcador de sección). */
  const inicios: number[] = [];
  let actual = -1;
  let largoAlAbrir = 0;

  tokens.forEach((t, i) => {
    if (t.tipo === "cierra") {
      const pos = pila.lastIndexOf(t.nombre);
      if (pos !== -1) pila.length = pos;
      if (actual !== -1 && pila.length < largoAlAbrir) actual = -1;
      info.push({ ancestros: pila.slice(), contenedor: actual });
      return;
    }

    if (t.tipo === "abre" && actual === -1 && CONTENEDORES.has(t.nombre) && !t.autocierra) {
      const etiqueta =
        t.atributos.find((a) => a.nombre === "aria-label")?.valor ||
        t.atributos.find((a) => a.nombre === "id")?.valor ||
        "";
      contenedores.push({ etiqueta });
      inicios.push(i);
      actual = contenedores.length - 1;
      largoAlAbrir = pila.length + 1;
    }

    info.push({ ancestros: pila.slice(), contenedor: actual });

    if (t.tipo === "abre" && !t.autocierra && !esVacia(t.nombre)) pila.push(t.nombre);

    // El primer encabezado de un contenedor lo nombra.
    if (t.tipo === "texto" && actual !== -1 && !contenedores[actual].encabezado) {
      const enEncabezado = info[i].ancestros.some((a) => /^h[1-6]$/.test(a));
      const limpio = t.texto.replace(/\s+/g, " ").trim();
      if (enEncabezado && limpio && !limpio.includes("{{")) {
        contenedores[actual].encabezado = decodificarEntidades(limpio) ?? limpio;
      }
    }
  });

  return { info, contenedores, inicios };
}

function nombreDeContenedor(c: Contenedor | undefined, indice: number): string {
  if (!c) return "General";
  const nombre = c.encabezado || c.etiqueta;
  const corto = nombre && nombre.length > 40 ? `${nombre.slice(0, 40)}…` : nombre;
  return corto ? `Sección ${indice + 1}: ${corto}` : `Sección ${indice + 1}`;
}

/* ============================================================
   QUÉ SECCIÓN DEL PLAN ES UNA PARTE DEL DISEÑO
   ============================================================ */

const sinAcentos = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const PISTAS_DE_SECCION: [SeccionId, RegExp][] = [
  ["rsvp", /confirm|rsvp|asistencia|nos acompan/],
  ["cronograma", /programa|itinerario|cronograma|agenda/],
  ["regalos", /regalo|lluvia|sobres|donacion|aportes/],
  ["galeria", /galeri|fotos|momentos|recuerdo/],
  ["padrinos", /padrino|corte de honor|damas|ponentes|agradecimiento/],
  ["historia", /historia|nuestro camino|mensaje|trayectoria/],
  ["notas", /aviso|importante|recomendacion|informacion/],
];

/**
 * La sección del plan que parece ser, mirando el id, el nombre accesible o el
 * título de la parte. Es una SUGERENCIA: el equipo la corrige en el panel.
 * Lo base (lugar, fecha, vestimenta, calendario) no se sugiere: va en todos
 * los planes.
 */
export function sugerirSeccionDelPlan(...pistas: (string | undefined)[]): SeccionId | undefined {
  const texto = sinAcentos(pistas.filter(Boolean).join(" "));
  if (!texto.trim()) return undefined;
  return PISTAS_DE_SECCION.find(([, regex]) => regex.test(texto))?.[0];
}

/** Una sección declarada a mano en el HTML: <section data-seccion="regalos">. */
function seccionDeclarada(valor: string | undefined): SeccionId | undefined {
  const s = valor ? seccionPorId(valor.trim()) : undefined;
  return s && s.control.tipo !== "fija" ? s.id : undefined;
}

/* ============================================================
   ANALIZAR
   ============================================================ */

const LIMITES = { colores: 16, fuentes: 6, imagenes: 40, enlaces: 30, textos: 400 };

const ROTULO_DE_ETIQUETA: Record<string, string> = {
  h1: "Título principal", h2: "Encabezado", h3: "Encabezado",
  h4: "Subencabezado", h5: "Subencabezado", h6: "Subencabezado",
  p: "Párrafo", li: "Elemento de lista", a: "Enlace", button: "Botón",
  label: "Etiqueta", figcaption: "Pie de foto", blockquote: "Cita",
  td: "Celda", th: "Celda", dt: "Término", dd: "Descripción",
  summary: "Resumen", time: "Fecha", address: "Dirección", legend: "Leyenda",
};

const NO_ES_CONTENIDO = new Set(["script", "style", "noscript", "template", "title", "textarea", "pre", "head"]);

/** Los marcadores de ESTE sistema: un HTML ya convertido no se vuelve a convertir. */
const MARCADOR_DE_CAMPO = /^\{\{[CTILFS]_\d+(?:_A\d+)?\}\}$/;

const ESQUEMAS_DE_ENLACE = /^(https?:\/\/|tel:|mailto:)/i;
const ESQUEMAS_DE_IMAGEN = /^(https?:\/\/|\{\{[A-Z][A-Z0-9_]*\}\})/;

interface Reemplazo { ini: number; fin: number; texto: string }

function aplicarReemplazos(html: string, reemplazos: Reemplazo[]): string {
  // Orden de aparición; los que se pisen (no debería pasar) se descartan.
  const ordenados = [...reemplazos].sort((a, b) => a.ini - b.ini || a.fin - b.fin);
  let salida = "";
  let cursor = 0;
  for (const r of ordenados) {
    if (r.ini < cursor) continue;
    salida += html.slice(cursor, r.ini) + r.texto;
    cursor = r.fin;
  }
  return salida + html.slice(cursor);
}

/**
 * Detecta lo personalizable de un HTML y lo sustituye por marcadores.
 *
 * `datos` (opcional): si un texto del diseño coincide exactamente con un
 * dato del pedido (el título, la fecha, el lugar…), el campo queda atado a
 * él y se actualiza solo cuando ese dato cambie.
 */
export function analizar(
  html: string,
  { datos }: { datos?: DatosInvitacion } = {}
): ResultadoAnalisis {
  const tokens = tokenizar(html);
  const { info, contenedores, inicios } = recorrer(tokens);
  let recortado = false;

  const reemplazos: Reemplazo[] = [];
  const colores: OcurrenciaColor[] = [];
  const fuentes: OcurrenciaFuente[] = [];
  const imagenes: OcurrenciaValor[] = [];
  const enlaces: OcurrenciaValor[] = [];

  const sumar = (h: HallazgosCss) => {
    colores.push(...h.colores);
    fuentes.push(...h.fuentes);
    imagenes.push(...h.imagenes);
  };

  /* ---- Pasada 1: lo que vive en CSS y en atributos ---- */
  for (const t of tokens) {
    if (t.tipo === "estilo") {
      sumar(escanearCss(t.texto, t.ini));
      continue;
    }
    if (t.tipo !== "abre") continue;

    for (const a of t.atributos) {
      if (a.nombre === "style" && a.valor) {
        sumar(escanearCss(a.valor, a.ini));
        continue;
      }
      if (["fill", "stroke", "stop-color", "flood-color", "color", "bgcolor"].includes(a.nombre)) {
        const leido = leerColor(a.valor);
        if (leido) {
          colores.push({
            ini: a.ini, fin: a.fin, hex: leido.hex, alfa: leido.alfa,
            rol: a.nombre === "bgcolor" ? "fondo" : a.nombre === "color" ? "texto" : "dibujo",
          });
        }
        continue;
      }
      if (t.nombre === "meta" && a.nombre === "content") {
        const nombreMeta = t.atributos.find((x) => x.nombre === "name")?.valor.toLowerCase();
        const leido = nombreMeta === "theme-color" ? leerColor(a.valor) : null;
        if (leido) colores.push({ ini: a.ini, fin: a.fin, hex: leido.hex, alfa: 1, rol: "fondo" });
        continue;
      }
      const valor = a.valor.trim();
      if (!valor) continue;
      const alt = t.atributos.find((x) => x.nombre === "alt")?.valor.trim();

      if ((t.nombre === "img" && a.nombre === "src") || (t.nombre === "video" && a.nombre === "poster")) {
        if (ESQUEMAS_DE_IMAGEN.test(valor) && !MARCADOR_DE_CAMPO.test(valor)) {
          imagenes.push({ ini: a.ini, fin: a.fin, valor, contexto: alt || (t.nombre === "video" ? "portada de video" : "imagen") });
        }
      } else if (t.nombre === "a" && a.nombre === "href") {
        if (ESQUEMAS_DE_ENLACE.test(valor) && !REGEX_ARCHIVO_DE_TIPOGRAFIA.test(valor)) {
          enlaces.push({ ini: a.ini, fin: a.fin, valor, contexto: "" });
        }
      }
    }
  }

  /* ---- Colores ---- */
  type GrupoColor = { hex: string; usos: number; roles: Map<string, number>; ocurrencias: OcurrenciaColor[] };
  const gruposColor = new Map<string, GrupoColor>();
  for (const c of colores) {
    const g: GrupoColor = gruposColor.get(c.hex) ?? { hex: c.hex, usos: 0, roles: new Map<string, number>(), ocurrencias: [] };
    g.usos++;
    g.roles.set(c.rol, (g.roles.get(c.rol) ?? 0) + 1);
    g.ocurrencias.push(c);
    gruposColor.set(c.hex, g);
  }

  const PRIORIDAD_ROL = ["fondo", "texto", "borde", "dibujo", "sombra", "otro"];
  const rolPrincipal = (g: GrupoColor) =>
    [...g.roles.entries()].sort(
      (a, b) =>
        b[1] - a[1] ||
        (PRIORIDAD_ROL.indexOf(a[0]) === -1 ? 0 : PRIORIDAD_ROL.indexOf(a[0])) -
          (PRIORIDAD_ROL.indexOf(b[0]) === -1 ? 0 : PRIORIDAD_ROL.indexOf(b[0]))
    )[0][0];

  const ordenColores = [...gruposColor.values()].sort((a, b) => {
    const pa = PRIORIDAD_ROL.indexOf(rolPrincipal(a));
    const pb = PRIORIDAD_ROL.indexOf(rolPrincipal(b));
    return (pa === -1 ? 99 : pa) - (pb === -1 ? 99 : pb) || b.usos - a.usos;
  });
  if (ordenColores.length > LIMITES.colores) recortado = true;

  const campos: Campo[] = [];
  const conteoEtiqueta = new Map<string, number>();
  const etiquetaUnica = (base: string) => {
    const n = (conteoEtiqueta.get(base) ?? 0) + 1;
    conteoEtiqueta.set(base, n);
    return n === 1 ? base : `${base} ${n}`;
  };

  ordenColores.slice(0, LIMITES.colores).forEach((g, i) => {
    const id = `C_${i + 1}`;
    const rol = rolPrincipal(g);
    const base = rol === "fondo" ? "Fondo"
      : rol === "texto" ? "Texto"
      : rol === "borde" ? "Borde"
      : rol === "dibujo" ? "Dibujo"
      : rol === "sombra" ? "Sombra"
      : rol.startsWith("variable ") ? `Color ${rol.slice(9)}`
      : "Color";
    campos.push({ id, tipo: "color", etiqueta: etiquetaUnica(base), grupo: "Colores", defecto: g.hex, usos: g.usos });
    for (const o of g.ocurrencias) {
      const pct = o.alfa >= 0.995 ? null : Math.round(o.alfa * 100);
      reemplazos.push({ ini: o.ini, fin: o.fin, texto: pct === null ? `{{${id}}}` : `{{${id}_A${pct}}}` });
    }
  });

  /* ---- Tipografías ---- */
  const gruposFuente = new Map<string, OcurrenciaFuente[]>();
  for (const f of fuentes) gruposFuente.set(f.nombre, [...(gruposFuente.get(f.nombre) ?? []), f]);
  if (gruposFuente.size > LIMITES.fuentes) recortado = true;
  [...gruposFuente.entries()]
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, LIMITES.fuentes)
    .forEach(([nombre, ocurrencias], i) => {
      const id = `F_${i + 1}`;
      campos.push({ id, tipo: "fuente", etiqueta: `Tipografía ${i + 1}`, grupo: "Tipografías", defecto: nombre, usos: ocurrencias.length });
      for (const o of ocurrencias) reemplazos.push({ ini: o.ini, fin: o.fin, texto: `{{${id}}}` });
    });

  /* ---- Imágenes ---- */
  const gruposImagen = new Map<string, OcurrenciaValor[]>();
  for (const im of imagenes) gruposImagen.set(im.valor, [...(gruposImagen.get(im.valor) ?? []), im]);
  if (gruposImagen.size > LIMITES.imagenes) recortado = true;
  [...gruposImagen.entries()].slice(0, LIMITES.imagenes).forEach(([valor, ocurrencias], i) => {
    const id = `I_${i + 1}`;
    const contexto = ocurrencias.find((o) => o.contexto && o.contexto !== "imagen")?.contexto ?? "";
    campos.push({
      id, tipo: "imagen",
      etiqueta: contexto ? `Imagen ${i + 1}: ${contexto.slice(0, 40)}` : `Imagen ${i + 1}`,
      grupo: "Imágenes", defecto: valor, usos: ocurrencias.length,
    });
    for (const o of ocurrencias) reemplazos.push({ ini: o.ini, fin: o.fin, texto: `{{${id}}}` });
  });

  /* ---- Enlaces ---- */
  // El texto del enlace sirve de nombre: «Cómo llegar», «Confirmar por WhatsApp».
  const textoDeEnlace = new Map<number, string>();
  tokens.forEach((t, i) => {
    if (t.tipo !== "abre" || t.nombre !== "a") return;
    const siguiente = tokens[i + 1];
    if (siguiente?.tipo === "texto") {
      const limpio = siguiente.texto.replace(/\s+/g, " ").trim();
      if (limpio && !limpio.includes("{{")) textoDeEnlace.set(t.ini, decodificarEntidades(limpio) ?? limpio);
    }
  });
  const gruposEnlace = new Map<string, OcurrenciaValor[]>();
  for (const e of enlaces) gruposEnlace.set(e.valor, [...(gruposEnlace.get(e.valor) ?? []), e]);
  if (gruposEnlace.size > LIMITES.enlaces) recortado = true;
  [...gruposEnlace.entries()].slice(0, LIMITES.enlaces).forEach(([valor, ocurrencias], i) => {
    const id = `L_${i + 1}`;
    const tokenA = tokens.find((t) => t.tipo === "abre" && t.atributos.some((a) => a.ini === ocurrencias[0].ini));
    const nombre = tokenA ? textoDeEnlace.get(tokenA.ini) : undefined;
    campos.push({
      id, tipo: "enlace",
      etiqueta: nombre ? `Enlace: ${nombre.slice(0, 40)}` : `Enlace ${i + 1}`,
      grupo: "Enlaces", defecto: valor, usos: ocurrencias.length,
    });
    for (const o of ocurrencias) reemplazos.push({ ini: o.ini, fin: o.fin, texto: `{{${id}}}` });
  });

  /* ---- Secciones (mostrar u ocultar, y ligar al plan) ---- */
  // Una parte del diseño es una sección si es un <section> de primer nivel o si
  // el HTML la declara con data-seccion. A cada una se le sugiere la sección
  // del plan que parece ser; así un plan que no la incluye la oculta solo.
  interface CandidataSeccion { ini: number; etiqueta: string; seccion?: SeccionId }
  const candidatas: CandidataSeccion[] = [];

  tokens.forEach((t, i) => {
    if (t.tipo !== "abre" || t.autocierra) return;
    const declarada = seccionDeclarada(t.atributos.find((a) => a.nombre === "data-seccion")?.valor);
    const esDePrimerNivel = t.nombre === "section" && inicios.includes(i);
    if (!declarada && !esDePrimerNivel) return;

    const contenedor = esDePrimerNivel ? contenedores[info[i].contenedor] : undefined;
    const seccion = declarada ?? sugerirSeccionDelPlan(
      contenedor?.etiqueta, contenedor?.encabezado, t.atributos.find((a) => a.nombre === "id")?.valor
    );
    const nombreBase = declarada ? seccionPorId(declarada)?.nombre : undefined;
    candidatas.push({
      ini: t.finNombre,
      etiqueta:
        nombreBase ??
        (nombreDeContenedor(contenedor, info[i].contenedor).replace(/^Sección \d+:?\s?/, "") || `Sección ${candidatas.length + 1}`),
      seccion,
    });
  });

  // Con una sola parte y sin ligar al plan no hay nada que ocultar.
  if (candidatas.length >= 2 || candidatas.some((c) => c.seccion)) {
    candidatas.forEach((c, n) => {
      const id = `S_${n + 1}`;
      campos.push({
        id, tipo: "seccion", etiqueta: c.etiqueta, grupo: "Secciones", defecto: "1",
        ...(c.seccion ? { seccion: c.seccion } : {}),
      });
      reemplazos.push({ ini: c.ini, fin: c.ini, texto: `{{${id}}}` });
    });
  }

  /* ---- Textos ---- */
  const valoresDeVinculo = new Map<string, string>();
  if (datos) {
    for (const v of VINCULOS) {
      const valor = v.leer(datos);
      if (valor && !valoresDeVinculo.has(normalizar(valor))) valoresDeVinculo.set(normalizar(valor), v.id);
    }
  }

  let nTextos = 0;
  tokens.forEach((t, i) => {
    if (t.tipo !== "texto") return;
    if (info[i].ancestros.some((a) => NO_ES_CONTENIDO.has(a))) return;
    if (t.texto.includes("{{")) return;

    const nucleo = t.texto.trim();
    if (!nucleo) return;
    const decodificado = decodificarEntidades(nucleo);
    if (decodificado === null) return; // entidad desconocida: se deja tal cual
    // «&nbsp;» o «&mdash;» solos no son un texto: se miran ya decodificados.
    if (!/[\p{L}\p{N}]/u.test(decodificado)) return;

    if (nTextos >= LIMITES.textos) {
      recortado = true;
      return;
    }
    nTextos++;

    const inicio = t.ini + (t.texto.length - t.texto.trimStart().length);
    const valor = decodificado.replace(/\s+/g, " ");
    const id = `T_${nTextos}`;
    const rotulo =
      [...info[i].ancestros].reverse().map((a) => ROTULO_DE_ETIQUETA[a]).find(Boolean) ?? "Texto";
    const c = info[i].contenedor;

    campos.push({
      id, tipo: "texto", etiqueta: rotulo,
      grupo: nombreDeContenedor(contenedores[c], c),
      defecto: valor,
      ...(valoresDeVinculo.has(normalizar(valor)) ? { vinculo: valoresDeVinculo.get(normalizar(valor)) } : {}),
    });
    reemplazos.push({ ini: inicio, fin: inicio + nucleo.length, texto: `{{${id}}}` });
  });

  const resumen = { color: 0, texto: 0, imagen: 0, enlace: 0, fuente: 0, seccion: 0, recortado } as ResultadoAnalisis["resumen"];
  for (const c of campos) resumen[c.tipo]++;

  return { html: aplicarReemplazos(html, reemplazos), campos, resumen };
}

/* ============================================================
   APLICAR LOS VALORES
   ============================================================ */

/** ¿Es una plantilla ya convertida? (tiene marcadores de campo y su definición) */
export function esPlantillaHtml(p: PlantillaHtml | undefined | null): p is PlantillaHtml {
  return !!p && Array.isArray(p.campos) && p.campos.length > 0;
}

/**
 * Cuántos campos de la plantilla tienen su marcador dentro del código. Si el código se volvió a pegar
 * encima de una plantilla ya convertida, los marcadores desaparecen pero los campos se quedan: el
 * formulario se ve y se puede tocar, pero NADA de lo que se cambie llega a la invitación.
 */
export function marcadoresDeCampos(html: string, plantilla: PlantillaHtml | undefined | null): { total: number; presentes: number } {
  const campos = plantilla?.campos ?? [];
  const usados = new Set<string>();
  for (const m of (html ?? "").matchAll(/\{\{\s*([CTILFS]_\d+)(?:_A\d{1,3})?\s*\}\}/g)) usados.add(m[1]);
  return { total: campos.length, presentes: campos.filter((c) => usados.has(c.id)).length };
}

/** Los valores que se pueden conservar al volver a convertir: mismo campo (id, tipo y etiqueta). */
export function valoresConservables(
  anterior: PlantillaHtml | undefined | null,
  nuevosCampos: Campo[]
): Record<string, string> {
  const salida: Record<string, string> = {};
  for (const [id, valor] of Object.entries(anterior?.valores ?? {})) {
    const antes = anterior?.campos.find((c) => c.id === id);
    const ahora = nuevosCampos.find((c) => c.id === id);
    if (antes && ahora && antes.tipo === ahora.tipo && antes.etiqueta === ahora.etiqueta) salida[id] = valor;
  }
  return salida;
}

/** El valor de un campo: el cambiado, el que viene de un dato del pedido, o el original. */
export function valorDeCampo(campo: Campo, valores: Record<string, string>, datos?: DatosInvitacion): string {
  if (campo.tipo === "texto" && campo.vinculo && datos) {
    const v = VINCULOS.find((x) => x.id === campo.vinculo);
    if (v) return v.leer(datos);
  }
  return valores[campo.id] ?? campo.defecto;
}

const HEX_COMPLETO = /^#[0-9a-f]{6}$/i;
const NOMBRE_DE_FUENTE = /^[A-Za-z0-9][A-Za-z0-9 ]{0,60}$/;

/** El texto de verdad que se escribe en el HTML para un campo (ya escapado). */
function renderizarCampo(campo: Campo, valor: string, alfaPct: number | null): string {
  switch (campo.tipo) {
    case "color": {
      const hex = HEX_COMPLETO.test(valor) ? valor.toLowerCase() : campo.defecto;
      return colorACss(hex, alfaPct);
    }
    case "texto":
      return escaparTexto(valor).replace(/\r?\n/g, "<br>");
    case "imagen": {
      // Dirección completa o un marcador de foto; lo demás (data:, javascript:…) no entra.
      const bueno = ESQUEMAS_DE_IMAGEN.test(valor.trim()) ? valor.trim() : campo.defecto;
      // Un marcador {{FOTO_1}} se deja tal cual: el siguiente paso lo resuelve.
      return bueno.startsWith("{{") ? bueno : escaparAtributo(bueno);
    }
    case "enlace": {
      const bueno = ESQUEMAS_DE_ENLACE.test(valor.trim()) ? valor.trim() : campo.defecto;
      return escaparAtributo(bueno);
    }
    case "fuente": {
      const nombre = NOMBRE_DE_FUENTE.test(valor) ? valor : campo.defecto;
      return `'${nombre}'`;
    }
    case "seccion":
      return valor === "0" ? " hidden" : "";
  }
}

/**
 * Pone los valores en el HTML con marcadores. Devuelve HTML listo para el
 * siguiente paso (resolver {{FOTO_n}} y compañía) o, con los valores por
 * defecto, un HTML equivalente al original.
 *
 * Si se cambió una tipografía, añade el <link> que la carga; si se ocultó
 * una sección, añade la regla que lo hace efectivo aunque el diseño le
 * ponga su propio `display`.
 */
export interface OpcionesAplicar {
  /**
   * ¿El pedido tiene esta sección del plan? Si se pasa, las partes del diseño
   * ligadas a una sección que el pedido NO tiene se ocultan (aunque estén
   * encendidas). Sin esto no se aplica ningún plan.
   */
  seccionDisponible?: (id: string) => boolean;
}

export function aplicarCampos(
  html: string,
  plantilla: PlantillaHtml | undefined | null,
  datos?: DatosInvitacion,
  opciones?: OpcionesAplicar
): string {
  if (!esPlantillaHtml(plantilla) || !html) return html;

  const porId = new Map(plantilla.campos.map((c) => [c.id, c]));
  const fuentesNuevas = new Set<string>();
  let hayOcultas = false;

  const resultado = html.replace(/\{\{\s*([CTILFS]_\d+)(?:_A(\d{1,3}))?\s*\}\}/g, (todo, id: string, alfa?: string) => {
    const campo = porId.get(id);
    if (!campo) return todo;
    let valor = valorDeCampo(campo, plantilla.valores ?? {}, datos);
    // El plan manda: una parte ligada a una sección que el pedido no tiene, se oculta.
    if (campo.tipo === "seccion" && campo.seccion && opciones?.seccionDisponible && !opciones.seccionDisponible(campo.seccion)) {
      valor = "0";
    }

    if (campo.tipo === "fuente" && valor !== campo.defecto && NOMBRE_DE_FUENTE.test(valor)) {
      fuentesNuevas.add(valor);
    }
    if (campo.tipo === "seccion" && valor === "0") hayOcultas = true;

    return renderizarCampo(campo, valor, alfa === undefined ? null : Math.min(99, Number(alfa)));
  });

  let inyeccion = "";
  for (const nombre of fuentesNuevas) {
    const f = FUENTES_DISPONIBLES.find((x) => x.nombre === nombre);
    if (f) {
      inyeccion += `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${f.familia}&display=swap">`;
    }
  }
  if (hayOcultas) inyeccion += "<style>[hidden]{display:none!important}</style>";
  if (!inyeccion) return resultado;

  // Antes de </head>; si el HTML no tiene cabecera, al principio.
  const cierreHead = resultado.search(/<\/head\s*>/i);
  return cierreHead === -1
    ? inyeccion + resultado
    : resultado.slice(0, cierreHead) + inyeccion + resultado.slice(cierreHead);
}

/** Los valores efectivos de todos los campos, para enseñarlos en el formulario. */
export function valoresEfectivos(
  plantilla: PlantillaHtml,
  datos?: DatosInvitacion
): Record<string, string> {
  const salida: Record<string, string> = {};
  for (const c of plantilla.campos) salida[c.id] = valorDeCampo(c, plantilla.valores ?? {}, datos);
  return salida;
}

/**
 * Cuando una plantilla guardada se usa para un pedido nuevo: los textos
 * atados a datos toman los del pedido, y se avisa de los que no están
 * atados pero se editaron (vienen del cliente original y hay que revisarlos).
 */
export function textosSinVincular(plantilla: PlantillaHtml): Campo[] {
  return plantilla.campos.filter((c) => c.tipo === "texto" && !c.vinculo);
}

/* ============================================================
   SANEAR LO QUE LLEGA DEL NAVEGADOR
   ============================================================ */

const TIPOS_DE_CAMPO = new Set<TipoCampo>(["color", "texto", "imagen", "enlace", "fuente", "seccion"]);
const MAXIMO_CAMPOS = 800;
const MAXIMO_TEXTO = 10_000;

/**
 * Deja `plantillaHtml` con una forma válida y acotada. El servidor lo llama
 * al guardar: lo que llega en `datos` viene del navegador, y una acción de
 * servidor se puede invocar con cualquier cosa. Devuelve undefined si no hay
 * nada aprovechable (el código se muestra entonces tal cual).
 *
 * Los VALORES no se validan aquí: se validan al pintarlos (renderizarCampo),
 * que es donde importa — un color mal formado vuelve a su original, un
 * enlace con «javascript:» también.
 */
export function sanearPlantillaHtml(entrada: unknown): PlantillaHtml | undefined {
  if (!entrada || typeof entrada !== "object") return undefined;
  const crudo = entrada as { campos?: unknown; valores?: unknown };
  if (!Array.isArray(crudo.campos)) return undefined;

  const texto = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
  const campos: Campo[] = [];
  const ids = new Set<string>();

  for (const c of crudo.campos.slice(0, MAXIMO_CAMPOS)) {
    if (!c || typeof c !== "object") continue;
    const x = c as Record<string, unknown>;
    if (typeof x.id !== "string" || !/^[CTILFS]_\d{1,4}$/.test(x.id) || ids.has(x.id)) continue;
    if (typeof x.tipo !== "string" || !TIPOS_DE_CAMPO.has(x.tipo as TipoCampo)) continue;
    // El prefijo del id es el tipo: un «C_1» que dice ser un texto es basura.
    if (x.id[0] !== { color: "C", texto: "T", imagen: "I", enlace: "L", fuente: "F", seccion: "S" }[x.tipo as TipoCampo]) continue;

    ids.add(x.id);
    const vinculo = typeof x.vinculo === "string" && VINCULOS.some((v) => v.id === x.vinculo) ? x.vinculo : undefined;
    campos.push({
      id: x.id,
      tipo: x.tipo as TipoCampo,
      etiqueta: texto(x.etiqueta, 120),
      grupo: texto(x.grupo, 120),
      defecto: texto(x.defecto, MAXIMO_TEXTO),
      ...(x.tipo === "texto" && vinculo ? { vinculo } : {}),
      ...(typeof x.usos === "number" && Number.isFinite(x.usos) ? { usos: Math.max(0, Math.floor(x.usos)) } : {}),
      ...(x.tipo === "seccion" && seccionDeclarada(typeof x.seccion === "string" ? x.seccion : undefined)
        ? { seccion: x.seccion as SeccionId }
        : {}),
    });
  }
  if (!campos.length) return undefined;

  const valores: Record<string, string> = {};
  if (crudo.valores && typeof crudo.valores === "object") {
    for (const [id, valor] of Object.entries(crudo.valores as Record<string, unknown>)) {
      if (ids.has(id) && typeof valor === "string") valores[id] = valor.slice(0, MAXIMO_TEXTO);
    }
  }
  return { campos, valores };
}

/**
 * Todos los archivos alojados ({{MEDIO_…}}) que una plantilla necesita: los
 * del HTML, los valores originales de sus campos (por si se restablece) y
 * los que se eligieron. Sirve para copiarlos al guardarla y al usarla.
 */
export function idsDeMediosDePlantilla(html: string, plantilla: PlantillaHtml): string[] {
  const todo = [html, ...plantilla.campos.map((c) => c.defecto), ...Object.values(plantilla.valores ?? {})].join("\n");
  return idsDeMedios(todo);
}
