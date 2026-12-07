import { TIPOS_EVENTO } from "./planes";
import { hoyEnRD } from "./fechas";

/**
 * DEMOS A AGENCIAS — la parte pura
 * =================================
 * Antes de que una agencia compre, el equipo le prepara una demo y se la
 * manda. Este módulo es el cerebro del cuaderno donde se lleva el control
 * de cada una (/panel/demos-agencias): valida lo que se escribe, calcula
 * cuáles piden seguimiento y arma los totales. Sin red ni base de datos,
 * para probarlo con lupa.
 *
 * El recorrido de una demo:
 *
 *   preparando → enviada → vista → seguimiento → ganada | perdida
 *
 * No es obligatorio pasar por todos los estados (una demo puede ganarse sin
 * «seguimiento»), pero sí hay uno de cierre: ganada (la agencia ya vende) o
 * perdida. Las que no están cerradas están ABIERTAS y son las que piden
 * atención.
 */

export const ESTADOS_DEMO = ["preparando", "enviada", "vista", "seguimiento", "ganada", "perdida"] as const;
export type EstadoDemo = (typeof ESTADOS_DEMO)[number];

export const ROTULO_ESTADO: Record<EstadoDemo, string> = {
  preparando: "Preparando",
  enviada: "Enviada",
  vista: "La vio",
  seguimiento: "En seguimiento",
  ganada: "Ganada",
  perdida: "Perdida",
};

export const ESTADOS_ABIERTOS: readonly EstadoDemo[] = ["preparando", "enviada", "vista", "seguimiento"];

export function esEstadoDemo(v: unknown): v is EstadoDemo {
  return typeof v === "string" && (ESTADOS_DEMO as readonly string[]).includes(v);
}

export function estaAbierta(estado: string): boolean {
  return (ESTADOS_ABIERTOS as readonly string[]).includes(estado);
}

export const CANALES_DEMO = ["whatsapp", "correo", "llamada", "presencial", "otro"] as const;
export type CanalDemo = (typeof CANALES_DEMO)[number];

export const ROTULO_CANAL: Record<CanalDemo, string> = {
  whatsapp: "WhatsApp",
  correo: "Correo",
  llamada: "Llamada",
  presencial: "En persona",
  otro: "Otro",
};

export const TIPOS_DE_ANOTACION = ["creada", "estado", "nota", "contacto"] as const;
export type TipoDeAnotacion = (typeof TIPOS_DE_ANOTACION)[number];

/** Una fila de `demos_agencia`, con el nombre de la agencia ya resuelto. */
export interface DemoFila {
  id: string;
  agencia_id: string | null;
  /** Nombre de la agencia dada de alta, o el prospecto escrito a mano. */
  agencia: string;
  titulo: string;
  tipo_evento: string | null;
  plantilla_html_id: string | null;
  invitacion_id: string | null;
  enlace: string | null;
  estado: EstadoDemo;
  canal: CanalDemo | null;
  contacto: string | null;
  enviada_en: string | null;
  proximo_contacto: string | null;
  resultado: string | null;
  notas: string | null;
  estado_cambiado_en: string;
  creado_en: string;
}

/* ============================================================
   VALIDACIÓN DE LO QUE SE ESCRIBE
   ============================================================ */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

export const LIMITES = {
  prospecto: 80,
  titulo: 120,
  contacto: 120,
  enlace: 500,
  resultado: 300,
  notas: 500,
  texto: 500,
} as const;

export interface DemoLimpia {
  agencia_id: string | null;
  prospecto: string | null;
  titulo: string;
  tipo_evento: string | null;
  plantilla_html_id: string | null;
  invitacion_id: string | null;
  enlace: string | null;
  canal: CanalDemo | null;
  contacto: string | null;
  enviada_en: string | null;
  proximo_contacto: string | null;
  notas: string | null;
}

export type ResultadoDemo = { ok: true; demo: DemoLimpia } | { ok: false; error: string };

/** ¿Es una fecha de calendario real (no 2026-02-31)? */
export function fechaValida(valor: string): boolean {
  if (!FECHA.test(valor)) return false;
  const [a, m, d] = valor.split("-").map(Number);
  const f = new Date(Date.UTC(a, m - 1, d));
  return f.getUTCFullYear() === a && f.getUTCMonth() === m - 1 && f.getUTCDate() === d && a >= 2020 && a <= 2100;
}

