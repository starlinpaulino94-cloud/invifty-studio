import { enlaceDeGoogleMaps } from "./mapa";
import { leerConfigConfirmaciones, whatsappParaLaInvitacion } from "./acceso-anfitrion";
import { EFECTOS_POR_DEFECTO } from "./tipos";
import type { DatosInvitacion, Plan, TipoEvento } from "./tipos";
import { PALETAS, PALETA_POR_DEFECTO, esPaletaValida, densidad } from "@/config/diseno";
import { PLANTILLAS, plantillaMeta } from "@/config/plantillas";
import { hora12 } from "./fechas";
import { PREGUNTAS_PREDEFINIDAS } from "./rsvp";
import { contratoDePedido } from "./capacidades";
import { aplicarSeccionesDelPedido, sanearCortesias } from "./secciones";
import { sanearColoresVestimenta } from "@/config/vestimenta";

/**
 * FASE 2 — Generación de la invitación desde las respuestas.
 * Convierte las respuestas crudas del formulario en el contenido inicial
 * de la invitación, eligiendo plantilla, paleta y tipografía coherentes
 * con lo que pidió el cliente. El equipo lo ajusta en el editor.
 */

/* ---------- Ayudantes de lectura ---------- */

function texto(r: Record<string, unknown>, id: string): string {
  const v = r[id];
  return typeof v === "string" ? v.trim() : "";
}

function lista(r: Record<string, unknown>, id: string): Record<string, string>[] {
  const v = r[id];
  return Array.isArray(v) ? (v as Record<string, string>[]) : [];
}

/**
 * La mesa de regalos: listas (tienda y enlace) y cuentas (banco, número y
 * titular), según lo que el cliente eligió. Las respuestas anteriores a la
 * elección (solo `mesa_regalos`) se leen como siempre. Lo que el cliente
 * dejó escrito de una forma que luego desmarcó no se usa.
 */
function regalosDeRespuestas(r: Record<string, unknown>): { titulo: string; detalle: string }[] {
  const formas = r["regalos_formas"];
  const eligio = Array.isArray(formas);
  const quiereLista = !eligio || formas.includes("lista");
  const quiereCuenta = eligio && formas.includes("cuenta");

  // Un enlace puede ir solo o con su nombre. Sin nombre queda vacío: la
  // sección ya se llama «Lista de regalos» y no se repite en cada enlace.
  const listas = quiereLista
    ? lista(r, "mesa_regalos")
        .filter((g) => g.titulo?.trim() || g.detalle?.trim())
        .map((g) => ({ titulo: g.titulo?.trim() ?? "", detalle: g.detalle?.trim() ?? "" }))
    : [];

  const cuentas = quiereCuenta
    ? lista(r, "cuentas_regalos")
        .filter((c) => c.numero?.trim())
        .map((c) => ({
          titulo: c.banco?.trim() ? `Cuenta ${c.banco.trim()}` : "Cuenta bancaria",
          detalle: [c.tipo?.trim(), c.numero.trim(), c.titular?.trim()].filter(Boolean).join(" · "),
        }))
    : [];

  return [...listas, ...cuentas];
}

