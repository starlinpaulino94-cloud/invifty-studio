import test from "node:test";
import assert from "node:assert/strict";

import { FORMULARIOS, construirFormulario, contextoDePedido, preguntasDelFormulario } from "@/config/formularios";
import { PALETAS } from "@/config/diseno";
import { PLANTILLAS } from "@/config/plantillas";
import { snapshotDeContrato } from "@/lib/capacidades";
import { ORDEN_TIPOS_EVENTO, TIPOS_EVENTO } from "@/lib/planes";
import { derivarDatosInvitacion, sugerirPlantilla, subtituloDeAniversario } from "@/lib/invitacion";
import { SECCIONES_CONMUTABLES, seccionDisponible } from "@/lib/secciones";
import type { Cortesia, Plan, TipoEvento } from "@/lib/tipos";
import { analizarRegalo } from "@/lib/bancos";
import { contratoDePedido } from "@/lib/capacidades";

/**
 * LOS FORMULARIOS Y EL PLAN
 * ==========================
 * El formulario que llena cada cliente depende de dos cosas: el tipo de
 * evento y lo que su plan incluye. Estas pruebas cuidan las dos costuras que
 * ya se habían roto una vez: que el formulario pida lo que el plan incluye
 * (y solo eso), y que cada tipo de evento tenga el suyo de verdad.
 */

const PLANES: Plan[] = ["esencial", "popular", "premium", "luxury"];
const TIPOS = Object.keys(FORMULARIOS) as TipoEvento[];

/** Secciones sin pregunta para el cliente: las enciende el equipo, no el formulario. */
const SIN_PREGUNTA = new Set(["sobre"]);

const regalo = (seccion: string): Cortesia => ({ seccion, origen: "regalo", monto: null, nota: "", por: null, en: "" });

/* ---------- Cada tipo de evento tiene el suyo ---------- */

test("hay un formulario por cada tipo de evento y todos tienen nombre", () => {
  assert.deepEqual([...TIPOS].sort(), [...ORDEN_TIPOS_EVENTO].sort());
  for (const t of TIPOS) assert.ok(TIPOS_EVENTO[t], t);
  assert.equal(TIPOS.length, 10);
});

test("los formularios de cada evento son distintos entre sí", () => {
  // La primera pregunta de cada evento nombra al protagonista: no se repite.
  const primeras = TIPOS.map((t) => FORMULARIOS[t][0].preguntas[0].id);
  assert.equal(new Set(primeras).size, TIPOS.length, `se repiten: ${primeras.join(", ")}`);
});

test("cada evento pregunta por su protagonista con sus propias palabras", () => {
  const protagonista: Record<TipoEvento, string> = {
    boda: "nombres_novios", xv_anos: "nombre_festejada", cumpleanos: "nombre_festejado",
    baby_shower: "nombre_mama", bautizo: "nombre_bautizado", comunion: "nombre_comulgante", aniversario: "nombres_pareja", graduacion: "nombre_graduado",
    empresarial: "nombre_empresa", otro: "nombre_evento",
  };
  for (const t of TIPOS) {
    const ids = new Set(FORMULARIOS[t].flatMap((b) => b.preguntas.map((p) => p.id)));
    assert.ok(ids.has(protagonista[t]), `${t} no pregunta ${protagonista[t]}`);
  }
});

/* ---------- El formulario sigue al plan ---------- */

test("por cada sección que un plan incluye, el formulario tiene su bloque (en todos los eventos)", () => {
  for (const tipo of TIPOS) {
    for (const plan of PLANES) {
      const bloques = construirFormulario(tipo, plan);
      const contrato = contratoDePedido({ plan });
      for (const s of SECCIONES_CONMUTABLES) {
        if (SIN_PREGUNTA.has(s.id) || !seccionDisponible(contrato, s.id)) continue;
        // La galería la pregunta el bloque de fotos, que pide «cualquier plan con fotos» ({ fotos: true }).
        const hay = bloques.some(
          (b) => b.requiere && (("seccion" in b.requiere && b.requiere.seccion === s.id) || (s.id === "galeria" && "fotos" in b.requiere))
        );
        assert.ok(hay, `${tipo}/${plan}: incluye «${s.id}» pero el formulario no la pregunta`);
      }
    }
  }
});

