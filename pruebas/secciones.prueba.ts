import test from "node:test";
import assert from "node:assert/strict";

import { CATALOGO } from "@/lib/planes";
import { contratoDePedido, snapshotDeContrato } from "@/lib/capacidades";
import {
  SECCIONES, SECCIONES_CONMUTABLES, aplicarSeccionesDelPedido, conSeccion, estadoDeSecciones,
  origenDeSeccion, planMinimoDe, sanearCortesias, seccionActiva, seccionDisponible, seccionPorId,
  seccionesDelPedido, seccionesNoPermitidas,
} from "@/lib/secciones";
import type { Cortesia, DatosInvitacion, Plan } from "@/lib/tipos";

/**
 * EL CATÁLOGO DE SECCIONES
 * =========================
 * La promesa: lo que cada plan incluye gobierna lo que lleva la invitación,
 * y una sección fuera del plan solo entra como cortesía registrada. Si estas
 * pruebas se rompen, el catálogo y la invitación volvieron a separarse.
 */

const contrato = (plan: Plan) => contratoDePedido({ plan });

const datosBase = (): DatosInvitacion =>
  ({
    titulo: "Mia", subtitulo: "", frase: "", fechaEvento: "2027-01-10", horaEvento: "19:00",
    lugares: [], dressCode: "", paleta: "dorado_negro", historia: "", cronograma: [], regalos: [],
    rsvp: { whatsapp: "", fechaLimite: "", acompanantes: true },
    secciones: { historia: false, galeria: false, cronograma: false, regalos: false, rsvp: false, padrinos: false, notas: false },
  }) as DatosInvitacion;

const regalo = (seccion: string): Cortesia => ({ seccion, origen: "regalo", monto: null, nota: "", por: null, en: "" });

/* ---------- El catálogo es coherente con los planes ---------- */

test("toda capacidad que una sección nombra existe en algún plan", () => {
  const existentes = new Set(Object.values(CATALOGO).flatMap((f) => f.capacidades.map((c) => c.id)));
  // Capacidades que ya no se venden pero siguen en los contratos congelados de pedidos viejos:
  // la sección las nombra a propósito para que esos clientes no pierdan su galería.
  const VENDIDAS_ANTES = new Set(["galeria_15"]);
  for (const s of SECCIONES) {
    for (const c of s.capacidades) {
      if (VENDIDAS_ANTES.has(c)) continue;
      assert.ok(existentes.has(c), `${s.id} nombra «${c}», que ningún plan tiene`);
    }
  }
});

test("los ids de sección no se repiten", () => {
  assert.equal(new Set(SECCIONES.map((s) => s.id)).size, SECCIONES.length);
});

test("desde qué plan va cada sección (las decisiones comerciales)", () => {
  const esperado: Record<string, Plan> = {
    portada: "esencial", cuenta_regresiva: "esencial", detalles: "esencial", dress_code: "esencial", calendario: "esencial",
    rsvp: "popular", historia: "popular", galeria: "popular", musica: "popular",
    // Decidido el 2026-12-02: estas cuatro, desde Popular.
    padrinos: "popular", notas: "popular", sobre: "popular", rsvp_preguntas: "popular",
    cronograma: "premium", regalos: "premium", video_portada: "luxury",
  };
  for (const [id, plan] of Object.entries(esperado)) {
    assert.equal(planMinimoDe(seccionPorId(id)!), plan, id);
  }
});

/* ---------- Un plan no es otro ---------- */

test("Esencial no incluye ninguna sección conmutable", () => {
  const c = contrato("esencial");
  for (const s of SECCIONES_CONMUTABLES) assert.equal(seccionDisponible(c, s.id), false, s.id);
});

test("cada plan incluye lo del anterior y algo más", () => {
  const cuenta = (p: Plan) => seccionesDelPedido(contrato(p)).length;
  assert.ok(cuenta("esencial") < cuenta("popular"));
  assert.ok(cuenta("popular") < cuenta("premium"));
  assert.ok(cuenta("premium") < cuenta("luxury"));

  const ids = (p: Plan) => new Set(seccionesDelPedido(contrato(p)).map((s) => s.id));
  for (const s of ids("popular")) assert.ok(ids("premium").has(s), `Premium pierde ${s}`);
  for (const s of ids("premium")) assert.ok(ids("luxury").has(s), `Luxury pierde ${s}`);
});

test("Popular no trae cronograma ni regalos; Premium sí", () => {
  assert.equal(seccionDisponible(contrato("popular"), "cronograma"), false);
  assert.equal(seccionDisponible(contrato("popular"), "regalos"), false);
  assert.equal(seccionDisponible(contrato("premium"), "cronograma"), true);
  assert.equal(seccionDisponible(contrato("premium"), "regalos"), true);
  assert.equal(seccionDisponible(contrato("premium"), "video_portada"), false);
  assert.equal(seccionDisponible(contrato("luxury"), "video_portada"), true);
});