function texto(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "";
}

/** Notas largas: se conservan los saltos de línea. */
function textoLargo(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().replace(/[ \t]+/g, " ").slice(0, max) : "";
}

/** Un enlace de demo: solo http(s), sin espacios. */
export function enlaceValido(valor: string): boolean {
  if (!/^https?:\/\/\S+$/i.test(valor) || valor.length > LIMITES.enlace) return false;
  try {
    return ["http:", "https:"].includes(new URL(valor).protocol);
  } catch {
    return false;
  }
}

/**
 * La aduana de lo que el equipo escribe al crear o editar una demo.
 * `hoy` (aaaa-mm-dd, hora de RD) se pasa de fuera para poder probarlo.
 */
export function limpiarDemo(
  entrada: {
    agencia_id?: unknown;
    prospecto?: unknown;
    titulo?: unknown;
    tipo_evento?: unknown;
    plantilla_html_id?: unknown;
    invitacion_id?: unknown;
    enlace?: unknown;
    canal?: unknown;
    contacto?: unknown;
    enviada_en?: unknown;
    proximo_contacto?: unknown;
    notas?: unknown;
  },
  hoy: string
): ResultadoDemo {
  const titulo = texto(entrada.titulo, LIMITES.titulo);
  if (titulo.length < 2) return { ok: false, error: "Escribe qué demo es (mínimo 2 letras)." };

  const idAgencia = typeof entrada.agencia_id === "string" ? entrada.agencia_id.trim() : "";
  if (idAgencia && !UUID.test(idAgencia)) return { ok: false, error: "Esa agencia no es válida." };
  const prospecto = texto(entrada.prospecto, LIMITES.prospecto);
  // Con agencia dada de alta, el prospecto sobra: así no quedan dos nombres.
  if (!idAgencia && prospecto.length < 2) {
    return { ok: false, error: "Elige la agencia, o escribe el nombre de la agencia a la que se la haces." };
  }

  const tipo = texto(entrada.tipo_evento, 40);
  if (tipo && !(tipo in TIPOS_EVENTO)) return { ok: false, error: "Ese tipo de evento no existe." };

  const plantilla = typeof entrada.plantilla_html_id === "string" ? entrada.plantilla_html_id.trim() : "";
  if (plantilla && !UUID.test(plantilla)) return { ok: false, error: "Esa plantilla no es válida." };
  const invitacion = typeof entrada.invitacion_id === "string" ? entrada.invitacion_id.trim() : "";
  if (invitacion && !UUID.test(invitacion)) return { ok: false, error: "Esa invitación no es válida." };

  const enlace = typeof entrada.enlace === "string" ? entrada.enlace.trim() : "";
  if (enlace && !enlaceValido(enlace)) {
    return { ok: false, error: "El enlace de la demo debe empezar con http:// o https:// y no llevar espacios." };
  }

  const canal = texto(entrada.canal, 20);
  if (canal && !(CANALES_DEMO as readonly string[]).includes(canal)) {
    return { ok: false, error: "Ese canal de envío no existe." };
  }

  const enviada = texto(entrada.enviada_en, 10);
  if (enviada) {
    if (!fechaValida(enviada)) return { ok: false, error: "La fecha de envío no es válida." };
    if (enviada > hoy) return { ok: false, error: "La fecha de envío no puede ser futura: si aún no la mandas, déjala vacía." };
  }
  const proximo = texto(entrada.proximo_contacto, 10);
  if (proximo && !fechaValida(proximo)) return { ok: false, error: "La fecha del próximo contacto no es válida." };

  return {
    ok: true,
    demo: {
      agencia_id: idAgencia || null,
      prospecto: idAgencia ? null : prospecto,
      titulo,
      tipo_evento: tipo || null,
      plantilla_html_id: plantilla || null,
      invitacion_id: invitacion || null,
      enlace: enlace || null,
      canal: (canal || null) as CanalDemo | null,
      contacto: texto(entrada.contacto, LIMITES.contacto) || null,
      enviada_en: enviada || null,
      proximo_contacto: proximo || null,
      notas: textoLargo(entrada.notas, LIMITES.notas) || null,
    },
  };
}