test("el formulario NO pide lo que el plan no incluye", () => {
  for (const tipo of TIPOS) {
    for (const plan of PLANES) {
      const contrato = contratoDePedido({ plan });
      for (const b of construirFormulario(tipo, plan)) {
        if (b.requiere && "seccion" in b.requiere) {
          assert.ok(seccionDisponible(contrato, b.requiere.seccion), `${tipo}/${plan}: pide «${b.id}» sin incluirla`);
        }
      }
    }
  }
});

test("cada plan pregunta más que el anterior, en todos los eventos", () => {
  for (const tipo of TIPOS) {
    const n = PLANES.map((p) => construirFormulario(tipo, p).length);
    assert.ok(n[0] < n[1] && n[1] < n[2] && n[2] <= n[3], `${tipo}: ${n.join(" < ")}`);
    const ids = PLANES.map((p) => new Set(construirFormulario(tipo, p).map((b) => b.id)));
    for (let i = 0; i < 3; i++) for (const id of ids[i]) assert.ok(ids[i + 1].has(id), `${tipo}: el plan siguiente pierde «${id}»`);
  }
});

test("Esencial pregunta solo lo básico: nada de confirmación ni regalos, y UNA imagen principal", () => {
  for (const tipo of TIPOS) {
    const ids = new Set(construirFormulario(tipo, "esencial").flatMap((b) => b.preguntas.map((p) => p.id)));
    assert.ok(ids.has("fotos_evento"), `${tipo}/esencial debe pedir su imagen principal`);
    for (const prohibida of ["config_rsvp", "mesa_regalos", "regalos_formas", "cuentas_regalos", "hitos_dia", "personas_especiales", "avisos_invitados", "preguntas_rsvp", "mensaje_recordatorio"]) {
      assert.ok(!ids.has(prohibida), `${tipo}/esencial pregunta ${prohibida}`);
    }
  }
});

test("el empresarial ya no pide agenda ni registro en Esencial (el plan no los incluye)", () => {
  const ids = (p: Plan) => new Set(construirFormulario("empresarial", p).flatMap((b) => b.preguntas.map((q) => q.id)));
  assert.ok(!ids("esencial").has("hitos_dia"));
  assert.ok(!ids("esencial").has("datos_registro"));
  assert.ok(ids("popular").has("datos_registro"));
  assert.ok(ids("premium").has("hitos_dia"));
});

test("las contradicciones que había entre formulario y catálogo ya no existen", () => {
  const ids = (t: TipoEvento, p: Plan) => new Set(construirFormulario(t, p).flatMap((b) => b.preguntas.map((q) => q.id)));
  // Cumpleaños y «otro» en Popular preguntaban sin historia ni música (otro):
  for (const t of ["cumpleanos", "otro", "xv_anos", "baby_shower", "bautizo", "graduacion"] as TipoEvento[]) {
    assert.ok([...ids(t, "popular")].some((q) => ["mensaje_festejado", "mensaje_anfitrion", "historia_festejada", "mensaje_papas", "trayectoria_graduado"].includes(q)), `${t}/popular: falta la historia`);
    assert.ok(ids(t, "popular").has("ambiente_musical"), `${t}/popular: falta la música`);
    assert.ok(ids(t, "premium").has("mesa_regalos"), `${t}/premium: faltan los regalos`);
    assert.ok(ids(t, "premium").has("mensaje_recordatorio"), `${t}/premium: falta el recordatorio`);
  }
  // El QR no se pregunta mientras no exista:
  for (const t of TIPOS) for (const p of PLANES) assert.ok(!ids(t, p).has("usa_qr"), `${t}/${p} pregunta el QR`);
});

test("los padrinos, avisos, sobre y preguntas extra van desde Popular (decisión comercial)", () => {
  for (const t of TIPOS) {
    const e = construirFormulario(t, "esencial").map((b) => b.id);
    const p = construirFormulario(t, "popular").map((b) => b.id);
    for (const b of ["personas", "ponentes", "avisos", "rsvp_preguntas"]) {
      if (FORMULARIOS[t].some((x) => x.id === b)) {
        assert.ok(!e.includes(b), `${t}: «${b}» no debe estar en Esencial`);
        assert.ok(p.includes(b), `${t}: «${b}» debe estar en Popular`);
      }
    }
  }
});