/* ---------- El contrato congelado manda ---------- */

test("lo contratado no se mueve: la foto manda sobre el catálogo de hoy", () => {
  const foto = snapshotDeContrato("premium", new Date());
  // Un Premium de ayer, cuando «regalos» todavía no era parte del plan:
  foto.capacidades = foto.capacidades.filter((c) => c.id !== "regalos");
  const c = contratoDePedido({ plan: "premium", capacidades_contratadas: foto });
  assert.equal(seccionDisponible(c, "regalos"), false);
  assert.equal(seccionDisponible(c, "cronograma"), true);
});

test("una foto anterior a las cuatro secciones nuevas las toma del plan de hoy", () => {
  const foto = snapshotDeContrato("popular", new Date());
  foto.capacidades = foto.capacidades.filter(
    (c) => !["padrinos", "notas_avisos", "sobre_apertura", "rsvp_preguntas"].includes(c.id)
  );
  const popular = contratoDePedido({ plan: "popular", capacidades_contratadas: foto });
  for (const id of ["padrinos", "notas", "sobre", "rsvp_preguntas"] as const) {
    assert.equal(seccionDisponible(popular, id), true, `Popular de ayer pierde ${id}`);
  }

  const fotoEsencial = snapshotDeContrato("esencial", new Date());
  const esencial = contratoDePedido({ plan: "esencial", capacidades_contratadas: fotoEsencial });
  assert.equal(seccionDisponible(esencial, "padrinos"), false, "Esencial no la gana por estar sin nombrar");
});

/* ---------- Cortesías ---------- */

test("una cortesía habilita la sección sin cambiar el plan", () => {
  const c = contrato("popular");
  assert.equal(origenDeSeccion(c, seccionPorId("cronograma")!, []), null);
  assert.equal(origenDeSeccion(c, seccionPorId("cronograma")!, [regalo("cronograma")]), "cortesia");
  assert.equal(origenDeSeccion(c, seccionPorId("rsvp")!, [regalo("cronograma")]), "plan");
  assert.equal(c.plan, "popular");
});

test("sanearCortesias deja solo lo válido", () => {
  const limpia = sanearCortesias([
    { seccion: "cronograma", origen: "cobrada", monto: 500, nota: "x".repeat(999), por: "a@b.c", en: "2026-12-02" },
    { seccion: "cronograma", origen: "regalo" },            // repetida
    { seccion: "portada", origen: "regalo" },                // fija: no se regala
    { seccion: "inventada", origen: "regalo" },
    { seccion: "regalos", origen: "cobrada", monto: -5 },    // cobrada sin monto válido → regalo
    null, 4,
  ]);
  assert.deepEqual(limpia.map((c) => c.seccion), ["cronograma", "regalos"]);
  assert.equal(limpia[0].monto, 500);
  assert.equal(limpia[0].nota.length, 200);
  assert.equal(limpia[1].origen, "regalo");
  assert.equal(limpia[1].monto, null);
  assert.deepEqual(sanearCortesias("no"), []);
});

/* ---------- La invitación nace con lo que su pedido tiene ---------- */

test("una invitación Esencial nace sin confirmación, galería, sobre ni música", () => {
  const d = aplicarSeccionesDelPedido(
    { ...datosBase(), secciones: { ...datosBase().secciones, rsvp: true, galeria: true }, efectos: { sobre: true, textura: true, musica: true, videoPortada: true } },
    contrato("esencial")
  );
  assert.equal(d.secciones.rsvp, false);
  assert.equal(d.secciones.galeria, false);
  assert.equal(d.efectos?.sobre, false);
  assert.equal(d.efectos?.musica, false);
  assert.equal(d.efectos?.videoPortada, false);
  assert.equal(d.efectos?.textura, true, "la textura es estilo, no una sección");
});

test("una invitación Popular conserva sus secciones y apaga las de Premium", () => {
  const d = aplicarSeccionesDelPedido(
    { ...datosBase(), secciones: { ...datosBase().secciones, rsvp: true, galeria: true, cronograma: true, regalos: true } },
    contrato("popular")
  );
  assert.equal(d.secciones.rsvp, true);
  assert.equal(d.secciones.galeria, true);
  assert.equal(d.secciones.cronograma, false);
  assert.equal(d.secciones.regalos, false);
});

test("con una cortesía, la sección sobrevive al aplicar el plan", () => {
  const d = aplicarSeccionesDelPedido(
    { ...datosBase(), secciones: { ...datosBase().secciones, cronograma: true } },
    contrato("popular"),
    [regalo("cronograma")]
  );
  assert.equal(d.secciones.cronograma, true);
});