/** Una nota o un contacto para la bitácora. */
export function limpiarAnotacion(valor: unknown): { ok: true; texto: string } | { ok: false; error: string } {
  const t = textoLargo(valor, LIMITES.texto);
  if (t.length < 2) return { ok: false, error: "Escribe la nota (mínimo 2 letras)." };
  return { ok: true, texto: t };
}

/* ============================================================
   CAMBIO DE ESTADO
   ============================================================ */

/**
 * Qué se completa solo al cambiar de estado, para que el equipo no tenga que
 * acordarse: al pasar a «enviada» sin fecha, se pone la de hoy; al cerrar la
 * demo (ganada o perdida) ya no hay próximo contacto que perseguir.
 */
export function efectosDeEstado(
  demo: { enviada_en: string | null; proximo_contacto: string | null },
  nuevo: EstadoDemo,
  hoy: string
): { enviada_en: string | null; proximo_contacto: string | null } {
  return {
    enviada_en: nuevo !== "preparando" && !demo.enviada_en ? hoy : demo.enviada_en,
    proximo_contacto: nuevo === "ganada" || nuevo === "perdida" ? null : demo.proximo_contacto,
  };
}

/** El motivo es obligatorio al perder una demo: sin él no se aprende nada. */
export function exigeMotivo(nuevo: EstadoDemo): boolean {
  return nuevo === "perdida";
}

/* ============================================================
   SEGUIMIENTO Y TOTALES
   ============================================================ */

/** ¿Hay que volver a escribirle? Abierta y con fecha de contacto ya pasada. */
export function seguimientoVencido(d: Pick<DemoFila, "estado" | "proximo_contacto">, hoy: string): boolean {
  return estaAbierta(d.estado) && !!d.proximo_contacto && d.proximo_contacto < hoy;
}

/** ¿Le toca hoy? */
export function seguimientoDeHoy(d: Pick<DemoFila, "estado" | "proximo_contacto">, hoy: string): boolean {
  return estaAbierta(d.estado) && d.proximo_contacto === hoy;
}

/** Días enteros desde un instante hasta ahora (nunca negativo). */
export function diasDesde(iso: string, ahoraMs: number): number {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return 0;
  return Math.max(0, Math.floor((ahoraMs - t) / 86_400_000));
}

/** Días sin que nadie mueva una demo abierta, para detectar las olvidadas. */
export const DIAS_SIN_MOVIMIENTO = 7;

export function estaOlvidada(d: Pick<DemoFila, "estado" | "estado_cambiado_en" | "proximo_contacto">, ahoraMs: number): boolean {
  // Si tiene un próximo contacto en el futuro, alguien la tiene agendada: no está olvidada.
  if (d.proximo_contacto && d.proximo_contacto >= hoyEnRD(new Date(ahoraMs))) return false;
  return estaAbierta(d.estado) && diasDesde(d.estado_cambiado_en, ahoraMs) >= DIAS_SIN_MOVIMIENTO;
}

export interface ResumenDeDemos {
  total: number;
  abiertas: number;
  porEstado: Record<EstadoDemo, number>;
  vencidas: number;
  paraHoy: number;
  olvidadas: number;
  ganadas: number;
  perdidas: number;
  /** Ganadas entre las cerradas, 0–100; null si todavía no se cerró ninguna. */
  tasaDeCierre: number | null;
}

export function resumenDeDemos(filas: DemoFila[], hoy: string, ahoraMs: number): ResumenDeDemos {
  const porEstado = Object.fromEntries(ESTADOS_DEMO.map((e) => [e, 0])) as Record<EstadoDemo, number>;
  let vencidas = 0;
  let paraHoy = 0;
  let olvidadas = 0;
  for (const d of filas) {
    if (d.estado in porEstado) porEstado[d.estado] += 1;
    if (seguimientoVencido(d, hoy)) vencidas += 1;
    if (seguimientoDeHoy(d, hoy)) paraHoy += 1;
    if (estaOlvidada(d, ahoraMs)) olvidadas += 1;
  }
  const cerradas = porEstado.ganada + porEstado.perdida;
  return {
    total: filas.length,
    abiertas: filas.length - cerradas,
    porEstado,
    vencidas,
    paraHoy,
    olvidadas,
    ganadas: porEstado.ganada,
    perdidas: porEstado.perdida,
    tasaDeCierre: cerradas > 0 ? Math.round((porEstado.ganada / cerradas) * 100) : null,
  };
}