/* ---------- Cortesías y extras ---------- */

test("una cortesía añade al formulario las preguntas de esa sección", () => {
  const base = contextoDePedido({ plan: "popular" });
  const conCortesia = contextoDePedido({ plan: "popular", cortesias: [regalo("cronograma")] });
  const sin = construirFormulario("boda", base).map((b) => b.id);
  const con = construirFormulario("boda", conCortesia).map((b) => b.id);
  assert.ok(!sin.includes("cronograma"));
  assert.ok(con.includes("cronograma"));
  assert.equal(base.contrato.plan, "popular", "la cortesía no cambia el plan");
});

test("el dominio propio se pregunta si se compró como extra, aunque el plan no lo traiga", () => {
  const ids = (extras: string[]) => construirFormulario("boda", contextoDePedido({ plan: "popular", extras })).map((b) => b.id);
  assert.ok(!ids([]).includes("dominio"));
  assert.ok(ids(["dominio_propio"]).includes("dominio"));
  assert.ok(construirFormulario("boda", "luxury").some((b) => b.id === "dominio"));
});

test("el contrato congelado manda sobre el catálogo de hoy en el formulario", () => {
  const foto = snapshotDeContrato("premium", new Date());
  foto.capacidades = foto.capacidades.filter((c) => c.id !== "regalos");
  const ctx = contextoDePedido({ plan: "premium", capacidades_contratadas: foto });
  assert.ok(!construirFormulario("boda", ctx).some((b) => b.id === "regalos"));
});

/* ---------- Calidad del contenido ---------- */

test("dentro de un formulario no se repiten bloques ni preguntas", () => {
  for (const t of TIPOS) {
    const bloques = FORMULARIOS[t].map((b) => b.id);
    assert.equal(new Set(bloques).size, bloques.length, `${t}: bloques repetidos`);
    const preguntas = FORMULARIOS[t].flatMap((b) => b.preguntas.map((p) => p.id));
    assert.equal(new Set(preguntas).size, preguntas.length, `${t}: preguntas repetidas`);
  }
});

test("las opciones de cada pregunta de selección no se repiten y las paletas existen", () => {
  for (const t of TIPOS) {
    for (const { pregunta } of preguntasDelFormulario(t, "luxury")) {
      if (!pregunta.opciones) continue;
      const valores = pregunta.opciones.map((o) => o.valor);
      assert.equal(new Set(valores).size, valores.length, `${t}/${pregunta.id}: opciones repetidas`);
      if (pregunta.id === "paleta_colores") {
        for (const v of valores) assert.ok(v in PALETAS || v === "colores_marca", `${t}: paleta ${v} no existe`);
      }
    }
  }
});

test("todo estilo que se ofrece lleva a una plantilla que existe", () => {
  const plantillas = new Set(PLANTILLAS.map((p) => p.id));
  for (const t of TIPOS) {
    for (const { pregunta } of preguntasDelFormulario(t, "luxury")) {
      if (pregunta.id !== "estilo_diseno" && pregunta.id !== "tema_fiesta") continue;
      for (const o of pregunta.opciones ?? []) {
        const elegida = sugerirPlantilla(t, { [pregunta.id]: o.valor });
        assert.ok(plantillas.has(elegida), `${t}: «${o.valor}» → ${elegida}`);
      }
    }
  }
});

/* ---------- Del formulario a la invitación ---------- */

