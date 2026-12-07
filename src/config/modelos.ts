import type { DatosInvitacion, FotoInvitacion, Plan, TipoEvento } from "@/lib/tipos";
import { derivarDatosInvitacion, plantillasSugeridasPara } from "@/lib/invitacion";
import { plantillaMeta, PLANTILLAS } from "./plantillas";
import { ORDEN_TIPOS_EVENTO } from "@/lib/planes";
import { buscarEnMaps } from "@/lib/mapa";

/**
 * EL CATÁLOGO PÚBLICO DE MODELOS
 * ===============================
 * Lo que se le manda al cliente para que vea opciones: cada diseño, con los
 * datos de ejemplo de SU tipo de evento, y como se vería con cada plan.
 *
 * Los datos de ejemplo pasan por el MISMO generador que las invitaciones
 * reales (`derivarDatosInvitacion`), a partir de respuestas de formulario
 * inventadas. Así la demo es fiel: lo que enseña es lo que el sistema
 * produce, y si cambia el formulario o el plan, la demo cambia con él.
 *
 * NADA REAL: nombres, lugares y teléfonos son inventados (el teléfono es de
 * la numeración 555, que no existe). Es una página pública.
 */

/* ============================================================
   FOTOS
   ============================================================ */

/**
 * Solo estas fotos pueden salir en una página pública: son las que tienen
 * licencia verificada (Pixabay, uso comercial libre). El resto de public/muestra
 * «no debe usarse en la web pública» (docs/creditos-fotos-muestra.md) y una
 * prueba cuida que esta lista no se salga de lo verificado.
 */
export const FOTOS_PUBLICAS: Record<TipoEvento, string[]> = {
  boda: ["boda-6-sesion", "boda-3-anillos", "boda-4-brindis"],
  xv_anos: ["quince-6-celebracion"],
  cumpleanos: ["quince-6-celebracion"],
  baby_shower: ["baby-3-recien-nacido"],
  bautizo: ["baby-3-recien-nacido"],
  // Sin fotos verificadas de un niño ni de una pareja mayor: el diseño se muestra sin foto.
  comunion: [],
  aniversario: [],
  graduacion: [],
  empresarial: [],
  otro: ["quince-6-celebracion"],
};

/** Boda tiene siete verificadas: cada diseño toma un set distinto, para que no se vean clónicos. */
const FOTOS_BODA_POR_PLANTILLA: Record<string, string[]> = {
  botanica: ["boda-5-ramo", "boda-2-preboda", "boda-7-ceremonia"],
  tropical: ["boda-1-novios", "boda-4-brindis", "boda-5-ramo"],
  arco: ["boda-7-ceremonia", "boda-1-novios", "boda-3-anillos"],
  celestial: ["boda-2-preboda", "boda-6-sesion", "boda-4-brindis"],
  boho: ["boda-1-novios", "boda-5-ramo", "boda-2-preboda"],
  jardin: ["boda-7-ceremonia", "boda-5-ramo", "boda-6-sesion"],
};

export function fotosDeModelo(tipo: TipoEvento, plantillaId?: string): FotoInvitacion[] {
  const nombres =
    tipo === "boda" && plantillaId && FOTOS_BODA_POR_PLANTILLA[plantillaId]
      ? FOTOS_BODA_POR_PLANTILLA[plantillaId]
      : FOTOS_PUBLICAS[tipo];
  return nombres.map((nombre) => ({ nombre: `${nombre}.webp`, url: `/muestra/${nombre}.webp` }));
}

/** Todos los nombres de foto que el catálogo público puede llegar a usar. */
export function fotosPublicasUsadas(): string[] {
  return [...new Set([...Object.values(FOTOS_PUBLICAS).flat(), ...Object.values(FOTOS_BODA_POR_PLANTILLA).flat()])];
}

/* ============================================================
   RESPUESTAS DE EJEMPLO, POR EVENTO
   ============================================================ */

const TELEFONO_FICTICIO = "18095550100";

function fechaEn(dias: number, hoy: Date): string {
  const d = new Date(hoy.getTime() + dias * 86_400_000);
  return d.toISOString().slice(0, 10);
}