/* ============================================================
   FILTRAR, ORDENAR Y AGRUPAR
   ============================================================ */

export interface FiltroDeDemos {
  /** Un estado, o «abiertas» / «cerradas». */
  estado?: string;
  agenciaId?: string;
  /** Solo las que hay que perseguir ya. */
  soloVencidas?: boolean;
  /** Texto libre: agencia, título o contacto. */
  q?: string;
}

function sinAcentos(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function filtrarDemos(filas: DemoFila[], f: FiltroDeDemos, hoy: string): DemoFila[] {
  const q = f.q ? sinAcentos(f.q.trim()) : "";
  return filas.filter((d) => {
    if (f.estado === "abiertas" && !estaAbierta(d.estado)) return false;
    if (f.estado === "cerradas" && estaAbierta(d.estado)) return false;
    if (f.estado && esEstadoDemo(f.estado) && d.estado !== f.estado) return false;
    if (f.agenciaId && d.agencia_id !== f.agenciaId) return false;
    if (f.soloVencidas && !seguimientoVencido(d, hoy)) return false;
    if (q && !sinAcentos(`${d.agencia} ${d.titulo} ${d.contacto ?? ""}`).includes(q)) return false;
    return true;
  });
}

/**
 * Primero lo que pide atención: las abiertas, con la fecha de contacto más
 * vieja arriba (las vencidas salen primero) y las que no tienen fecha al
 * final de las abiertas. Después las cerradas, la más reciente primero.
 */
export function ordenarDemos(filas: DemoFila[]): DemoFila[] {
  return [...filas].sort((a, b) => {
    const aa = estaAbierta(a.estado);
    const ab = estaAbierta(b.estado);
    if (aa !== ab) return aa ? -1 : 1;
    if (aa) {
      const pa = a.proximo_contacto ?? "9999-99-99";
      const pb = b.proximo_contacto ?? "9999-99-99";
      if (pa !== pb) return pa < pb ? -1 : 1;
    }
    return b.estado_cambiado_en.localeCompare(a.estado_cambiado_en);
  });
}

export interface ResumenDeAgencia {
  clave: string;
  agencia_id: string | null;
  agencia: string;
  demos: number;
  abiertas: number;
  ganadas: number;
  perdidas: number;
  vencidas: number;
  /** El último movimiento de cualquiera de sus demos. */
  ultimoMovimiento: string;
}

/** Una línea por agencia: cuántas demos lleva, cómo van y cuándo fue lo último. */
export function resumenPorAgencia(filas: DemoFila[], hoy: string): ResumenDeAgencia[] {
  const mapa = new Map<string, ResumenDeAgencia>();
  for (const d of filas) {
    const clave = d.agencia_id ?? `p:${sinAcentos(d.agencia)}`;
    const r = mapa.get(clave) ?? {
      clave, agencia_id: d.agencia_id, agencia: d.agencia,
      demos: 0, abiertas: 0, ganadas: 0, perdidas: 0, vencidas: 0, ultimoMovimiento: "",
    };
    r.demos += 1;
    if (estaAbierta(d.estado)) r.abiertas += 1;
    if (d.estado === "ganada") r.ganadas += 1;
    if (d.estado === "perdida") r.perdidas += 1;
    if (seguimientoVencido(d, hoy)) r.vencidas += 1;
    if (d.estado_cambiado_en > r.ultimoMovimiento) r.ultimoMovimiento = d.estado_cambiado_en;
    mapa.set(clave, r);
  }
  return [...mapa.values()].sort(
    (a, b) => b.vencidas - a.vencidas || b.abiertas - a.abiertas || b.ultimoMovimiento.localeCompare(a.ultimoMovimiento)
  );
}