const MINIMAS: Record<TipoEvento, Record<string, unknown>> = {
  boda: { nombres_novios: "Camila & Lucas", fecha_boda: "2027-02-14", hora_ceremonia: "17:30", lugar_ceremonia: "Iglesia Santa Ana" },
  xv_anos: { nombre_festejada: "Valeria", fecha_fiesta: "2027-03-20", hora_misa: "16:00", lugar_misa: "Parroquia Santa Teresita", hora_fiesta: "19:00", lugar_fiesta: "Salón Los Jardines", anfitriones: "Sus padres, Ana y Luis" },
  cumpleanos: { nombre_festejado: "Andrés", edad_festejado: "30", fecha_fiesta: "2027-03-20", hora_fiesta: "20:00", lugar_fiesta: "Terraza Naco" },
  baby_shower: { nombre_mama: "Camila y Lucas", nombre_bebe: "Mateo", fecha_fiesta: "2027-03-20", hora_fiesta: "15:00", lugar_fiesta: "Club Naco" },
  bautizo: { nombre_bautizado: "Sofía", fecha_bautizo: "2027-03-20", hora_ceremonia: "11:00", lugar_ceremonia: "Catedral Primada", hora_celebracion: "13:00", lugar_celebracion: "Salón de la familia" },
  comunion: { nombre_comulgante: "Mateo", fecha_comunion: "2027-03-20", hora_ceremonia: "10:00", lugar_ceremonia: "Parroquia Santa Teresita", hora_celebracion: "12:30", lugar_celebracion: "Salón de la familia" },
  aniversario: { nombres_pareja: "Carmen & José", anios_juntos: "25", fecha_aniversario: "2027-03-20", hora_celebracion: "19:00", lugar_celebracion: "Salón Los Almendros" },
  graduacion: { nombre_graduado: "Dra. Camila Rodríguez", titulo_obtenido: "Licenciatura en Medicina", institucion: "UNIBE", fecha_graduacion: "2027-03-20", hora_ceremonia: "10:00", lugar_ceremonia: "Teatro Nacional", lugar_celebracion: "mismo lugar" },
  empresarial: { nombre_empresa: "Vitrexi", nombre_evento: "Gala de Innovación", fecha_evento_corp: "2027-03-20", hora_evento_corp: "19:00", lugar_evento_corp: "Hotel Embajador" },
  otro: { nombre_evento: "Aniversario de Rosa y Pedro", fecha_fiesta: "2027-03-20", hora_fiesta: "19:00", lugar_fiesta: "Casa Familiar" },
};

test("cada evento llega a la invitación con su título, su fecha y su lugar", () => {
  for (const t of TIPOS) {
    const { datos, plantilla } = derivarDatosInvitacion(t, MINIMAS[t], "18095550101", null);
    assert.ok(datos.titulo && datos.titulo.length > 1, `${t}: sin título`);
    assert.match(datos.fechaEvento, /^2027-/, `${t}: sin fecha`);
    assert.ok(datos.lugares.length >= 1, `${t}: sin lugar`);
    assert.ok(plantilla, `${t}: sin plantilla`);
  }
});

test("XV años, bautizo y graduación con ceremonia y fiesta separadas llevan la hora en cada lugar", () => {
  const xv = derivarDatosInvitacion("xv_anos", MINIMAS.xv_anos, "1", null).datos;
  assert.deepEqual(xv.lugares.map((l) => l.nombre), ["Misa · 4:00 p. m.", "La Fiesta · 7:00 p. m."]);
  assert.equal(xv.horaEvento, "16:00");
  assert.match(xv.frase, /Te invitan Sus padres/);

  const bautizo = derivarDatosInvitacion("bautizo", MINIMAS.bautizo, "1", null).datos;
  assert.deepEqual(bautizo.lugares.map((l) => l.nombre), ["Ceremonia · 11:00 a. m.", "Celebración · 1:00 p. m."]);
});

test("«mismo lugar» no crea un segundo lugar", () => {
  const g = derivarDatosInvitacion("graduacion", MINIMAS.graduacion, "1", null).datos;
  assert.equal(g.lugares.length, 1);
  assert.equal(g.lugares[0].nombre, "Ceremonia");
  assert.equal(g.subtitulo, "Licenciatura en Medicina · UNIBE");
});

test("el baby shower dice lo que esperan", () => {
  const d = (extra: Record<string, unknown>) => derivarDatosInvitacion("baby_shower", { ...MINIMAS.baby_shower, ...extra }, "1", null).datos.subtitulo;
  assert.equal(d({}), "Esperamos a Mateo");
  assert.equal(d({ nombre_bebe: "", sexo_bebe: "nina" }), "Esperamos una niña");
  assert.equal(d({ nombre_bebe: "", sexo_bebe: "nino" }), "Esperamos un niño");
  assert.equal(d({ nombre_bebe: "", sexo_bebe: "sorpresa" }), "Estamos esperando un bebé");
});

