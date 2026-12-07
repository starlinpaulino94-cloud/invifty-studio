import test from "node:test";
import assert from "node:assert/strict";

import {
  leerInvitadosPegados, validarCambiosDeInvitado, limpiarTelefono, enlaceWhatsApp, estadoDeInvitado, personasDeInvitado,
  filtrarInvitados, csvDeInvitados, type InvitadoCompleto, type RespuestaDeInvitado,
} from "@/lib/invitados";
import { etiquetaDeMesa, siguienteNumeroDeMesa, ordenarMesas, planoDeMesas, planoEnTexto } from "@/lib/plano-de-mesas";

const inv = (id: string, nombre: string, o: Partial<InvitadoCompleto> = {}): InvitadoCompleto => ({
  id, nombre, nombre_normalizado: nombre.toLowerCase(), personas: 1, telefono: null, nota: null, grupo: null, mesa_id: null, hogar_id: null, ...o,
});

test("pegar una lista: un nombre por línea, y «x4», «(3)» o «+2» dicen cuántas personas son", () => {
  const r = leerInvitadosPegados("Familia Pérez x4\nJuan Gómez (3)\nMaría Díaz +2\nPedro\nana, Luis; Luis");
  assert.deepEqual(r, [
    { nombre: "Familia Pérez", personas: 4 },
    { nombre: "Juan Gómez", personas: 3 },
    { nombre: "María Díaz", personas: 3 },
    { nombre: "Pedro", personas: 1 },
    { nombre: "ana", personas: 1 },
    { nombre: "Luis", personas: 1 },
  ]);
  assert.deepEqual(leerInvitadosPegados("Mesa x 99"), [{ nombre: "Mesa", personas: 20 }], "el tope por fila es 20");
  assert.deepEqual(leerInvitadosPegados("x4"), [{ nombre: "x4", personas: 1 }], "sin nombre antes del sufijo, es el nombre");
  assert.deepEqual(leerInvitadosPegados(""), []);
  assert.equal(leerInvitadosPegados("Ana\nLuis\nPedro\nCarla", 2).length, 2);
  assert.deepEqual(leerInvitadosPegados("a\nb"), [], "un nombre de una letra no es un nombre");
});

test("editar un invitado: valida solo lo que viene", () => {
  const ok = validarCambiosDeInvitado({ nombre: "  José   Pérez ", personas: 3, telefono: "809-555-1234", nota: "sin gluten", grupo: "Familia novia" });
  assert.equal(ok.ok && ok.cambios.nombre, "José Pérez");
  assert.equal(ok.ok && ok.cambios.nombre_normalizado, "jose perez");
  assert.equal(ok.ok && ok.cambios.personas, 3);
  assert.deepEqual(validarCambiosDeInvitado({ nota: "" }), { ok: true, cambios: { nota: null } });
  const mal = (b: Record<string, unknown>) => { const r = validarCambiosDeInvitado(b); return r.ok ? null : r.error; };
  assert.match(mal({ nombre: "a" })!, /nombre/);
  assert.match(mal({ personas: 0 })!, /personas/);
  assert.match(mal({ personas: 21 })!, /personas/);
  assert.match(mal({ personas: 2.5 })!, /personas/);
  assert.match(mal({ telefono: "abc" })!, /teléfono/);
  assert.match(mal({})!, /nada que cambiar/);
  assert.equal(limpiarTelefono("+1 (809) 555-1234 ext"), "+1 (809) 555-1234", "las letras sobran");
  assert.equal(limpiarTelefono("12"), null);
});

test("WhatsApp: un número dominicano de 10 dígitos lleva el 1; sin teléfono no hay enlace", () => {
  assert.equal(enlaceWhatsApp("809-555-1234", "Hola"), "https://wa.me/18095551234?text=Hola");
  assert.equal(enlaceWhatsApp("+34 600 123 456", "a b"), "https://wa.me/34600123456?text=a%20b");
  assert.equal(enlaceWhatsApp(null, "x"), null);
  assert.equal(enlaceWhatsApp("123", "x"), null);
});

test("sillas por invitado: lo confirmado manda; sin respuesta se reserva; si no viene, cero", () => {
  const i = inv("1", "Familia Pérez", { personas: 4 });
  assert.equal(personasDeInvitado(i, null), 4);
  assert.equal(personasDeInvitado(i, { asiste: true, cantidad: 3 }), 3);
  assert.equal(personasDeInvitado(i, { asiste: false, cantidad: 0 }), 0);
  assert.equal(estadoDeInvitado(null), "sin_responder");
  assert.equal(estadoDeInvitado({ asiste: true, cantidad: 1 }), "viene");
  assert.equal(estadoDeInvitado({ asiste: false, cantidad: 0 }), "no_viene");
});

test("filtrar: por búsqueda (sin acentos), por respuesta y por «sin mesa» (la mesa del hogar cuenta)", () => {
  const lista = [inv("1", "José Pérez"), inv("2", "Ana", { grupo: "Trabajo" }), inv("3", "Luis", { mesa_id: "m1" }), inv("4", "Carla", { hogar_id: "h1" })];
  const respuestas = new Map<string, RespuestaDeInvitado>([["ana", { asiste: true, cantidad: 2 }]]);
  const f = (filtro: Parameters<typeof filtrarInvitados>[1]["filtro"], busqueda = "") =>
    filtrarInvitados(lista, { filtro, busqueda, respuestas, mesaDeHogar: (h) => (h === "h1" ? "m2" : null) }).map((x) => x.id);
  assert.deepEqual(f("todos", "jose"), ["1"]);
  assert.deepEqual(f("todos", "trabajo"), ["2"]);
  assert.deepEqual(f("viene"), ["2"]);
  assert.deepEqual(f("sin_responder"), ["1", "3", "4"]);
  assert.deepEqual(f("sin_mesa"), ["1", "2"], "Luis tiene mesa propia y Carla la de su hogar");
});

