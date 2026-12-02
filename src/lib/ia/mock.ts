import { semillaDeBrief } from "./brief";
import type {
  BriefCreativo, ConceptoCreativo, ProveedorCreativo, ResultadoGeneracion,
} from "./tipos";
import type { TipoEvento } from "../tipos";

/**
 * EL PROVEEDOR MOCK — el pipeline completo sin gastar un token
 * =============================================================
 * Propone tres conceptos de verdad usables, compuestos con el catálogo
 * real del sistema de diseño. Existe por tres razones:
 *
 *  1. El equipo usa el flujo HOY, sin clave de API ni coste.
 *  2. Las pruebas ejercitan todo el pipeline (brief → conceptos →
 *     validación → aplicar) sin red.
 *  3. Cuando se conecte el proveedor real, todo lo demás ya está rodado:
 *     solo cambia quién propone.
 *
 * Es determinista: mismo brief + mismo intento = mismos conceptos
 * (semilla FNV, sin Math.random). "Regenerar" sube el intento y rota las
 * combinaciones. Cada tanda trae tres ARQUETIPOS distintos a propósito —
 * seguro / distintivo / editorial — como pide el flujo creativo: que
 * elegir sea elegir.
 *
 * Lo que el mock NUNCA hace: inventar la historia de la pareja, tocar
 * fechas o lugares, o proponer algo fuera del catálogo.
 */

interface Arquetipo {
  nombre: string;
  idea: string;
  /** Combinaciones plantilla/paleta/tipografía coherentes con el arquetipo. */
  combos: { plantilla: string; paleta: string; tipografia: string }[];
  densidad: "sobrio" | "equilibrado" | "extravagante";
  riesgo?: string;
}

