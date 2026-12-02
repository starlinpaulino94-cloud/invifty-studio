/**
 * LAS TARJETAS DE LA MESA DE REGALOS
 * ===================================
 * Una cuenta bancaria se ve mejor —y se entiende en un vistazo— como una
 * tarjeta con el banco, el número para copiar y el titular, que como una
 * línea de texto. El cliente escribe lo de siempre («Banreservas» /
 * «9600000000 · María Pérez»): aquí se reconoce el banco y se parte el
 * detalle, sin pedirle nada nuevo.
 *
 * Los colores son una aproximación a la identidad de cada banco, para que se
 * reconozca de un vistazo; no son su marca. Puro: sin DOM ni red.
 */

export interface Banco {
  id: string;
  nombre: string;
  iniciales: string;
  /** Color de fondo de la insignia. */
  color: string;
}

const BANCOS: (Banco & { pistas: RegExp })[] = [
  // APAP antes que Popular: «Asociación Popular» contiene «popular».
  { id: "apap", nombre: "APAP", iniciales: "AP", color: "#0F7B3F", pistas: /asociacion popular|\bapap\b/ },
  { id: "popular", nombre: "Banco Popular", iniciales: "BP", color: "#C8102E", pistas: /banco popular|\bpopular\b|\bbpd\b/ },
  { id: "banreservas", nombre: "Banreservas", iniciales: "BR", color: "#14316B", pistas: /banreservas|banco de reservas/ },
  { id: "bhd", nombre: "Banco BHD", iniciales: "BHD", color: "#00629B", pistas: /\bbhd\b/ },
  { id: "scotiabank", nombre: "Scotiabank", iniciales: "SB", color: "#E3192B", pistas: /scotia/ },
  { id: "santacruz", nombre: "Banco Santa Cruz", iniciales: "SC", color: "#7B2D5B", pistas: /santa cruz/ },
  { id: "promerica", nombre: "Banco Promerica", iniciales: "PR", color: "#00843D", pistas: /promerica/ },
  { id: "caribe", nombre: "Banco Caribe", iniciales: "BC", color: "#1B3F8B", pistas: /banco caribe/ },
  { id: "banesco", nombre: "Banesco", iniciales: "BN", color: "#4C9A2A", pistas: /banesco/ },
  { id: "vimenca", nombre: "Vimenca", iniciales: "VM", color: "#E8741E", pistas: /vimenca/ },
  { id: "lafise", nombre: "Banco Lafise", iniciales: "LF", color: "#D6171F", pistas: /lafise/ },
  { id: "zelle", nombre: "Zelle", iniciales: "Z", color: "#6D1ED4", pistas: /zelle/ },
  { id: "paypal", nombre: "PayPal", iniciales: "PP", color: "#00379B", pistas: /paypal/ },
  { id: "amazon", nombre: "Amazon", iniciales: "A", color: "#E88A00", pistas: /amazon/ },
];

export interface RegaloAnalizado {
  /** «cuenta»: hay un número o correo que copiar; «enlace»: una lista en la web; «texto»: lo demás. */
  tipo: "cuenta" | "enlace" | "texto";
  banco?: Banco;
  /** Número de cuenta, o correo/teléfono de Zelle. */
  numero?: string;
  titular?: string;
  tipoCuenta?: string;
  url?: string;
}

const sinAcentos = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function bancoDe(...textos: string[]): Banco | undefined {
  const t = sinAcentos(textos.join(" "));
  const hallado = BANCOS.find((b) => b.pistas.test(t));
  if (!hallado) return undefined;
  const { pistas: _pistas, ...banco } = hallado;
  void _pistas;
  return banco;
}

const CORREO = /[\w.+-]+@[\w-]+\.[\w.-]+/;
const NUMERO = /\d[\d\s-]{4,}\d/;

/** Parte lo que escribió el cliente en una tarjeta: banco, número, titular. */
export function analizarRegalo(regalo: { titulo: string; detalle: string }): RegaloAnalizado {
  const titulo = (regalo.titulo ?? "").trim();
  const detalle = (regalo.detalle ?? "").trim();
  const banco = bancoDe(titulo, detalle);

  if (/^https?:\/\/\S+$/i.test(detalle)) return { tipo: "enlace", banco, url: detalle };

  const tipoCuenta = /ahorros?/i.test(`${titulo} ${detalle}`) ? "Ahorros" : /corriente/i.test(`${titulo} ${detalle}`) ? "Corriente" : undefined;

  const correo = CORREO.exec(detalle)?.[0];
  const numeroEncontrado = NUMERO.exec(detalle)?.[0];
  const numero = correo ?? (numeroEncontrado && numeroEncontrado.replace(/\D/g, "").length >= 6 ? numeroEncontrado.trim() : undefined);
  if (!numero) return { tipo: "texto", banco };

  // El titular es lo que queda al quitar el número y los conectores.
  const resto = detalle
    .replace(numero, " ")
    .replace(/\b(a nombre de|titular|cuenta de ahorros|cuenta corriente|ahorros|corriente|cuenta)\b[:\s]*/gi, " ")
    .replace(/[·|•,;:–—-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const titular = /\p{L}{3,}/u.test(resto) ? resto : undefined;

  return { tipo: "cuenta", banco, numero, titular, tipoCuenta };
}