/** Respuestas inventadas, completas: así la demo enseña TODAS las secciones que el plan permita. */
export function respuestasDemo(tipo: TipoEvento, hoy: Date): Record<string, unknown> {
  const evento = fechaEn(150, hoy);
  const limite = fechaEn(120, hoy);
  const rsvp = { config_rsvp: { fecha_limite: limite, acompanantes: "si" }, preguntas_rsvp: ["menu", "alergias"] };
  const regalos = [
    { titulo: "Cuenta Banreservas", detalle: "9600000000 · Camila Rodríguez" },
    { titulo: "", detalle: "https://www.ejemplo.com/lista-de-regalos" },
  ];

  switch (tipo) {
    case "boda":
      return {
        nombres_novios: "Camila & Lucas", fecha_boda: evento, hora_ceremonia: "16:30",
        lugar_ceremonia: "Iglesia San Estanislao, Altos de Chavón, La Romana", mapa_ceremonia: buscarEnMaps("Iglesia San Estanislao, Altos de Chavón, La Romana"),
        lugar_recepcion: "Anfiteatro Altos de Chavón, La Romana", mapa_recepcion: buscarEnMaps("Anfiteatro Altos de Chavón, La Romana"), dress_code: "formal", estilo_diseno: "clasico_elegante",
        vestimenta_colores: ["#C9A24A", "#1F2F54", "#8FA58A", "#F2D4D7"], vestimenta_evitar: "blanco y marfil",
        frase_portada: "Y así, sin darnos cuenta, nos elegimos para siempre",
        historia_pareja: "Nos conocimos una tarde de abril en Santo Domingo, cuando el destino nos sentó en la misma mesa de un café que ninguno de los dos solía visitar.\n\nSiete años y un sinfín de viajes después, dijimos que sí para toda la vida.",
        personas_especiales: [
          { rol: "Padrinos de anillos", nombre: "Carmen & José Rodríguez" },
          { rol: "Madrina de honor", nombre: "Valeria Herrera" },
        ],
        hashtag: "#CamilaYLucas",
        regalos_formas: ["lista", "cuenta"],
        mesa_regalos: [{ titulo: "", detalle: "https://www.ejemplo.com/lista-de-regalos" }],
        cuentas_regalos: [{ banco: "Banreservas", tipo: "Ahorros", numero: "9600000000", titular: "Camila Rodríguez" }],
        hitos_dia: [
          { hora: "16:30", actividad: "Ceremonia religiosa" }, { hora: "18:00", actividad: "Cóctel de bienvenida" },
          { hora: "20:00", actividad: "Cena y brindis" }, { hora: "22:00", actividad: "Primer baile" },
        ],
        avisos_invitados: [{ titulo: "Parqueo", texto: "Valet parking disponible sin costo en la entrada principal." }],
        ...rsvp,
      };
    case "xv_anos":
      return {
        nombre_festejada: "Valeria Sofía", anfitriones: "Sus padres, Ana y Luis", fecha_fiesta: evento,
        hora_misa: "16:00", lugar_misa: "Parroquia Santa Teresita, Santo Domingo", mapa_misa: buscarEnMaps("Parroquia Santa Teresita, Santo Domingo"), hora_fiesta: "19:00",
        lugar_fiesta: "Salón Los Jardines, Santo Domingo", mapa_fiesta: buscarEnMaps("Salón Los Jardines, Santo Domingo"), tema_fiesta: "quince_princesa", dress_code: "formal",
        frase_portada: "Quince años, un sueño que se hace realidad",
        historia_festejada: "Hoy cumplo quince años y quiero compartir este momento con quienes me han acompañado en cada paso. Gracias por ser parte de mi historia.",
        personas_especiales: [
          { rol: "Chambelán de honor", nombre: "Sebastián Peña" }, { rol: "Damas de compañía", nombre: "Ana, Lucía y Paola" },
        ],
        hashtag: "#ValeriaXV", mesa_regalos: regalos,
        hitos_dia: [
          { hora: "16:00", actividad: "Misa" }, { hora: "19:00", actividad: "Entrada y vals" },
          { hora: "20:30", actividad: "Cena" }, { hora: "22:00", actividad: "Baile" },
        ],
        avisos_invitados: [{ titulo: "Vestimenta", texto: "La corte de honor debe llegar a las 5:00 PM." }],
        ...rsvp,
      };
    case "cumpleanos":
      return {
        nombre_festejado: "Andrés Felipe", edad_festejado: "30", fecha_fiesta: evento, hora_fiesta: "20:00",
        lugar_fiesta: "Terraza Naco, Santo Domingo", mapa_fiesta: buscarEnMaps("Terraza Naco, Santo Domingo"), tema_fiesta: "elegante_gala", dress_code: "semiformal",
        mensaje_festejado: "Este año quiero celebrar rodeado de las personas que más quiero. ¡No faltes!",
        personas_especiales: [{ rol: "Organiza", nombre: "Familia Pérez" }], hashtag: "#Andres30",
        mesa_regalos: regalos,
        hitos_dia: [
          { hora: "20:00", actividad: "Llegada y cóctel" }, { hora: "21:00", actividad: "Cena" }, { hora: "22:30", actividad: "Brindis y pastel" },
        ],
        avisos_invitados: [{ titulo: "Solo adultos", texto: "Una noche pensada para adultos." }],
        ...rsvp,
      };
    case "baby_shower":
      return {
        nombre_mama: "Camila y Lucas", nombre_bebe: "Mateo", sexo_bebe: "nino", anfitriones: "Sus amigas y su familia",
        fecha_fiesta: evento, hora_fiesta: "15:00", lugar_fiesta: "Terraza del Club Naco, Santo Domingo", mapa_fiesta: buscarEnMaps("Terraza del Club Naco, Santo Domingo"),
        tema_fiesta: "tierno", dress_code: "tematico", frase_portada: "Pequeños pies, grandes sueños",
        mensaje_papas: "Estamos felices de compartir que nuestra familia crece. Queremos celebrarlo contigo.",
        personas_especiales: [{ rol: "Madrina del bebé", nombre: "Ana Rodríguez" }], hashtag: "#BienvenidoMateo",
        mesa_regalos: [{ titulo: "", detalle: "https://www.ejemplo.com/lista-de-regalos" }],
        hitos_dia: [
          { hora: "15:00", actividad: "Recibimiento" }, { hora: "15:30", actividad: "Juegos" }, { hora: "17:00", actividad: "Apertura de regalos" },
        ],
        avisos_invitados: [{ titulo: "Qué llevar", texto: "Pañales talla 1 y 2 son bienvenidos." }],
        ...rsvp,
      };
    case "bautizo":
      return {
        nombre_bautizado: "Sofía Valentina", anfitriones: "Sus papás, Ana y Luis", fecha_bautizo: evento,
        hora_ceremonia: "11:00", lugar_ceremonia: "Catedral Primada de América, Zona Colonial", mapa_ceremonia: buscarEnMaps("Catedral Primada de América, Zona Colonial"),
        hora_celebracion: "13:00", lugar_celebracion: "Salón de la familia, Los Prados", mapa_celebracion: buscarEnMaps("Salón de la familia, Los Prados"), tema_fiesta: "tierno",
        dress_code: "semiformal", frase_portada: "Hoy recibe la luz de Cristo",
        mensaje_papas: "Hoy bautizamos a nuestra hija y queremos compartir este día tan especial contigo.",
        personas_especiales: [{ rol: "Padrino", nombre: "Luis Herrera" }, { rol: "Madrina", nombre: "Carmen Rodríguez" }],
        hashtag: "#BautizoDeSofia", mesa_regalos: regalos,
        hitos_dia: [
          { hora: "11:00", actividad: "Ceremonia" }, { hora: "13:00", actividad: "Almuerzo" }, { hora: "14:30", actividad: "Pastel y brindis" },
        ],
        avisos_invitados: [{ titulo: "Niños", texto: "Habrá un espacio de juegos para los más pequeños." }],
        ...rsvp,
      };
    case "comunion":
      return {
        nombre_comulgante: "Mateo Andrés", anfitriones: "Sus papás, Ana y Luis", fecha_comunion: evento,
        hora_ceremonia: "10:00", lugar_ceremonia: "Parroquia Santa Teresita, Santo Domingo", mapa_ceremonia: buscarEnMaps("Parroquia Santa Teresita, Santo Domingo"),
        hora_celebracion: "12:30", lugar_celebracion: "Salón de la familia, Los Prados", mapa_celebracion: buscarEnMaps("Salón de la familia, Los Prados"), tema_fiesta: "tierno",
        dress_code: "semiformal", frase_portada: "Hoy Jesús viene a mi corazón por primera vez",
        mensaje_papas: "Hoy nuestro hijo recibe por primera vez a Jesús y queremos compartir este día tan especial contigo.",
        personas_especiales: [{ rol: "Padrino de comunión", nombre: "Luis Herrera" }, { rol: "Catequista", nombre: "Carmen Rodríguez" }],
        hashtag: "#ComunionDeMateo", mesa_regalos: regalos,
        hitos_dia: [
          { hora: "10:00", actividad: "Misa de primera comunión" }, { hora: "12:30", actividad: "Almuerzo" }, { hora: "14:00", actividad: "Pastel y brindis" },
        ],
        avisos_invitados: [{ titulo: "Niños", texto: "Habrá un espacio de juegos para los más pequeños." }],
        ...rsvp,
      };
    case "aniversario":
      return {
        nombres_pareja: "Carmen & José", anios_juntos: "25", anfitriones: "Sus hijos, Ana y Luis", fecha_aniversario: evento,
        hora_ceremonia: "17:00", lugar_ceremonia: "Iglesia San Estanislao, Altos de Chavón, La Romana", mapa_ceremonia: buscarEnMaps("Iglesia San Estanislao, Altos de Chavón, La Romana"),
        hora_celebracion: "19:00", lugar_celebracion: "Salón Los Almendros, Casa de Campo, La Romana", mapa_celebracion: buscarEnMaps("Salón Los Almendros, Casa de Campo, La Romana"),
        tema_fiesta: "clasico_elegante", dress_code: "formal", frase_portada: "Y seguimos eligiéndonos cada día",
        historia_pareja: "Nos conocimos hace más de veinticinco años y desde entonces cada día ha sido una razón para elegirnos de nuevo. Queremos celebrarlo con quienes nos han acompañado en el camino.",
        personas_especiales: [{ rol: "Hijos", nombre: "Ana y Luis Herrera" }], hashtag: "#CarmenYJose25",
        mesa_regalos: regalos,
        hitos_dia: [
          { hora: "17:00", actividad: "Renovación de votos" }, { hora: "19:00", actividad: "Cena" }, { hora: "21:00", actividad: "Brindis y vals" },
        ],
        avisos_invitados: [{ titulo: "Parqueo", texto: "Hay parqueo gratuito frente al salón." }],
        ...rsvp,
      };
    case "graduacion":
      return {
        nombre_graduado: "Dra. Camila Rodríguez", titulo_obtenido: "Licenciatura en Medicina", institucion: "Universidad de Ejemplo",
        anfitriones: "Su familia", fecha_graduacion: evento, hora_ceremonia: "10:00",
        lugar_ceremonia: "Teatro Nacional Eduardo Brito, Santo Domingo", mapa_ceremonia: buscarEnMaps("Teatro Nacional Eduardo Brito, Santo Domingo"), hora_celebracion: "13:00",
        lugar_celebracion: "Restaurante Mesón de la Cava, Santo Domingo", mapa_celebracion: buscarEnMaps("Restaurante Mesón de la Cava, Santo Domingo"), tema_fiesta: "elegante", dress_code: "formal",
        frase_portada: "Lo logramos",
        trayectoria_graduado: "Llegar hasta aquí no fue fácil, y por eso quiero agradecer a quienes estuvieron conmigo en cada madrugada de estudio.",
        personas_especiales: [{ rol: "Mentora", nombre: "Dra. Marta Gómez" }], hashtag: "#CamilaGraduada",
        mesa_regalos: regalos,
        hitos_dia: [
          { hora: "10:00", actividad: "Ceremonia de graduación" }, { hora: "13:00", actividad: "Almuerzo" }, { hora: "15:00", actividad: "Brindis" },
        ],
        avisos_invitados: [{ titulo: "Entradas", texto: "Cada graduado tiene 4 entradas. Confirma para reservar la tuya." }],
        ...rsvp,
      };
    case "empresarial":
      return {
        nombre_empresa: "Empresa de Ejemplo", nombre_evento: "Gala de Innovación", tipo_evento_corp: "gala",
        fecha_evento_corp: evento, hora_evento_corp: "19:00",
        lugar_evento_corp: "Hotel El Embajador, Salón Embassy — Av. Sarasota #65. Parqueo con valet incluido.", mapa_evento_corp: buscarEnMaps("Hotel El Embajador, Salón Embassy — Av. Sarasota #65. Parqueo con valet incluido."),
        sobre_el_evento: "Una noche para celebrar lo logrado este año y brindar por lo que viene.",
        lista_ponentes: [
          { nombre: "Ing. María Gómez", cargo: "Directora general" }, { nombre: "Dr. Rafael Núñez", cargo: "Conferencista invitado" },
        ],
        hashtag: "#GalaInnovacion", mesa_regalos: [],
        hitos_dia: [
          { hora: "19:00", actividad: "Registro y bienvenida" }, { hora: "20:00", actividad: "Apertura" }, { hora: "21:00", actividad: "Cena" },
        ],
        avisos_invitados: [{ titulo: "Parqueo", texto: "Parqueo con valet incluido en la entrada del hotel." }],
        datos_registro: ["nombre", "empresa", "cargo"],
        ...rsvp,
      };
    case "otro":
      return {
        nombre_evento: "Aniversario de Rosa y Pedro", anfitriones: "Sus hijos", fecha_fiesta: evento, hora_fiesta: "19:00",
        lugar_fiesta: "Casa Familiar, Santiago", mapa_fiesta: buscarEnMaps("Casa Familiar, Santiago"), estilo_diseno: "elegante", dress_code: "semiformal",
        mensaje_anfitrion: "Queremos compartir con ustedes cuarenta años de una historia de amor.",
        personas_especiales: [{ rol: "Homenajeados", nombre: "Rosa y Pedro" }], hashtag: "#RosaYPedro40",
        mesa_regalos: regalos,
        hitos_dia: [{ hora: "19:00", actividad: "Recibimiento" }, { hora: "20:00", actividad: "Brindis" }, { hora: "21:00", actividad: "Cena" }],
        avisos_invitados: [{ titulo: "Parqueo", texto: "Hay parqueo gratuito frente al local." }],
        ...rsvp,
      };
  }
}

