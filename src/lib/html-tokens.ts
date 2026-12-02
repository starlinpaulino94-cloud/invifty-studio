/**
 * TOKENIZADOR DE HTML CON POSICIONES
 * ===================================
 * Recorre un HTML y devuelve etiquetas, textos y bloques <style> junto con
 * su posición EXACTA en el original. Con eso se pueden sustituir valores
 * concretos (un color, un texto, una dirección de imagen) sin reescribir el
 * resto: el HTML del diseñador sale byte a byte como entró, salvo lo
 * tocado.
 *
 * No es un parser de HTML5 completo (no corrige marcado roto ni construye
 * un árbol) y no pretende serlo: solo necesita ser fiel a las posiciones y
 * saltarse bien lo que no es contenido (comentarios, <script>, <style>…).
 * Escrito a mano para no sumar una dependencia por una tarea tan acotada.
 *
 * Puro: sin DOM ni red. Corre igual en el navegador, el servidor y las pruebas.
 */

export interface Atributo {
  nombre: string;
  /** Valor tal cual está escrito (sin comillas ni decodificar). */
  valor: string;
  /** Posición del contenido del valor en el HTML original. */
  ini: number;
  fin: number;
}

export type Token =
  | {
      tipo: "abre";
      nombre: string;
      ini: number;
      fin: number;
      /** Posición justo después del nombre: `<section|` (sirve para insertar atributos). */
      finNombre: number;
      atributos: Atributo[];
      autocierra: boolean;
    }
  | { tipo: "cierra"; nombre: string; ini: number; fin: number }
  | { tipo: "texto"; ini: number; fin: number; texto: string }
  /** Contenido de un <style>. */
  | { tipo: "estilo"; ini: number; fin: number; texto: string };

/** Etiquetas sin cierre: nunca contienen nada. */
const VACIAS = new Set([
  "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta",
  "param", "source", "track", "wbr",
]);

/** Su contenido es texto en bruto: no hay etiquetas dentro. */
const EN_BRUTO = new Set(["script", "style", "textarea", "title"]);