/** Tres arquetipos por tipo de evento, con combos del catálogo real. */
const ARQUETIPOS: Record<TipoEvento, [Arquetipo, Arquetipo, Arquetipo]> = {
  boda: [
    {
      nombre: "Gala clásica",
      idea: "Lo ceremonioso de siempre, hecho con oficio: serif romana, dorados medidos y aire solemne. Fácil de aprobar y difícil de envejecer.",
      combos: [
        { plantilla: "editorial", paleta: "dorado_negro", tipografia: "clasica_real" },
        { plantilla: "barroco", paleta: "marfil_oro", tipografia: "editorial" },
        { plantilla: "arco", paleta: "champan_perla", tipografia: "clasica_real" },
      ],
      densidad: "equilibrado",
    },
    {
      nombre: "Jardín romántico",
      idea: "Verdes profundos y flores discretas: la boda contada como un paseo de noche por un jardín. Cálida sin ser cursi.",
      combos: [
        { plantilla: "jardin", paleta: "bosque_crema", tipografia: "romantica" },
        { plantilla: "botanica", paleta: "blanco_verde", tipografia: "delicada" },
        { plantilla: "acuarela", paleta: "rosa_dorado", tipografia: "romantica" },
      ],
      densidad: "extravagante",
      riesgo: "Pide fotos con naturaleza; con fotos de estudio pierde parte del encanto.",
    },
    {
      nombre: "Editorial moderna",
      idea: "Composición de revista: mucho aire, tipografía protagonista y las fotos mandando. Para parejas que quieren menos adorno y más presencia.",
      combos: [
        { plantilla: "moderna", paleta: "blanco_negro", tipografia: "moderna" },
        { plantilla: "cinema", paleta: "grafito_plata", tipografia: "cinema" },
        { plantilla: "editorial", paleta: "onix_oro_rosa", tipografia: "editorial" },
      ],
      densidad: "sobrio",
      riesgo: "El minimalismo delata las fotos flojas: funciona mejor con buena fotografía.",
    },
  ],
  cumpleanos: [
    {
      nombre: "Celebración luminosa",
      idea: "Colores cálidos y ritmo alegre sin perder elegancia: una fiesta que se ve fiesta desde la portada.",
      combos: [
        { plantilla: "tropical", paleta: "coral_palma", tipografia: "calida" },
        { plantilla: "acuarela", paleta: "durazno_crema", tipografia: "delicada" },
        { plantilla: "boho", paleta: "terracota", tipografia: "boho" },
      ],
      densidad: "equilibrado",
    },
    {
      nombre: "Noche celestial",
      idea: "Azules de noche y destellos: pensada para quinceañeras y cumpleaños que quieren su momento de cielo.",
      combos: [
        { plantilla: "celestial", paleta: "azul_plata", tipografia: "celeste" },
        { plantilla: "celestial", paleta: "lavanda_perla", tipografia: "delicada" },
        { plantilla: "deco", paleta: "azul_rey_oro", tipografia: "deco" },
      ],
      densidad: "extravagante",
    },
    {
      nombre: "Fiesta de autor",
      idea: "Estética de cartel de cine: tipografía fuerte y paleta contenida. Para quien quiere una invitación que no parezca de plantilla.",
      combos: [
        { plantilla: "cinema", paleta: "cobre_noche", tipografia: "cinema" },
        { plantilla: "moderna", paleta: "vino_nude", tipografia: "moderna" },
        { plantilla: "deco", paleta: "dorado_negro", tipografia: "deco" },
      ],
      densidad: "sobrio",
    },
  ],
  xv_anos: [
    {
      nombre: "Princesa de gala",
      idea: "El vals, la corte y el vestido contados con ceremonia: dorados suaves y mucha filigrana. Lo que se espera de unos XV, bien hecho.",
      combos: [
        { plantilla: "barroco", paleta: "rosa_dorado", tipografia: "clasica_real" },
        { plantilla: "celestial", paleta: "azul_rey_oro", tipografia: "celeste" },
        { plantilla: "editorial", paleta: "champan_perla", tipografia: "romantica" },
      ],
      densidad: "extravagante",
      riesgo: "Con mucho ornamento, los nombres largos necesitan revisión del equipo.",
    },
    {
      nombre: "Jardín de quince",
      idea: "Flores, follaje y tonos pastel: unos XV delicados y fotogénicos, sin perder la fiesta.",
      combos: [
        { plantilla: "jardin", paleta: "lavanda_perla", tipografia: "romantica" },
        { plantilla: "acuarela", paleta: "malva_perla", tipografia: "delicada" },
        { plantilla: "botanica", paleta: "blanco_verde", tipografia: "romantica" },
      ],
      densidad: "equilibrado",
    },
    {
      nombre: "Quince moderna",
      idea: "Menos corona y más estilo: tipografía grande, color de joya y aire de revista para una quinceañera que se sale del molde.",
      combos: [
        { plantilla: "deco", paleta: "esmeralda_oro", tipografia: "deco" },
        { plantilla: "cinema", paleta: "onix_oro_rosa", tipografia: "cinema" },
        { plantilla: "moderna", paleta: "lila_dorado", tipografia: "moderna" },
      ],
      densidad: "sobrio",
      riesgo: "Pide buenas fotos de ella: la composición las pone al frente.",
    },
  ],
  baby_shower: [
    {
      nombre: "Dulce espera",
      idea: "Aguadas suaves y colores empolvados: la ternura de esperar un bebé, sin cursilería.",
      combos: [
        { plantilla: "acuarela", paleta: "durazno_crema", tipografia: "romantica" },
        { plantilla: "arco", paleta: "celeste_nube", tipografia: "delicada" },
        { plantilla: "acuarela", paleta: "menta_blanco", tipografia: "delicada" },
      ],
      densidad: "equilibrado",
    },
    {
      nombre: "Jardín para el bebé",
      idea: "Hojas y ramas que enmarcan la noticia: fresco, natural y luminoso.",
      combos: [
        { plantilla: "botanica", paleta: "blanco_verde", tipografia: "romantica" },
        { plantilla: "jardin", paleta: "menta_blanco", tipografia: "delicada" },
        { plantilla: "boho", paleta: "mostaza_tierra", tipografia: "boho" },
      ],
      densidad: "equilibrado",
    },
    {
      nombre: "Moderno y sereno",
      idea: "Pocos elementos, mucho aire: para papás que prefieren lo minimalista.",
      combos: [
        { plantilla: "moderna", paleta: "celeste_nube", tipografia: "moderna" },
        { plantilla: "arco", paleta: "champan_perla", tipografia: "delicada" },
        { plantilla: "moderna", paleta: "durazno_crema", tipografia: "moderna" },
      ],
      densidad: "sobrio",
    },
  ],
  bautizo: [
    {
      nombre: "Luz y sencillez",
      idea: "Blancos, marfiles y un toque de oro: la solemnidad de un bautizo, con calidez.",
      combos: [
        { plantilla: "editorial", paleta: "marfil_oro", tipografia: "clasica_real" },
        { plantilla: "arco", paleta: "champan_perla", tipografia: "delicada" },
        { plantilla: "celestial", paleta: "azul_plata", tipografia: "celeste" },
      ],
      densidad: "sobrio",
    },
    {
      nombre: "Ternura floral",
      idea: "Flores discretas y pasteles: tierno para quien se bautiza y elegante para los invitados.",
      combos: [
        { plantilla: "acuarela", paleta: "lavanda_perla", tipografia: "romantica" },
        { plantilla: "jardin", paleta: "blanco_verde", tipografia: "romantica" },
        { plantilla: "botanica", paleta: "durazno_crema", tipografia: "delicada" },
      ],
      densidad: "equilibrado",
    },
    {
      nombre: "Cielo y estrellas",
      idea: "Azules serenos y puntos de luz: la ceremonia contada como una bendición.",
      combos: [
        { plantilla: "celestial", paleta: "celeste_nube", tipografia: "celeste" },
        { plantilla: "celestial", paleta: "azul_rey_oro", tipografia: "celeste" },
        { plantilla: "moderna", paleta: "azul_plata", tipografia: "moderna" },
      ],
      densidad: "equilibrado",
    },
  ],
  comunion: [
    {
      nombre: "Luz y sencillez",
      idea: "Blancos, marfiles y un toque de oro: la solemnidad de la primera comunión, con calidez.",
      combos: [
        { plantilla: "editorial", paleta: "marfil_oro", tipografia: "clasica_real" },
        { plantilla: "arco", paleta: "champan_perla", tipografia: "delicada" },
        { plantilla: "celestial", paleta: "azul_plata", tipografia: "celeste" },
      ],
      densidad: "sobrio",
    },
    {
      nombre: "Ternura floral",
      idea: "Flores discretas y pasteles: tierno para quien comulga y elegante para los invitados.",
      combos: [
        { plantilla: "acuarela", paleta: "lavanda_perla", tipografia: "romantica" },
        { plantilla: "jardin", paleta: "blanco_verde", tipografia: "romantica" },
        { plantilla: "botanica", paleta: "durazno_crema", tipografia: "delicada" },
      ],
      densidad: "equilibrado",
    },
    {
      nombre: "Cielo y estrellas",
      idea: "Azules serenos y puntos de luz: la ceremonia contada como una bendición.",
      combos: [
        { plantilla: "celestial", paleta: "celeste_nube", tipografia: "celeste" },
        { plantilla: "celestial", paleta: "azul_rey_oro", tipografia: "celeste" },
        { plantilla: "moderna", paleta: "azul_plata", tipografia: "moderna" },
      ],
      densidad: "equilibrado",
    },
  ],
  aniversario: [
    {
      nombre: "Bodas de oro",
      idea: "Dorados medidos sobre fondo oscuro y serif romana: la solemnidad de los años cumplidos, hecha con oficio.",
      combos: [
        { plantilla: "editorial", paleta: "dorado_negro", tipografia: "clasica_real" },
        { plantilla: "barroco", paleta: "marfil_oro", tipografia: "editorial" },
        { plantilla: "arco", paleta: "champan_perla", tipografia: "clasica_real" },
      ],
      densidad: "equilibrado",
    },
    {
      nombre: "Jardín de siempre",
      idea: "Verdes y flores discretas: la historia de la pareja contada como un paseo por el jardín que cuidaron.",
      combos: [
        { plantilla: "jardin", paleta: "bosque_crema", tipografia: "romantica" },
        { plantilla: "botanica", paleta: "blanco_verde", tipografia: "delicada" },
        { plantilla: "acuarela", paleta: "rosa_dorado", tipografia: "romantica" },
      ],
      densidad: "extravagante",
      riesgo: "Pide fotos con naturaleza; con fotos de estudio pierde parte del encanto.",
    },
    {
      nombre: "Moderno y sereno",
      idea: "Líneas limpias y tipografía protagonista: celebrar los años sin nostalgia de más.",
      combos: [
        { plantilla: "moderna", paleta: "blanco_negro", tipografia: "moderna" },
        { plantilla: "editorial", paleta: "azul_plata", tipografia: "editorial" },
        { plantilla: "arco", paleta: "durazno_crema", tipografia: "delicada" },
      ],
      densidad: "sobrio",
    },
  ],
  graduacion: [
    {
      nombre: "Gala académica",
      idea: "Solemne y con presencia: serif clásica y dorados medidos para celebrar el título como se merece.",
      combos: [
        { plantilla: "editorial", paleta: "dorado_negro", tipografia: "clasica_real" },
        { plantilla: "barroco", paleta: "borgona_rosa", tipografia: "editorial" },
        { plantilla: "deco", paleta: "azul_rey_oro", tipografia: "deco" },
      ],
      densidad: "equilibrado",
    },
    {
      nombre: "Lo logramos",
      idea: "Energía y color: para una graduación que se celebra con baile, no solo con toga.",
      combos: [
        { plantilla: "cinema", paleta: "grafito_plata", tipografia: "cinema" },
        { plantilla: "deco", paleta: "esmeralda_oro", tipografia: "deco" },
        { plantilla: "boho", paleta: "mostaza_tierra", tipografia: "boho" },
      ],
      densidad: "equilibrado",
      riesgo: "Confírmalo con los colores de la universidad si los quieren presentes.",
    },
    {
      nombre: "Editorial moderna",
      idea: "Tipografía al frente y fotos mandando: sobria, actual y sin adornos de más.",
      combos: [
        { plantilla: "moderna", paleta: "blanco_negro", tipografia: "moderna" },
        { plantilla: "cinema", paleta: "cobre_noche", tipografia: "cinema" },
        { plantilla: "arco", paleta: "azul_plata", tipografia: "delicada" },
      ],
      densidad: "sobrio",
    },
  ],
  empresarial: [
    {
      nombre: "Corporativa impecable",
      idea: "Sobria, legible y directa: la información primero, con un acento de color que respeta la marca.",
      combos: [
        { plantilla: "moderna", paleta: "grafito_plata", tipografia: "moderna" },
        { plantilla: "editorial", paleta: "blanco_negro", tipografia: "editorial" },
        { plantilla: "moderna", paleta: "azul_plata", tipografia: "moderna" },
      ],
      densidad: "sobrio",
    },
    {
      nombre: "Gala de empresa",
      idea: "Para el aniversario o la premiación: el tono formal de una boda de gala puesto al servicio de la marca.",
      combos: [
        { plantilla: "deco", paleta: "dorado_negro", tipografia: "deco" },
        { plantilla: "editorial", paleta: "champan_perla", tipografia: "clasica_real" },
        { plantilla: "cinema", paleta: "cobre_noche", tipografia: "cinema" },
      ],
      densidad: "equilibrado",
    },
    {
      nombre: "Lanzamiento fresco",
      idea: "Más color y menos corbata: para eventos de producto o equipos jóvenes que no quieren verse acartonados.",
      combos: [
        { plantilla: "tropical", paleta: "turquesa_arena", tipografia: "calida" },
        { plantilla: "arco", paleta: "menta_blanco", tipografia: "delicada" },
        { plantilla: "boho", paleta: "mostaza_tierra", tipografia: "boho" },
      ],
      densidad: "equilibrado",
      riesgo: "Confírmalo contra el manual de marca del cliente antes de enseñarlo.",
    },
  ],
  otro: [
    {
      nombre: "Elegante versátil",
      idea: "La apuesta segura para cualquier celebración: clásica, cálida y sin estridencias.",
      combos: [
        { plantilla: "editorial", paleta: "marfil_oro", tipografia: "editorial" },
        { plantilla: "arco", paleta: "champan_perla", tipografia: "clasica_real" },
        { plantilla: "acuarela", paleta: "celeste_nube", tipografia: "delicada" },
      ],
      densidad: "equilibrado",
    },
    {
      nombre: "Natural y cercana",
      idea: "Tonos de tierra y ornamento suave: una celebración que se siente hecha a mano.",
      combos: [
        { plantilla: "boho", paleta: "terracota", tipografia: "boho" },
        { plantilla: "botanica", paleta: "bosque_crema", tipografia: "romantica" },
        { plantilla: "jardin", paleta: "blanco_verde", tipografia: "delicada" },
      ],
      densidad: "equilibrado",
    },
    {
      nombre: "Moderna con carácter",
      idea: "Tipografía al frente y paleta contenida: para eventos que quieren distinguirse sin decorarse.",
      combos: [
        { plantilla: "moderna", paleta: "blanco_negro", tipografia: "moderna" },
        { plantilla: "cinema", paleta: "grafito_plata", tipografia: "cinema" },
        { plantilla: "deco", paleta: "lila_dorado", tipografia: "deco" },
      ],
      densidad: "sobrio",
    },
  ],
};