test("la historia o el mensaje llega aunque cada evento la pregunte con otras palabras", () => {
  const casos: [TipoEvento, string][] = [
    ["xv_anos", "historia_festejada"], ["cumpleanos", "mensaje_festejado"], ["baby_shower", "mensaje_papas"],
    ["bautizo", "mensaje_papas"], ["graduacion", "trayectoria_graduado"], ["empresarial", "sobre_el_evento"], ["otro", "mensaje_anfitrion"],
  ];
  for (const [t, id] of casos) {
    const { datos } = derivarDatosInvitacion(t, { ...MINIMAS[t], [id]: "Un mensaje de prueba." }, "1", null);
    assert.equal(datos.historia, "Un mensaje de prueba.", t);
    assert.equal(datos.secciones.historia, true, t);
  }
});

test("los avisos y las preguntas extra que pidió el cliente llegan a la invitación", () => {
  const { datos } = derivarDatosInvitacion(
    "boda",
    {
      ...MINIMAS.boda,
      avisos_invitados: [{ titulo: "Parqueo", texto: "Con valet." }, { titulo: "", texto: "" }],
      preguntas_rsvp: ["menu", "transporte", "no_existe"],
    },
    "1",
    null
  );
  assert.deepEqual(datos.notas, [{ titulo: "Parqueo", texto: "Con valet." }]);
  assert.equal(datos.secciones.notas, true);
  assert.deepEqual(datos.rsvp.preguntas?.map((p) => p.id), ["menu", "transporte"]);
});

test("la invitación nace con las secciones de su plan", () => {
  const respuestas = {
    ...MINIMAS.boda,
    historia_pareja: "Nos conocimos.",
    personas_especiales: [{ rol: "Padrino", nombre: "Luis" }],
    hitos_dia: [{ hora: "17:30", actividad: "Ceremonia" }],
    mesa_regalos: [{ titulo: "Banreservas", detalle: "9600000000" }],
    avisos_invitados: [{ titulo: "Parqueo", texto: "Con valet." }],
    preguntas_rsvp: ["menu"],
  };
  const de = (plan: Plan, cortesias?: Cortesia[]) =>
    derivarDatosInvitacion("boda", respuestas, "1", null, { plan, cortesias }).datos;

  const esencial = de("esencial");
  assert.equal(esencial.secciones.rsvp, false);
  assert.equal(esencial.secciones.galeria, false);
  assert.equal(esencial.secciones.historia, false);
  assert.equal(esencial.secciones.padrinos, false);
  assert.equal(esencial.efectos?.sobre, false);
  assert.deepEqual(esencial.rsvp.preguntas ?? [], []);

  const popular = de("popular");
  assert.equal(popular.secciones.rsvp, true);
  assert.equal(popular.secciones.historia, true);
  assert.equal(popular.secciones.padrinos, true);
  assert.equal(popular.secciones.notas, true);
  assert.equal(popular.efectos?.sobre, true);
  assert.equal(popular.rsvp.preguntas?.length, 1);
  assert.equal(popular.secciones.cronograma, false, "el itinerario es de Premium");
  assert.equal(popular.secciones.regalos, false);

  const premium = de("premium");
  assert.equal(premium.secciones.cronograma, true);
  assert.equal(premium.secciones.regalos, true);

  // Con una cortesía, Popular sí lleva el itinerario:
  assert.equal(de("popular", [regalo("cronograma")]).secciones.cronograma, true);
});

// ---- La mesa de regalos a elección del cliente

import { preguntaVisible } from "@/config/formularios";

const preguntasDeRegalos = (tipo: TipoEvento) =>
  construirFormulario(tipo, "premium").flatMap((b) => b.preguntas).filter((p) => ["regalos_formas", "mesa_regalos", "cuentas_regalos"].includes(p.id));

test("la mesa de regalos pregunta la forma y abre solo las preguntas de la elegida", () => {
  for (const tipo of TIPOS) {
    const [formas, lista, cuentas] = preguntasDeRegalos(tipo);
    assert.equal(formas?.id, "regalos_formas", `${tipo}: primero la forma`);
    assert.ok(formas.multiple, `${tipo}: se pueden elegir las dos`);
    assert.deepEqual(formas.opciones?.map((o) => o.valor), ["lista", "cuenta"]);

    assert.ok(!preguntaVisible(lista, {}) && !preguntaVisible(cuentas, {}), `${tipo}: sin elegir no se pregunta ninguna`);
    assert.ok(preguntaVisible(lista, { regalos_formas: ["lista"] }) && !preguntaVisible(cuentas, { regalos_formas: ["lista"] }));
    assert.ok(!preguntaVisible(lista, { regalos_formas: ["cuenta"] }) && preguntaVisible(cuentas, { regalos_formas: ["cuenta"] }));
    assert.ok(preguntaVisible(lista, { regalos_formas: ["lista", "cuenta"] }) && preguntaVisible(cuentas, { regalos_formas: ["lista", "cuenta"] }));
    assert.deepEqual(cuentas.campos?.map((c) => c.id), ["banco", "tipo", "numero", "titular"]);
  }
});