/** Respuesta de una pregunta de selección múltiple. */
function seleccionMultiple(r: Record<string, unknown>, id: string): string[] {
  const v = r[id];
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

/* ---------- Etiquetas legibles para las notas del equipo ----------
   Las respuestas se guardan por su identificador ("instrumental_romantico");
   en las notas del editor se lee mejor el nombre que vio el cliente. */

const AMBIENTES_MUSICALES: Record<string, string> = {
  instrumental_romantico: "Instrumental romántico (piano y cuerdas)",
  instrumental: "Instrumental elegante",
  balada: "Balada",
  acustico: "Acústico (guitarra y voz)",
  festiva: "Festiva / alegre",
  cancion_propia: "Su canción (ver abajo)",
};

function etiquetaAmbienteMusical(valor: string): string {
  return AMBIENTES_MUSICALES[valor] ?? valor;
}

const DATOS_REGISTRO: Record<string, string> = {
  nombre: "nombre completo",
  empresa: "empresa",
  cargo: "cargo",
  email: "correo electrónico",
  telefono: "teléfono",
};

function etiquetaDatoRegistro(valor: string): string {
  return DATOS_REGISTRO[valor] ?? valor;
}

/**
 * Etiqueta legible de una respuesta de paleta que el sistema no puede aplicar
 * tal cual (ej. "Los colores de nuestra marca", o una paleta de una versión
 * anterior del formulario). Se usa para avisar al equipo en vez de descartarla.
 */
const PALETAS_SIN_EQUIVALENTE: Record<string, string> = {
  colores_marca: "Los colores de su marca (tomarlos del logo que subió)",
};

function etiquetaPaletaPedida(id: string): string {
  return PALETAS_SIN_EQUIVALENTE[id] ?? `"${id}"`;
}

/* ---------- Elección de plantilla ---------- */

/**
 * Sugiere la plantilla según el estilo que eligió el cliente en el
 * formulario y el tipo de evento. El equipo puede cambiarla luego.
 */
export function sugerirPlantilla(tipoEvento: TipoEvento, respuestas: Record<string, unknown>): string {
  const estilo = texto(respuestas, "estilo_diseno") || texto(respuestas, "tema_fiesta");

  // En eventos corporativos no se pregunta el estilo, pero sí el tipo de
  // evento: una gala y un lanzamiento no piden la misma plantilla.
  const porTipoCorporativo: Record<string, string> = {
    conferencia: "moderna",
    gala: "editorial",
    aniversario: "deco",
    lanzamiento: "cinema",
  };
  const tipoCorp = texto(respuestas, "tipo_evento_corp");
  if (tipoEvento === "empresarial" && porTipoCorporativo[tipoCorp]) {
    return porTipoCorporativo[tipoCorp];
  }

  const porEstilo: Record<string, string> = {
    // Bodas
    clasico_elegante: "editorial",
    romantico_floral: "jardin",
    rustico: "boho",
    minimalista: "arco",
    tropical: "tropical",
    // Cumpleaños y 15 años
    elegante_gala: "barroco",
    quince_princesa: "celestial",
    neon_fiesta: "cinema",
    vintage: "deco",
    // Otros eventos
    elegante: "editorial",
    tierno: "acuarela",
    festivo: "boho",
    moderno: "moderna",
  };
  if (porEstilo[estilo]) return porEstilo[estilo];

  const porEvento: Record<TipoEvento, string> = {
    boda: "editorial",
    xv_anos: "celestial",
    cumpleanos: "deco",
    baby_shower: "acuarela",
    bautizo: "arco",
    comunion: "arco",
    aniversario: "editorial",
    graduacion: "editorial",
    empresarial: "moderna",
    otro: "botanica",
  };
  return porEvento[tipoEvento] ?? "editorial";
}

/** Plantillas disponibles agrupadas para el catálogo del panel. */
export function plantillasSugeridasPara(tipoEvento: TipoEvento): string[] {
  const mapa: Record<TipoEvento, string[]> = {
    boda: ["editorial", "jardin", "arco", "botanica", "celestial", "barroco", "acuarela", "tropical", "boho", "moderna", "cinema"],
    xv_anos: ["celestial", "barroco", "jardin", "deco", "acuarela", "cinema", "editorial", "arco"],
    cumpleanos: ["deco", "barroco", "celestial", "cinema", "jardin", "boho", "moderna", "acuarela"],
    baby_shower: ["acuarela", "botanica", "jardin", "arco", "boho", "moderna", "celestial"],
    bautizo: ["arco", "acuarela", "celestial", "editorial", "jardin", "botanica", "moderna"],
    comunion: ["arco", "celestial", "acuarela", "editorial", "jardin", "botanica", "moderna"],
    aniversario: ["editorial", "jardin", "barroco", "arco", "botanica", "celestial", "boho", "moderna"],
    graduacion: ["editorial", "moderna", "cinema", "deco", "barroco", "boho", "arco"],
    empresarial: ["moderna", "cinema", "editorial", "deco", "barroco"],
    otro: ["botanica", "jardin", "acuarela", "arco", "boho", "tropical", "celestial"],
  };
  return mapa[tipoEvento] ?? PLANTILLAS.map((p) => p.id);
}

/* ---------- Mensajes por defecto ---------- */

function mensajeFinalPorEvento(tipoEvento: TipoEvento): string {
  switch (tipoEvento) {
    case "boda":
      return "Nos hará muy felices contar contigo en este día";
    case "cumpleanos":
    case "xv_anos":
    case "graduacion":
      return "¡Te esperamos para celebrar juntos!";
    case "baby_shower":
      return "Gracias por ser parte de esta dulce espera";
    case "bautizo":
    case "comunion":
      return "Gracias por acompañarnos en este día tan especial";
    case "aniversario":
      return "Gracias por ser parte de nuestra historia";
    case "empresarial":
      return "Será un honor contar con su presencia";
    default:
      return "¡Te esperamos!";
  }
}

/* ---------- Ayudantes de los eventos con ceremonia y fiesta ---------- */

/** «Misa · 6:00 p. m.»: el nombre del lugar con su hora, si se sabe. */
function conHora(nombre: string, hora: string): string {
  return hora ? `${nombre} · ${hora12(hora)}` : nombre;
}

/**
 * Un lugar de la invitación. Lleva `mapaUrl` SOLO si el cliente pegó un enlace válido de Google Maps en la
 * pregunta `mapa_*` de ese lugar; sin él, la invitación muestra solo la dirección (lib/mapa.ts).
 */
function lugarConMapa(
  r: Record<string, unknown>,
  nombre: string,
  detalle: string,
  claveMapa: string
): DatosInvitacion["lugares"][number] {
  const mapaUrl = enlaceDeGoogleMaps(texto(r, claveMapa));
  return mapaUrl ? { nombre, detalle, mapaUrl } : { nombre, detalle };
}

/** «Si es en el mismo lugar» no es un segundo lugar. */
function esMismoLugar(valor: string): boolean {
  return /mismo lugar|igual|mismo sitio/i.test(valor);
}

/** «Te invitan Ana y Luis», si el cliente dijo quién invita. */
/**
 * El nombre de las bodas por años cumplidos (Plata, Oro…). Solo los que se
 * dicen así de verdad; el resto es «N años juntos». Lo que no es un número
 * razonable no se inventa: queda el genérico.
 */
const NOMBRES_ANIVERSARIO: Record<number, string> = {
  10: "Estaño", 15: "Cristal", 20: "Porcelana", 25: "Plata", 30: "Perla",
  35: "Coral", 40: "Rubí", 45: "Zafiro", 50: "Oro", 55: "Esmeralda", 60: "Diamante",
};

export function subtituloDeAniversario(aniosTexto: string): string {
  const n = Number.parseInt(aniosTexto.replace(/\D/g, ""), 10);
  if (!Number.isFinite(n) || n < 1 || n > 99) return "Nuestro aniversario";
  const nombre = NOMBRES_ANIVERSARIO[n];
  return nombre ? `Bodas de ${nombre} · ${n} años` : `${n} ${n === 1 ? "año" : "años"} juntos`;
}

function invitan(anfitriones: string): string {
  return anfitriones ? `Te invitan ${anfitriones}` : "";
}

/** Las preguntas que pueden traer la historia o el mensaje, según el evento. */
const IDS_HISTORIA = [
  "historia_pareja", "historia_festejada", "mensaje_festejado", "mensaje_papas",
  "trayectoria_graduado", "sobre_el_evento", "mensaje_anfitrion",
];

/* ---------- Mapper principal ---------- */

export function derivarDatosInvitacion(
  tipoEvento: TipoEvento,
  respuestas: Record<string, unknown>,
  telefonoCliente: string,
  fechaEventoPedido: string | null,
  /**
   * El pedido (o solo su plan). Con él, la invitación NACE con las secciones
   * que su pedido tiene —plan más cortesías— y lo demás queda apagado.
   * Sin él no se aplica ningún plan (las vistas previas y las pruebas).
   */
  pedido?: Plan | { plan: Plan | string; capacidades_contratadas?: unknown; cortesias?: unknown; plantilla_elegida?: unknown }
): { datos: DatosInvitacion; plantilla: string } {
  const r = respuestas;
  // Si el cliente eligió su plantilla en el espacio compartido, esa manda
  // sobre la que se sugeriría por el estilo del formulario. (Una plantilla
  // HTML del equipo no es una de estas: se aplica aparte al generar.)
  const elegida = typeof pedido === "object" ? pedido.plantilla_elegida : undefined;
  const plantilla =
    typeof elegida === "string" && PLANTILLAS.some((p) => p.id === elegida)
      ? elegida
      : sugerirPlantilla(tipoEvento, r);
  const meta = plantillaMeta(plantilla);

  const rsvpRaw = (r["config_rsvp"] ?? {}) as { fecha_limite?: string; acompanantes?: string };
  const confirmaciones = leerConfigConfirmaciones(r["config_rsvp"]);

  // La paleta que pidió el cliente. Si el sistema no sabe aplicarla tal cual
  // (colores de marca, respuesta antigua), se usa la de la plantilla PERO se
  // deja constancia para el equipo: nunca se descarta en silencio.
  const paletaPedida = texto(r, "paleta_colores");
  const paletaAplicable = esPaletaValida(paletaPedida);

  const datos: DatosInvitacion = {
    titulo: "",
    subtitulo: "",
    frase: texto(r, "frase_portada"),
    fechaEvento: fechaEventoPedido ?? "",
    horaEvento: "",
    lugares: [],
    dressCode: texto(r, "dress_code"),
    paleta: paletaAplicable ? paletaPedida : meta.paletaSugerida,
    tipografia: meta.tipografiaSugerida,
    // Cuánto adorno pidió el cliente. Si no contestó, queda el nivel de
    // siempre: las invitaciones no cambian de aspecto por esta función.
    densidad: densidad(texto(r, "nivel_adorno")),
    historia: "",
    cronograma: lista(r, "hitos_dia")
      .filter((h) => h.actividad)
      .map((h) => ({ hora: h.hora ?? "", actividad: h.actividad ?? "" })),
    regalos: regalosDeRespuestas(r),
    padrinos: lista(r, "personas_especiales")
      .filter((p) => p.nombre)
      .map((p) => ({ rol: p.rol ?? "", nombre: p.nombre ?? "" })),
    notas: [],
    notasEquipo: [],
    mensajeFinal: mensajeFinalPorEvento(tipoEvento),
    hashtag: texto(r, "hashtag"),
    musicaUrl: "",
    rsvp: {
      // A dónde llegan los avisos por WhatsApp: según cómo eligió recibir las confirmaciones (lib/acceso-anfitrion.ts).
      whatsapp: whatsappParaLaInvitacion(confirmaciones, telefonoCliente),
      ...(confirmaciones.canal ? { canal: confirmaciones.canal } : {}),
      fechaLimite: rsvpRaw.fecha_limite ?? "",
      acompanantes: rsvpRaw.acompanantes !== "no",
    },
    efectos: { ...EFECTOS_POR_DEFECTO },
    secciones: {
      historia: false,
      galeria: true,
      cronograma: false,
      regalos: false,
      rsvp: true,
      padrinos: false,
      notas: false,
    },
  };

  // El detalle de la vestimenta (colores sugeridos, el que se evita, una nota).
  const coloresVestimenta = sanearColoresVestimenta(r["vestimenta_colores"]);
  const vestimentaEvitar = texto(r, "vestimenta_evitar");
  const vestimentaNota = texto(r, "vestimenta_nota");
  if (coloresVestimenta.length || vestimentaEvitar || vestimentaNota) {
    datos.dressCodeDetalle = { colores: coloresVestimenta, evitar: vestimentaEvitar, nota: vestimentaNota };
  }

  switch (tipoEvento) {
    case "boda": {
      datos.titulo = texto(r, "nombres_novios") || "Nuestra Boda";
      datos.subtitulo = "Nos casamos";
      datos.fechaEvento = texto(r, "fecha_boda") || datos.fechaEvento;
      datos.horaEvento = texto(r, "hora_ceremonia");
      datos.historia = texto(r, "historia_pareja");
      const ceremonia = texto(r, "lugar_ceremonia");
      const recepcion = texto(r, "lugar_recepcion");
      if (ceremonia) datos.lugares.push(lugarConMapa(r, "Ceremonia", ceremonia, "mapa_ceremonia"));
      if (recepcion && !/mismo lugar/i.test(recepcion)) {
        datos.lugares.push(lugarConMapa(r, "Recepción", recepcion, "mapa_recepcion"));
      }
      break;
    }

    case "xv_anos": {
      datos.titulo = texto(r, "nombre_festejada") || "Mis XV Años";
      datos.subtitulo = "Mis XV años";
      datos.frase = datos.frase || invitan(texto(r, "anfitriones"));
      datos.fechaEvento = texto(r, "fecha_fiesta") || datos.fechaEvento;
      const horaMisa = texto(r, "hora_misa");
      const horaFiesta = texto(r, "hora_fiesta");
      const misa = texto(r, "lugar_misa");
      const fiesta = texto(r, "lugar_fiesta");
      // Con misa y fiesta, cada lugar lleva su hora; con una sola, no hace falta.
      const dos = !!misa && !!fiesta && !esMismoLugar(fiesta);
      if (misa) datos.lugares.push(lugarConMapa(r, dos ? conHora("Misa", horaMisa) : "Ceremonia", misa, "mapa_misa"));
      if (fiesta && !esMismoLugar(fiesta)) {
        datos.lugares.push(lugarConMapa(r, dos ? conHora("La Fiesta", horaFiesta) : "La Fiesta", fiesta, "mapa_fiesta"));
      }
      datos.horaEvento = horaMisa || horaFiesta;
      break;
    }

    case "baby_shower": {
      datos.titulo = texto(r, "nombre_mama") || "Baby Shower";
      const bebe = texto(r, "nombre_bebe");
      const sexo = texto(r, "sexo_bebe");
      datos.subtitulo = bebe
        ? `Esperamos a ${bebe}`
        : sexo === "nina" ? "Esperamos una niña"
        : sexo === "nino" ? "Esperamos un niño"
        : "Estamos esperando un bebé";
      datos.frase = datos.frase || invitan(texto(r, "anfitriones"));
      datos.fechaEvento = texto(r, "fecha_fiesta") || datos.fechaEvento;
      datos.horaEvento = texto(r, "hora_fiesta");
      const lugar = texto(r, "lugar_fiesta");
      if (lugar) datos.lugares.push(lugarConMapa(r, "El Baby Shower", lugar, "mapa_fiesta"));
      break;
    }

    case "bautizo": {
      datos.titulo = texto(r, "nombre_bautizado") || "Su Bautizo";
      datos.subtitulo = "Su bautizo";
      datos.frase = datos.frase || invitan(texto(r, "anfitriones"));
      datos.fechaEvento = texto(r, "fecha_bautizo") || datos.fechaEvento;
      const horaCeremonia = texto(r, "hora_ceremonia");
      const horaCelebracion = texto(r, "hora_celebracion");
      const ceremonia = texto(r, "lugar_ceremonia");
      const celebracion = texto(r, "lugar_celebracion");
      const dos = !!ceremonia && !!celebracion && !esMismoLugar(celebracion);
      if (ceremonia) datos.lugares.push(lugarConMapa(r, dos ? conHora("Ceremonia", horaCeremonia) : "Ceremonia", ceremonia, "mapa_ceremonia"));
      if (celebracion && !esMismoLugar(celebracion)) {
        datos.lugares.push(lugarConMapa(r, dos ? conHora("Celebración", horaCelebracion) : "Celebración", celebracion, "mapa_celebracion"));
      }
      datos.horaEvento = horaCeremonia;
      break;
    }

    case "comunion": {
      datos.titulo = texto(r, "nombre_comulgante") || "Su Primera Comunión";
      datos.subtitulo = "Su primera comunión";
      datos.frase = datos.frase || invitan(texto(r, "anfitriones"));
      datos.fechaEvento = texto(r, "fecha_comunion") || datos.fechaEvento;
      const horaMisa = texto(r, "hora_ceremonia");
      const horaCelebracion = texto(r, "hora_celebracion");
      const misa = texto(r, "lugar_ceremonia");
      const celebracion = texto(r, "lugar_celebracion");
      const dos = !!misa && !!celebracion && !esMismoLugar(celebracion);
      if (misa) datos.lugares.push(lugarConMapa(r, dos ? conHora("Misa", horaMisa) : "Misa", misa, "mapa_ceremonia"));
      if (celebracion && !esMismoLugar(celebracion)) {
        datos.lugares.push(lugarConMapa(r, dos ? conHora("Celebración", horaCelebracion) : "Celebración", celebracion, "mapa_celebracion"));
      }
      datos.horaEvento = horaMisa || horaCelebracion;
      break;
    }

    case "aniversario": {
      datos.titulo = texto(r, "nombres_pareja") || "Nuestro Aniversario";
      datos.subtitulo = subtituloDeAniversario(texto(r, "anios_juntos"));
      datos.frase = datos.frase || invitan(texto(r, "anfitriones"));
      datos.fechaEvento = texto(r, "fecha_aniversario") || datos.fechaEvento;
      const horaCeremonia = texto(r, "hora_ceremonia");
      const horaCelebracion = texto(r, "hora_celebracion");
      const ceremonia = texto(r, "lugar_ceremonia");
      const celebracion = texto(r, "lugar_celebracion");
      const dos = !!ceremonia && !!celebracion && !esMismoLugar(celebracion);
      if (ceremonia) datos.lugares.push(lugarConMapa(r, dos ? conHora("Ceremonia", horaCeremonia) : "Ceremonia", ceremonia, "mapa_ceremonia"));
      if (celebracion && !esMismoLugar(celebracion)) {
        datos.lugares.push(lugarConMapa(r, dos ? conHora("Celebración", horaCelebracion) : "Celebración", celebracion, "mapa_celebracion"));
      }
      datos.horaEvento = horaCeremonia || horaCelebracion;
      break;
    }

    case "graduacion": {
      datos.titulo = texto(r, "nombre_graduado") || "Mi Graduación";
      const titulo = texto(r, "titulo_obtenido");
      const institucion = texto(r, "institucion");
      datos.subtitulo = [titulo, institucion].filter(Boolean).join(" · ") || "Mi graduación";
      datos.frase = datos.frase || invitan(texto(r, "anfitriones"));
      datos.fechaEvento = texto(r, "fecha_graduacion") || datos.fechaEvento;
      const horaCeremonia = texto(r, "hora_ceremonia");
      const horaCelebracion = texto(r, "hora_celebracion");
      const ceremonia = texto(r, "lugar_ceremonia");
      const celebracion = texto(r, "lugar_celebracion");
      const dos = !!ceremonia && !!celebracion && !esMismoLugar(celebracion);
      if (ceremonia) datos.lugares.push(lugarConMapa(r, dos ? conHora("Ceremonia", horaCeremonia) : "Ceremonia", ceremonia, "mapa_ceremonia"));
      if (celebracion && !esMismoLugar(celebracion)) {
        datos.lugares.push(lugarConMapa(r, dos ? conHora("Celebración", horaCelebracion) : "Celebración", celebracion, "mapa_celebracion"));
      }
      datos.horaEvento = horaCeremonia;
      break;
    }

    case "cumpleanos": {
      const nombre = texto(r, "nombre_festejado") || "La Celebración";
      const edad = texto(r, "edad_festejado");
      datos.titulo = nombre;
      datos.subtitulo = edad ? `Mis ${edad} años` : "Mi cumpleaños";
      datos.fechaEvento = texto(r, "fecha_fiesta") || datos.fechaEvento;
      datos.horaEvento = texto(r, "hora_fiesta");
      const lugar = texto(r, "lugar_fiesta");
      if (lugar) datos.lugares.push(lugarConMapa(r, "La Fiesta", lugar, "mapa_fiesta"));
      break;
    }

    case "empresarial": {
      datos.titulo = texto(r, "nombre_evento") || "Evento Corporativo";
      datos.subtitulo = texto(r, "nombre_empresa") || "";
      datos.fechaEvento = texto(r, "fecha_evento_corp") || datos.fechaEvento;
      datos.horaEvento = texto(r, "hora_evento_corp");
      const lugar = texto(r, "lugar_evento_corp");
      if (lugar) datos.lugares.push(lugarConMapa(r, "El Evento", lugar, "mapa_evento_corp"));

      // Los ponentes se convierten en la sección de personas destacadas
      datos.padrinos = lista(r, "lista_ponentes")
        .filter((p) => p.nombre)
        .map((p) => ({ rol: p.cargo ?? "Ponente", nombre: p.nombre ?? "" }));

      break;
    }

    default: {
      datos.titulo = texto(r, "nombre_evento") || "Nuestra Celebración";
      datos.subtitulo = texto(r, "anfitriones") ? `Te invita ${texto(r, "anfitriones")}` : "Estás invitado";
      datos.fechaEvento = texto(r, "fecha_fiesta") || datos.fechaEvento;
      datos.horaEvento = texto(r, "hora_fiesta");
      const lugar = texto(r, "lugar_fiesta");
      if (lugar) datos.lugares.push(lugarConMapa(r, "El Lugar", lugar, "mapa_fiesta"));
    }
  }

  /* ---------- Lo que el equipo tiene que aplicar a mano ----------
     Todo lo que el cliente respondió y el sistema no puede convertir solo
     en invitación queda aquí, a la vista en el editor. Antes varias de
     estas respuestas se recogían y no llegaban a ningún sitio. */

  const anotar = (titulo: string, texto: string) => {
    if (texto.trim()) datos.notasEquipo!.push({ titulo, texto: texto.trim() });
  };

  // Si la paleta pedida no se puede aplicar tal cual, el equipo se entera.
  if (paletaPedida && !paletaAplicable) {
    anotar(
      "Paleta pedida por el cliente",
      `El cliente eligió ${etiquetaPaletaPedida(paletaPedida)}. Se aplicó ` +
        `"${PALETAS[meta.paletaSugerida]?.nombre ?? meta.paletaSugerida}" como base: ` +
        `ajústala en el editor antes de publicar.`
    );
  }

  // Música: el cliente eligió un ambiente y una canción, pero el audio lo
  // sube el equipo. Se deja activado el efecto para que el editor lo pida;
  // el reproductor no aparece en la invitación hasta que haya un enlace.
  const ambiente = texto(r, "ambiente_musical");
  const cancion = texto(r, "cancion_propia");
  if (ambiente || cancion) {
    datos.efectos!.musica = true;
    anotar(
      "Música que pidió el cliente",
      [
        ambiente ? `Ambiente: ${etiquetaAmbienteMusical(ambiente)}.` : "",
        cancion ? `Canción: ${cancion}.` : "",
        "Sube el audio y pega el enlace en «Música de fondo» para activarlo.",
      ]
        .filter(Boolean)
        .join(" ")
    );
  }

  // Referencias de diseño del plan Luxury: es el brief del diseñador.
  anotar("Cómo la imagina el cliente", texto(r, "preferencias_diseno"));

  // No va en la invitación: es el mensaje que el equipo enviará por
  // WhatsApp a quienes confirmen, días antes del evento.
  anotar("Recordatorio para enviar días antes", texto(r, "mensaje_recordatorio"));

  // Dominio propio: lo gestiona el equipo, no el generador.
  anotar("Dominio que pidió el cliente", texto(r, "dominio_deseado"));

  // Datos que el cliente quiere recoger al registrarse (evento corporativo).
  const registro = seleccionMultiple(r, "datos_registro");
  if (registro.length) {
    anotar(
      "Datos a pedir en el registro",
      `${registro.map(etiquetaDatoRegistro).join(", ")}. ` +
        "La confirmación estándar recoge nombre, asistencia y acompañantes."
    );
  }

  // La historia o el mensaje: cada evento la pregunta con su vocabulario.
  if (!datos.historia) {
    datos.historia = IDS_HISTORIA.map((id) => texto(r, id)).find(Boolean) ?? "";
  }

  // Los avisos para los invitados que escribió el cliente.
  const avisos = lista(r, "avisos_invitados")
    .filter((a) => a.titulo || a.texto)
    .map((a) => ({ titulo: a.titulo ?? "", texto: a.texto ?? "" }));
  datos.notas = [...(datos.notas ?? []), ...avisos];

  // Las preguntas extra de la confirmación que marcó el cliente.
  const pedidas = seleccionMultiple(r, "preguntas_rsvp");
  if (pedidas.length) {
    datos.rsvp.preguntas = PREGUNTAS_PREDEFINIDAS.filter((p) => pedidas.includes(p.id)).map((p) => ({
      ...p,
      ...(p.opciones ? { opciones: [...p.opciones] } : {}),
    }));
  }

  // Activar secciones según lo que el cliente completó
  datos.secciones.historia = datos.historia.length > 0;
  datos.secciones.cronograma = datos.cronograma.length > 0;
  datos.secciones.regalos = datos.regalos.length > 0;
  datos.secciones.padrinos = (datos.padrinos?.length ?? 0) > 0;
  datos.secciones.notas = (datos.notas?.length ?? 0) > 0;

  // Y lo que el pedido NO tiene se apaga: un Esencial nace sin confirmación,
  // galería ni sobre; un Popular, sin itinerario ni mesa de regalos. Las
  // cortesías (lo que se le habilitó aparte) se respetan.
  if (pedido) {
    const contrato = contratoDePedido(typeof pedido === "string" ? { plan: pedido } : pedido);
    const cortesias = typeof pedido === "string" ? [] : sanearCortesias(pedido.cortesias);
    return { datos: aplicarSeccionesDelPedido(datos, contrato, cortesias), plantilla };
  }
  return { datos, plantilla };
}

/** Paletas disponibles (reexportadas para el editor). */
export { PALETAS, PALETA_POR_DEFECTO, PLANTILLAS };