/** Copy corto por tipo de evento. Poético y genérico a propósito: cero hechos. */
const COPY: Record<TipoEvento, { subtitulo: string; frase: string; mensajeFinal: string }[]> = {
  boda: [
    {
      subtitulo: "¡Nos casamos!",
      frase: "Y así, sin darnos cuenta, nos elegimos para siempre.",
      mensajeFinal: "Gracias por ser parte de nuestra historia.",
    },
    {
      subtitulo: "Vamos a celebrar el amor",
      frase: "Dos caminos que se encuentran y deciden no separarse más.",
      mensajeFinal: "Tu compañía es el mejor regalo.",
    },
    {
      subtitulo: "El comienzo de todo",
      frase: "Lo mejor que nos ha pasado merece celebrarse contigo.",
      mensajeFinal: "Nos vemos en el día más feliz de nuestras vidas.",
    },
  ],
  cumpleanos: [
    {
      subtitulo: "¡Estás invitado a celebrar!",
      frase: "Una vuelta más al sol merece buena música y mejor compañía.",
      mensajeFinal: "Gracias por celebrar conmigo.",
    },
    {
      subtitulo: "Una noche para brillar",
      frase: "Hay fechas que se cumplen y fechas que se celebran en grande.",
      mensajeFinal: "Te espero para hacer de esta noche un recuerdo.",
    },
    {
      subtitulo: "Que empiece la fiesta",
      frase: "Los años se cuentan mejor entre amigos.",
      mensajeFinal: "Tu presencia es el mejor regalo.",
    },
  ],
  xv_anos: [
    {
      subtitulo: "Mis XV años",
      frase: "Hoy dejo de ser niña para empezar a escribir mi historia.",
      mensajeFinal: "Gracias por acompañarme en un día tan especial.",
    },
    {
      subtitulo: "Una noche para soñar",
      frase: "Quince años, un sueño que se hace realidad.",
      mensajeFinal: "Mi fiesta no sería la misma sin ti.",
    },
    {
      subtitulo: "Te invito a mi gran día",
      frase: "Hay fechas que se esperan toda la vida.",
      mensajeFinal: "Te espero para celebrar juntos.",
    },
  ],
  baby_shower: [
    {
      subtitulo: "Estamos esperando un bebé",
      frase: "Pequeños pies, grandes sueños.",
      mensajeFinal: "Gracias por ser parte de esta dulce espera.",
    },
    {
      subtitulo: "Una dulce espera",
      frase: "Un milagro viene en camino.",
      mensajeFinal: "Tu cariño ya forma parte de su historia.",
    },
    {
      subtitulo: "Vamos a celebrar su llegada",
      frase: "Esperamos con el corazón lleno de amor.",
      mensajeFinal: "Te esperamos con mucha ilusión.",
    },
  ],
  bautizo: [
    {
      subtitulo: "Su bautizo",
      frase: "Hoy recibe la luz de Cristo.",
      mensajeFinal: "Gracias por acompañarnos en este día tan especial.",
    },
    {
      subtitulo: "Celebramos su bautizo",
      frase: "Un nuevo hijo de Dios.",
      mensajeFinal: "Nos hará felices compartirlo contigo.",
    },
    {
      subtitulo: "Te invitamos a su bautizo",
      frase: "Con el corazón agradecido, queremos compartir este día contigo.",
      mensajeFinal: "Tu presencia es una bendición.",
    },
  ],
  comunion: [
    {
      subtitulo: "Su primera comunión",
      frase: "Hoy Jesús viene a su corazón por primera vez.",
      mensajeFinal: "Gracias por acompañarnos en este día tan especial.",
    },
    {
      subtitulo: "Celebramos su primera comunión",
      frase: "Dejen que los niños vengan a mí.",
      mensajeFinal: "Nos hará felices compartirlo contigo.",
    },
    {
      subtitulo: "Te invitamos a su primera comunión",
      frase: "Con el corazón agradecido, queremos compartir este día contigo.",
      mensajeFinal: "Tu presencia es una bendición.",
    },
  ],
  aniversario: [
    {
      subtitulo: "Celebramos nuestro aniversario",
      frase: "Y seguimos eligiéndonos cada día.",
      mensajeFinal: "Gracias por ser parte de nuestra historia.",
    },
    {
      subtitulo: "Años de historia",
      frase: "Toda una vida de amor.",
      mensajeFinal: "Nos hará muy felices contar contigo.",
    },
    {
      subtitulo: "Brindemos por estos años",
      frase: "Gracias por caminar juntos.",
      mensajeFinal: "Te esperamos para celebrar juntos.",
    },
  ],
  graduacion: [
    {
      subtitulo: "¡Me gradúo!",
      frase: "Cada final es un nuevo comienzo.",
      mensajeFinal: "Gracias por ser parte de este logro.",
    },
    {
      subtitulo: "Lo logramos",
      frase: "El éxito es la suma de pequeños esfuerzos repetidos día tras día.",
      mensajeFinal: "Este título también es tuyo.",
    },
    {
      subtitulo: "Te invito a mi graduación",
      frase: "Sueña, trabaja, logra.",
      mensajeFinal: "Te espero para celebrar juntos.",
    },
  ],
  empresarial: [
    {
      subtitulo: "Tenemos el gusto de invitarle",
      frase: "Un encuentro para compartir lo que viene.",
      mensajeFinal: "Le esperamos.",
    },
    {
      subtitulo: "Celebremos juntos este logro",
      frase: "Lo construido en equipo se celebra en equipo.",
      mensajeFinal: "Gracias por ser parte de este camino.",
    },
    {
      subtitulo: "Está cordialmente invitado",
      frase: "Una noche para reconocer el trabajo y brindar por lo que sigue.",
      mensajeFinal: "Será un honor contar con su presencia.",
    },
  ],
  otro: [
    {
      subtitulo: "Te invitamos a celebrar",
      frase: "Hay momentos que piden compartirse.",
      mensajeFinal: "Gracias por acompañarnos.",
    },
    {
      subtitulo: "Una fecha para recordar",
      frase: "Lo importante no es el día: es con quién se celebra.",
      mensajeFinal: "Te esperamos con alegría.",
    },
    {
      subtitulo: "Acompáñanos en este día",
      frase: "Las mejores historias se escriben con la gente que uno quiere.",
      mensajeFinal: "Nos vemos para celebrar juntos.",
    },
  ],
};