const regalosDe = (respuestas: Record<string, unknown>) =>
  derivarDatosInvitacion("boda", { ...MINIMAS.boda, ...respuestas }, "1", null, { plan: "premium" }).datos.regalos;

test("solo lista: la invitación lleva cada enlace", () => {
  assert.deepEqual(
    regalosDe({ regalos_formas: ["lista"], mesa_regalos: [{ titulo: "Para la casa", detalle: "https://ejemplo.com/r" }] }),
    [{ titulo: "Para la casa", detalle: "https://ejemplo.com/r" }]
  );
});

test("solo cuenta: banco, tipo, número y titular se ven como cuenta", () => {
  const [r] = regalosDe({
    regalos_formas: ["cuenta"],
    cuentas_regalos: [{ banco: "Banreservas", tipo: "Ahorros", numero: "9600000000", titular: "María Pérez" }],
  });
  assert.equal(r.titulo, "Cuenta Banreservas");
  const a = analizarRegalo(r);
  assert.equal(a.tipo, "cuenta");
  assert.equal(a.banco?.id, "banreservas");
  assert.equal(a.numero, "9600000000");
  assert.equal(a.titular, "María Pérez");
  assert.equal(a.tipoCuenta, "Ahorros");
});

test("las dos juntas: primero las listas, luego las cuentas", () => {
  const r = regalosDe({
    regalos_formas: ["lista", "cuenta"],
    mesa_regalos: [{ titulo: "Para la casa", detalle: "https://ejemplo.com/r" }],
    cuentas_regalos: [{ banco: "BHD", numero: "31200000000", titular: "Lucas" }],
  });
  assert.deepEqual(r.map((x) => x.titulo), ["Para la casa", "Cuenta BHD"]);
});

test("lo escrito de una forma que luego se desmarcó no llega a la invitación", () => {
  const r = regalosDe({
    regalos_formas: ["lista"],
    mesa_regalos: [{ titulo: "Para la casa", detalle: "https://ejemplo.com/r" }],
    cuentas_regalos: [{ banco: "BHD", numero: "31200000000", titular: "Lucas" }],
  });
  assert.deepEqual(r.map((x) => x.titulo), ["Para la casa"]);
});

test("una cuenta sin número no se publica; sin banco se llama «Cuenta bancaria»", () => {
  assert.deepEqual(regalosDe({ regalos_formas: ["cuenta"], cuentas_regalos: [{ banco: "BHD", numero: "  " }] }), []);
  assert.equal(regalosDe({ regalos_formas: ["cuenta"], cuentas_regalos: [{ numero: "31200000000" }] })[0].titulo, "Cuenta bancaria");
});

test("elegir ninguna no deja regalos; las respuestas de antes de la elección se leen como siempre", () => {
  assert.deepEqual(regalosDe({ regalos_formas: [], mesa_regalos: [{ titulo: "X", detalle: "https://x.com" }] }), []);
  assert.deepEqual(regalosDe({ mesa_regalos: [{ titulo: "Banreservas", detalle: "9600000000" }] }), [{ titulo: "Banreservas", detalle: "9600000000" }]);
});

test("un enlace puede ir solo o con su nombre: sin nombre no se inventa ninguno", () => {
  assert.deepEqual(
    regalosDe({ regalos_formas: ["lista"], mesa_regalos: [{ detalle: "https://a.com/1" }, { titulo: "Para el bebé", detalle: "https://b.com/2" }, { titulo: " ", detalle: " https://c.com/3 " }] }),
    [
      { titulo: "", detalle: "https://a.com/1" },
      { titulo: "Para el bebé", detalle: "https://b.com/2" },
      { titulo: "", detalle: "https://c.com/3" },
    ]
  );
});