/* ============================================================
   LA DEMO
   ============================================================ */

/**
 * La invitación de ejemplo de un diseño, para un tipo de evento y un plan.
 * Con el plan elegido, las secciones salen como saldrían de verdad: un
 * Esencial sin confirmación ni galería; un Popular sin itinerario…
 */
export function datosDeModelo(
  tipo: TipoEvento,
  plantillaId: string,
  plan: Plan,
  hoy: Date = new Date()
): DatosInvitacion {
  const meta = plantillaMeta(plantillaId);
  const { datos } = derivarDatosInvitacion(tipo, respuestasDemo(tipo, hoy), TELEFONO_FICTICIO, null, { plan });
  return {
    ...datos,
    paleta: meta.paletaSugerida,
    tipografia: meta.tipografiaSugerida,
    // Sin música ni video: no hay archivos reales que enseñar.
    efectos: { ...(datos.efectos ?? { sobre: true, textura: true, musica: false, videoPortada: false }), musica: false, videoPortada: false },
  };
}

/* ============================================================
   LO QUE EL CATÁLOGO ENSEÑA
   ============================================================ */

export function esTipoDeEvento(valor: string | undefined): valor is TipoEvento {
  return !!valor && (ORDEN_TIPOS_EVENTO as string[]).includes(valor);
}

/** Los diseños que mejor van con un tipo de evento, en orden de recomendación. */
export function modelosParaEvento(tipo: TipoEvento) {
  return plantillasSugeridasPara(tipo)
    .map((id) => PLANTILLAS.find((p) => p.id === id))
    .filter((p): p is (typeof PLANTILLAS)[number] => !!p);
}