export const proveedorMock: ProveedorCreativo = {
  async generarConceptos(brief: BriefCreativo, intento: number): Promise<ResultadoGeneracion> {
    const inicio = Date.now();
    const semilla = semillaDeBrief(brief, intento);
    const arquetipos = ARQUETIPOS[brief.tipoEvento] ?? ARQUETIPOS.otro;
    const copys = COPY[brief.tipoEvento] ?? COPY.otro;

    const conceptos: ConceptoCreativo[] = arquetipos.map((arquetipo, i) => {
      // Cada arquetipo rota su combo con la semilla y el intento: regenerar
      // propone combinaciones nuevas sin salirse del carácter del arquetipo.
      const combo = arquetipo.combos[(semilla + i) % arquetipo.combos.length];
      const copy = copys[(semilla + i) % copys.length];
      const concepto: ConceptoCreativo = {
        nombre: arquetipo.nombre,
        idea: arquetipo.idea,
        plantilla: combo.plantilla,
        paleta: combo.paleta,
        tipografia: combo.tipografia,
        densidad: arquetipo.densidad,
        copy: { ...copy },
      };
      if (arquetipo.riesgo) concepto.riesgo = arquetipo.riesgo;
      return concepto;
    });

    return {
      conceptos,
      proveedor: "mock",
      modelo: "mock-determinista",
      promptVersion: "mock-1.0",
      tokensEntrada: 0,
      tokensSalida: 0,
      costoEstimadoUsd: 0,
      latenciaMs: Date.now() - inicio,
    };
  },
};