// ---- Primera comunión y aniversario

const derivar = (t: TipoEvento, r: Record<string, unknown>) => derivarDatosInvitacion(t, { ...MINIMAS[t], ...r }, "18095550101", null).datos;

test("la comunión nombra a quien comulga, la misa y la celebración, cada una con su hora", () => {
  const d = derivar("comunion", { anfitriones: "Sus papás, Ana y Luis" });
  assert.equal(d.titulo, "Mateo");
  assert.equal(d.subtitulo, "Su primera comunión");
  assert.equal(d.frase, "Te invitan Sus papás, Ana y Luis");
  assert.match(d.lugares[0].nombre, /^Misa · 10:00/);
  assert.match(d.lugares[1].nombre, /^Celebración · 12:30/);
  assert.equal(d.lugares.length, 2);
  assert.equal(d.fechaEvento, "2027-03-20");
  assert.equal(d.mensajeFinal, "Gracias por acompañarnos en este día tan especial");
});

test("la comunión con celebración en el mismo lugar muestra un solo lugar", () => {
  const d = derivar("comunion", { lugar_celebracion: "mismo lugar" });
  assert.deepEqual(d.lugares.map((l) => l.nombre), ["Misa"]);
});

test("el aniversario dice «Bodas de Plata» en los clásicos y «N años juntos» en el resto", () => {
  assert.equal(subtituloDeAniversario("25"), "Bodas de Plata · 25 años");
  assert.equal(subtituloDeAniversario("50"), "Bodas de Oro · 50 años");
  assert.equal(subtituloDeAniversario("30 años"), "Bodas de Perla · 30 años");
  assert.equal(subtituloDeAniversario("12"), "12 años juntos");
  assert.equal(subtituloDeAniversario("1"), "1 año juntos");
  // Lo que no es un número razonable no se inventa.
  for (const raro of ["", "muchos", "0", "150", "-5"]) {
    assert.equal(subtituloDeAniversario(raro), raro === "-5" ? "5 años juntos" : "Nuestro aniversario", `«${raro}»`);
  }
});

test("el aniversario lleva a la pareja, su subtítulo y la ceremonia solo si la hay", () => {
  const solo = derivar("aniversario", {});
  assert.equal(solo.titulo, "Carmen & José");
  assert.equal(solo.subtitulo, "Bodas de Plata · 25 años");
  assert.deepEqual(solo.lugares.map((l) => l.nombre), ["Celebración"]);
  assert.equal(solo.horaEvento, "19:00");

  const conMisa = derivar("aniversario", { hora_ceremonia: "17:00", lugar_ceremonia: "Iglesia San Estanislao" });
  assert.match(conMisa.lugares[0].nombre, /^Ceremonia · 5:00/);
  assert.match(conMisa.lugares[1].nombre, /^Celebración · 7:00/);
  assert.equal(conMisa.lugares.length, 2);
  assert.equal(conMisa.horaEvento, "17:00");
  assert.equal(conMisa.mensajeFinal, "Gracias por ser parte de nuestra historia");
});

test("la historia del aniversario llega a la invitación (Popular en adelante)", () => {
  const d = derivarDatosInvitacion("aniversario", { ...MINIMAS.aniversario, historia_pareja: "Nos conocimos hace años." }, "1", null, { plan: "popular" }).datos;
  assert.equal(d.historia, "Nos conocimos hace años.");
  assert.equal(d.secciones.historia, true);
});

test("la comunión y el aniversario respetan el plan igual que el resto: Esencial no pregunta lo que no incluye", () => {
  for (const t of ["comunion", "aniversario"] as TipoEvento[]) {
    const esencial = new Set(construirFormulario(t, "esencial").flatMap((b) => b.preguntas.map((p) => p.id)));
    for (const prohibida of ["config_rsvp", "mesa_regalos", "hitos_dia", "personas_especiales", "avisos_invitados"]) {
      assert.ok(!esencial.has(prohibida), `${t}/esencial pregunta ${prohibida}`);
    }
    const premium = new Set(construirFormulario(t, "premium").flatMap((b) => b.preguntas.map((p) => p.id)));
    for (const esperada of ["config_rsvp", "mesa_regalos", "hitos_dia", "personas_especiales", "vestimenta_colores"]) {
      assert.ok(premium.has(esperada), `${t}/premium no pregunta ${esperada}`);
    }
  }
});