test("CSV de invitados: BOM, comas escapadas y nada que Excel lea como fórmula", () => {
  const csv = csvDeInvitados([
    { nombre: "=HYPERLINK(\"x\")", personas: 2, estado: "viene", confirmadas: 2, mesa: "Mesa 1", grupo: "Familia, novia", telefono: "809-555-1234", nota: null },
    { nombre: "Ana", personas: 1, estado: "sin_responder", confirmadas: null, mesa: "", grupo: null, telefono: null, nota: "sin gluten" },
  ]);
  assert.ok(csv.startsWith("\uFEFFNombre,Personas invitadas,Respuesta"));
  assert.match(csv, /"'=HYPERLINK\(""x""\)"/);
  assert.match(csv, /"Familia, novia"/);
  assert.match(csv, /\r\nAna,1,Sin responder,,,,,sin gluten$/);
});

/* ---------------- Mesas ---------------- */

test("etiqueta y numeración de mesas", () => {
  assert.equal(etiquetaDeMesa({ numero: 3, nombre: "Mesa 3" }), "Mesa 3");
  assert.equal(etiquetaDeMesa({ numero: 1, nombre: "Los novios" }), "Mesa 1 · Los novios");
  assert.equal(etiquetaDeMesa({ numero: null, nombre: "VIP" }), "VIP");
  assert.equal(siguienteNumeroDeMesa([]), 1);
  assert.equal(siguienteNumeroDeMesa([1, 2, 4]), 3, "rellena el hueco");
  assert.equal(siguienteNumeroDeMesa([null, 1]), 2);
  assert.deepEqual(ordenarMesas([{ numero: 10, nombre: "a" }, { numero: 2, nombre: "b" }, { numero: null, nombre: "z" }]).map((m) => m.numero), [2, 10, null]);
});

test("el plano: hogares e invitados sueltos en su mesa, con sillas reales y sobrecupo", () => {
  const mesas = [{ id: "m2", numero: 2, nombre: "Mesa 2", capacidad: 4 }, { id: "m1", numero: 1, nombre: "Los novios", capacidad: 6 }];
  const hogares = [{ id: "h1", nombre: "Familia Gómez", cupo: 3, mesa_id: "m1" }, { id: "h2", nombre: "Los primos", cupo: 5, mesa_id: null }];
  const invitados = [
    inv("1", "Ana", { mesa_id: "m1" }),
    inv("2", "Familia Pérez", { personas: 4, mesa_id: "m2" }),
    inv("3", "Luis", { mesa_id: "m2" }),
    inv("4", "Carla", { hogar_id: "h1" }),                  // con hogar: no se cuenta aparte
    inv("5", "Pedro"),                                       // sin mesa
    inv("6", "Sofía", { personas: 2 }),                      // sin mesa pero dijo que no viene
  ];
  const respuestas = new Map<string, RespuestaDeInvitado>([["familia pérez", { asiste: true, cantidad: 3 }], ["sofía", { asiste: false, cantidad: 0 }]]);
  const p = planoDeMesas({ mesas, hogares, invitados, confirmadosPorHogar: {}, respondieron: new Set(), respuestas });
  assert.deepEqual(p.mesas.map((m) => m.numero), [1, 2], "ordenadas por número");
  assert.equal(p.mesas[0].personas, 3 + 1, "hogar Gómez (cupo 3 reservado) + Ana");
  assert.equal(p.mesas[1].personas, 3 + 1, "Pérez confirmó 3 + Luis");
  assert.equal(p.mesas[1].sobrecupo, false);
  assert.equal(p.mesas[1].libres, 0);
  assert.deepEqual(p.hogaresSinMesa.map((h) => h.id), ["h2"]);
  assert.deepEqual(p.invitadosSinMesa.map((i) => i.id), ["5"], "Sofía no viene: no necesita silla; Carla va con su hogar");
  assert.deepEqual(p.totales, { capacidad: 10, sentadas: 8, porSentar: 5 + 1 });

  const apretada = planoDeMesas({ mesas: [{ id: "m", numero: 1, nombre: "Mesa 1", capacidad: 2 }], hogares: [], invitados: [inv("1", "Fam", { personas: 5, mesa_id: "m" })], confirmadosPorHogar: {}, respondieron: new Set(), respuestas: new Map() });
  assert.equal(apretada.mesas[0].sobrecupo, true);
});

test("el plano en texto lleva números y nombres, y nada de teléfonos", () => {
  const mesas = [{ id: "m1", numero: 1, nombre: "Los novios", capacidad: 6 }];
  const p = planoDeMesas({
    mesas, hogares: [], invitados: [inv("1", "Ana", { mesa_id: "m1", telefono: "809-555-1234" }), inv("2", "Luis", { personas: 2 })],
    confirmadosPorHogar: {}, respondieron: new Set(), respuestas: new Map(),
  });
  const t = planoEnTexto(p, "Boda de Ana");
  assert.match(t, /\*Mesa 1 · Los novios\* \(1\/6\)/);
  assert.match(t, /· Ana/);
  assert.match(t, /Sin mesa todavía:\*\n {2}· Luis/);
  assert.doesNotMatch(t, /809/);
});