const ETIQUETA_ABRE = /<([a-zA-Z][^\s>/]*)/y;
const ETIQUETA_CIERRA = /<\/([a-zA-Z][^\s>/]*)[^>]*>?/y;
const NOMBRE_ATRIBUTO = /[^\s=>/"']+/y;
const VALOR_SIN_COMILLAS = /[^\s>]+/y;

function esEspacio(c: string | undefined): boolean {
  return c === " " || c === "\n" || c === "\t" || c === "\r" || c === "\f";
}

export function tokenizar(html: string): Token[] {
  const tokens: Token[] = [];
  const n = html.length;
  let i = 0;

  const texto = (ini: number, fin: number) => {
    if (fin > ini) tokens.push({ tipo: "texto", ini, fin, texto: html.slice(ini, fin) });
  };

  while (i < n) {
    const menor = html.indexOf("<", i);
    if (menor === -1) {
      texto(i, n);
      break;
    }
    texto(i, menor);

    // Comentarios: se saltan enteros (pueden contener etiquetas de mentira).
    if (html.startsWith("<!--", menor)) {
      const cierre = html.indexOf("-->", menor + 4);
      i = cierre === -1 ? n : cierre + 3;
      continue;
    }
    // <!doctype …> y <? … ?>
    if (html.startsWith("<!", menor) || html.startsWith("<?", menor)) {
      const cierre = html.indexOf(">", menor);
      i = cierre === -1 ? n : cierre + 1;
      continue;
    }

    // Etiqueta de cierre
    if (html[menor + 1] === "/") {
      ETIQUETA_CIERRA.lastIndex = menor;
      const m = ETIQUETA_CIERRA.exec(html);
      if (m) {
        tokens.push({ tipo: "cierra", nombre: m[1].toLowerCase(), ini: menor, fin: menor + m[0].length });
        i = menor + m[0].length;
      } else {
        texto(menor, menor + 1);
        i = menor + 1;
      }
      continue;
    }

    // Etiqueta de apertura
    ETIQUETA_ABRE.lastIndex = menor;
    const abre = ETIQUETA_ABRE.exec(html);
    if (!abre) {
      // Un "<" suelto en medio del texto ("a < b"): es texto.
      texto(menor, menor + 1);
      i = menor + 1;
      continue;
    }

    const nombre = abre[1].toLowerCase();
    const finNombre = menor + abre[0].length;
    const atributos: Atributo[] = [];
    let autocierra = false;
    let p = finNombre;

    while (p < n) {
      while (p < n && esEspacio(html[p])) p++;
      if (html[p] === ">") {
        p++;
        break;
      }
      if (html[p] === "/") {
        if (html[p + 1] === ">") {
          autocierra = true;
          p += 2;
          break;
        }
        p++;
        continue;
      }

      NOMBRE_ATRIBUTO.lastIndex = p;
      const a = NOMBRE_ATRIBUTO.exec(html);
      if (!a) {
        p++;
        continue;
      }
      const nombreAtributo = a[0].toLowerCase();
      p += a[0].length;
      while (p < n && esEspacio(html[p])) p++;

      if (html[p] !== "=") {
        atributos.push({ nombre: nombreAtributo, valor: "", ini: p, fin: p });
        continue;
      }
      p++;
      while (p < n && esEspacio(html[p])) p++;

      const comilla = html[p];
      if (comilla === '"' || comilla === "'") {
        let fin = html.indexOf(comilla, p + 1);
        if (fin === -1) fin = n;
        atributos.push({ nombre: nombreAtributo, valor: html.slice(p + 1, fin), ini: p + 1, fin });
        p = fin + 1;
      } else {
        VALOR_SIN_COMILLAS.lastIndex = p;
        const v = VALOR_SIN_COMILLAS.exec(html);
        const valor = v ? v[0] : "";
        atributos.push({ nombre: nombreAtributo, valor, ini: p, fin: p + valor.length });
        p += valor.length;
      }
    }

    tokens.push({ tipo: "abre", nombre, ini: menor, fin: p, finNombre, atributos, autocierra });
    i = p;

    // Su contenido es texto en bruto: se salta hasta el cierre.
    if (EN_BRUTO.has(nombre) && !autocierra) {
      const buscar = new RegExp(`</${nombre}(?=[\\s>/])`, "gi");
      buscar.lastIndex = p;
      const cierre = buscar.exec(html);
      const fin = cierre ? cierre.index : n;
      if (nombre === "style" && fin > p) {
        tokens.push({ tipo: "estilo", ini: p, fin, texto: html.slice(p, fin) });
      }
      i = fin;
    }
  }

  return tokens;
}

/** ¿Esta etiqueta se queda abierta esperando hijos? */
export function esVacia(nombre: string): boolean {
  return VACIAS.has(nombre);
}

/* ============================================================
   ENTIDADES
   ============================================================ */

const ENTIDADES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú",
  Aacute: "Á", Eacute: "É", Iacute: "Í", Oacute: "Ó", Uacute: "Ú",
  ntilde: "ñ", Ntilde: "Ñ", uuml: "ü", Uuml: "Ü", iquest: "¿", iexcl: "¡",
  mdash: "—", ndash: "–", hellip: "…", laquo: "«", raquo: "»",
  ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’", middot: "·", bull: "•",
  copy: "©", reg: "®", deg: "°", hearts: "♥", times: "×", euro: "€",
};

/**
 * Decodifica las entidades de un texto. Devuelve null si trae una entidad
 * que no conocemos: quien llama deja ese texto como está en vez de
 * arriesgarse a escribirlo mal («&aacute;» → «&amp;aacute;»).
 */
export function decodificarEntidades(texto: string): string | null {
  let desconocida = false;
  const resultado = texto.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (todo, nombre: string) => {
    if (nombre[0] === "#") {
      const codigo = nombre[1].toLowerCase() === "x"
        ? parseInt(nombre.slice(2), 16)
        : parseInt(nombre.slice(1), 10);
      if (!Number.isFinite(codigo) || codigo <= 0 || codigo > 0x10ffff) {
        desconocida = true;
        return todo;
      }
      return String.fromCodePoint(codigo);
    }
    const valor = ENTIDADES[nombre] ?? ENTIDADES[nombre.toLowerCase()];
    if (valor === undefined) {
      desconocida = true;
      return todo;
    }
    return valor;
  });
  // Un «&» suelto sin punto y coma ("Tom & Jerry") es legal en HTML y se queda.
  return desconocida ? null : resultado;
}

export function escaparTexto(texto: string): string {
  return texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function escaparAtributo(valor: string): string {
  return escaparTexto(valor).replace(/"/g, "&quot;");
}