/* ---------- Fotos por plan: 1 / 5 / 10 (cambio del 2026-12-08) ---------- */

import { ajustarPreguntaDeFotos } from "@/config/formularios";
import { CATALOGO, LIMITE_FOTOS } from "@/lib/planes";

test("los planes: Esencial 1 imagen principal, Popular 5, Premium 10, Luxury sin cambio", () => {
  assert.deepEqual(
    [LIMITE_FOTOS.esencial, LIMITE_FOTOS.popular, LIMITE_FOTOS.premium, LIMITE_FOTOS.luxury],
    [1, 5, 10, Infinity]
  );
  assert.ok(CATALOGO.esencial.capacidades.some((c) => c.id === "foto_portada"));
  assert.ok(CATALOGO.popular.capacidades.some((c) => c.id === "galeria_5"));
  assert.ok(CATALOGO.premium.capacidades.some((c) => c.id === "galeria_10"));
  // La imagen principal del Esencial NO es una galería: esa sección sigue desde Popular.
  assert.ok(!CATALOGO.esencial.capacidades.some((c) => c.id.startsWith("galeria")));
});

test("un pedido contratado ANTES conserva su límite: bajar el catálogo no le quita fotos", () => {
  const popularViejo = { ...snapshotDeContrato("popular", new Date("2026-08-14T12:00:00Z")), limiteFotos: 15 };
  popularViejo.capacidades = popularViejo.capacidades.map((c) => (c.id === "galeria_5" ? { ...c, id: "galeria_15" } : c));
  const ctx = contextoDePedido({ plan: "popular", capacidades_contratadas: JSON.parse(JSON.stringify(popularViejo)) });
  assert.equal(ctx.contrato.limiteFotos, 15);
  // Y su formulario sigue pidiendo las fotos (la galería_15 sigue contando como galería).
  const ids = new Set(construirFormulario("boda", ctx).flatMap((b) => b.preguntas.map((p) => p.id)));
  assert.ok(ids.has("fotos_evento"));

  const premiumViejo = JSON.parse(JSON.stringify({ ...snapshotDeContrato("luxury", new Date("2026-08-14T12:00:00Z")), plan: "premium" }));
  assert.equal(contextoDePedido({ plan: "premium", capacidades_contratadas: premiumViejo }).contrato.limiteFotos, Infinity);
});

test("los tres planes con fotos preguntan por ellas; el texto dice lo que cabe", () => {
  for (const plan of ["esencial", "popular", "premium", "luxury"] as Plan[]) {
    const pregunta = construirFormulario("boda", plan).flatMap((b) => b.preguntas).find((p) => p.id === "fotos_evento");
    assert.ok(pregunta, `${plan} debe pedir fotos`);
  }
  const base = construirFormulario("boda", "popular").flatMap((b) => b.preguntas).find((p) => p.id === "fotos_evento")!;
  assert.match(ajustarPreguntaDeFotos(base, 1).titulo, /imagen principal/i);
  assert.match(ajustarPreguntaDeFotos(base, 1).subtitulo ?? "", /una imagen/i);
  assert.match(ajustarPreguntaDeFotos(base, 5).subtitulo ?? "", /hasta 5 fotos/);
  assert.match(ajustarPreguntaDeFotos(base, 10).subtitulo ?? "", /hasta 10 fotos/);
  // Sin límite (o sin dato) no se dice nada de topes; el video de portada y las preguntas con tope propio no se tocan.
  assert.equal(ajustarPreguntaDeFotos(base, null).subtitulo, base.subtitulo);
  const video = { ...base, aceptaVideo: true };
  assert.equal(ajustarPreguntaDeFotos(video, 1), video);
  const conTope = { ...base, maxArchivos: 2 };
  assert.equal(ajustarPreguntaDeFotos(conTope, 1), conTope);
});

test("un Esencial con la galería por cortesía sigue pudiendo preguntar fotos", () => {
  const ctx = contextoDePedido({ plan: "esencial", cortesias: [{ seccion: "galeria", origen: "regalo", monto: null, nota: "", por: null, fecha: "2026-12-08" }] });
  assert.ok(construirFormulario("boda", ctx).some((b) => b.id === "fotos"));
});