test("apagar las preguntas extra las quita; encenderlas no inventa ninguna", () => {
  const conPreguntas = { ...datosBase(), rsvp: { ...datosBase().rsvp, preguntas: [{ id: "menu", texto: "¿Menú?", tipo: "texto" as const }] } };
  const s = seccionPorId("rsvp_preguntas")!;
  assert.equal(seccionActiva(conPreguntas, s), true);
  assert.deepEqual(conSeccion(conPreguntas, s, false).rsvp.preguntas, []);
  assert.equal(seccionActiva(conSeccion(datosBase(), s, true), s), false);
});

/* ---------- El servidor hace cumplir (sin tocar lo existente) ---------- */

test("encender una sección fuera del plan se rechaza", () => {
  const nuevos = { ...datosBase(), secciones: { ...datosBase().secciones, cronograma: true } };
  const malas = seccionesNoPermitidas(contrato("popular"), [], datosBase(), nuevos);
  assert.deepEqual(malas.map((s) => s.id), ["cronograma"]);
});

test("lo que ya estaba encendido se respeta: nada retroactivo", () => {
  const antes = { ...datosBase(), secciones: { ...datosBase().secciones, cronograma: true } };
  const malas = seccionesNoPermitidas(contrato("popular"), [], antes, antes);
  assert.deepEqual(malas, []);
});

test("con cortesía registrada, encenderla se permite", () => {
  const nuevos = { ...datosBase(), secciones: { ...datosBase().secciones, cronograma: true } };
  assert.deepEqual(seccionesNoPermitidas(contrato("popular"), [regalo("cronograma")], datosBase(), nuevos), []);
});

test("apagar una sección nunca se rechaza", () => {
  const antes = { ...datosBase(), secciones: { ...datosBase().secciones, cronograma: true } };
  assert.deepEqual(seccionesNoPermitidas(contrato("esencial"), [], antes, datosBase()), []);
});

test("una invitación nueva (sin datos previos) también se revisa", () => {
  const sinEfectos = { sobre: false, textura: true, musica: false, videoPortada: false };
  const nuevos = { ...datosBase(), efectos: sinEfectos, secciones: { ...datosBase().secciones, rsvp: true } };
  assert.deepEqual(seccionesNoPermitidas(contrato("esencial"), [], null, nuevos).map((s) => s.id), ["rsvp"]);
  // Sin efectos escritos rigen los de por defecto (sobre y video, encendidos): en
  // Esencial tampoco entran. Por eso el generador aplica el plan al nacer.
  const crudos = { ...datosBase(), secciones: { ...datosBase().secciones, rsvp: true } };
  assert.deepEqual(
    seccionesNoPermitidas(contrato("esencial"), [], null, crudos).map((s) => s.id).sort(),
    ["rsvp", "sobre", "video_portada"]
  );
});

test("el sobre y el video también cuentan como secciones del plan", () => {
  const conSobre = { ...datosBase(), efectos: { sobre: true, textura: true, musica: false, videoPortada: false } };
  const sinSobre = { ...datosBase(), efectos: { sobre: false, textura: true, musica: false, videoPortada: false } };
  assert.deepEqual(seccionesNoPermitidas(contrato("esencial"), [], sinSobre, conSobre).map((s) => s.id), ["sobre"]);
  const conVideo = { ...sinSobre, efectos: { ...sinSobre.efectos, videoPortada: true } };
  assert.deepEqual(seccionesNoPermitidas(contrato("premium"), [], sinSobre, conVideo).map((s) => s.id), ["video_portada"]);
});

/* ---------- Para el editor ---------- */

test("el editor sabe de dónde viene cada sección y desde qué plan se ofrece", () => {
  const estado = estadoDeSecciones(contrato("popular"), [regalo("cronograma")], datosBase());
  const de = (id: string) => estado.find((e) => e.seccion.id === id)!;
  assert.equal(de("rsvp").origen, "plan");
  assert.equal(de("cronograma").origen, "cortesia");
  assert.equal(de("cronograma").cortesia?.origen, "regalo");
  assert.equal(de("regalos").origen, null);
  assert.equal(de("regalos").desdePlan, "premium");
  assert.equal(de("rsvp").activa, false);
});

test("cada plan incluye TODAS las capacidades del anterior", () => {
  const orden: Plan[] = ["esencial", "popular", "premium", "luxury"];
  for (let i = 0; i < orden.length - 1; i++) {
    const abajo = CATALOGO[orden[i]].capacidades.map((c) => c.id);
    const arriba = new Set(CATALOGO[orden[i + 1]].capacidades.map((c) => c.id));
    for (const id of abajo) {
      // Las de imágenes se reemplazan al subir de plan: 1 (Esencial) → 5 (Popular) → 10 (Premium) → sin límite (Luxury).
      if (["foto_principal", "galeria_5", "galeria_10"].includes(id)) continue;
      assert.ok(arriba.has(id), `${orden[i + 1]} no incluye «${id}», que sí tiene ${orden[i]}`);
    }
  }
});
