import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { SupabaseClient } from "@supabase/supabase-js";

import {
  esperaEnPalabras, leerConfigConfirmaciones, minutosDeBloqueo, normalizarUsuario, problemaDeConfirmaciones,
  problemaDeNumero, problemaDePin, problemaDeUsuario, revisarAcceso, sanearRespuestasConfirmaciones,
  whatsappParaLaInvitacion,
} from "@/lib/acceso-anfitrion";
import { derivarDatosInvitacion } from "@/lib/invitacion";

process.env.SUPABASE_SECRET_KEY = "clave-secreta-de-prueba";
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:9";
const { entrarConPin, guardarAcceso, hashearPin, verificarPin } = await import("@/lib/acceso-anfitrion-servidor");

/**
 * EL ACCESO SENCILLO DEL ANFITRIÓN (usuario + PIN de 4 o 6 dígitos)
 * Lo que sostiene un PIN corto: el freno de intentos (lo prueba supabase/probar-acceso-anfitrion.sql
 * contra la base real), el hash con clave de servidor y que el PIN no se guarde en ninguna parte.
 */

// ---------- Usuario ----------
test("normalizarUsuario: sin acentos, minúsculas y sin espacios en los bordes", () => {
  assert.equal(normalizarUsuario("  María Pérez "), "maria.perez");
  assert.equal(normalizarUsuario("ANA_y-Luis"), "ana_y-luis");
});

test("problemaDeUsuario: largo y caracteres", () => {
  assert.equal(problemaDeUsuario("ana.luis"), null);
  assert.equal(problemaDeUsuario("María Pérez"), null); // se normaliza solo
  assert.match(problemaDeUsuario("")!, /Elige/);
  assert.match(problemaDeUsuario("ab")!, /al menos 3/);
  assert.match(problemaDeUsuario("a".repeat(25))!, /hasta 24/);
  assert.match(problemaDeUsuario("ana@luis")!, /solo puede llevar/);
  assert.match(problemaDeUsuario("ana😀luis")!, /solo puede llevar/);
});

// ---------- PIN ----------
test("problemaDePin: 4 o 6 números", () => {
  for (const bueno of ["2468", "1357", "839204", "7413"]) assert.equal(problemaDePin(bueno), null, bueno);
  assert.match(problemaDePin("123")!, /4 o de 6/);
  assert.match(problemaDePin("12345")!, /4 o de 6/);
  assert.match(problemaDePin("1234567")!, /4 o de 6/);
  assert.match(problemaDePin("12a4")!, /solo números/);
  assert.match(problemaDePin("")!, /solo números/);
});

test("problemaDePin: rechaza solo lo que cualquiera prueba primero", () => {
  for (const obvio of ["0000", "1111", "1234", "4321", "0123", "123456", "654321", "111111", "000000", "7890", "8901"]) {
    assert.match(problemaDePin(obvio) ?? "", /fácil de adivinar/, obvio);
  }
  // Fácil de recordar sí; trivial no.
  for (const facil of ["1212", "2580", "1990", "2024", "1357"]) assert.equal(problemaDePin(facil), null, facil);
});

// ---------- Teléfono ----------
test("problemaDeNumero: dice qué falta", () => {
  assert.equal(problemaDeNumero("809-555-0101"), null);
  assert.equal(problemaDeNumero("(829) 555 0101"), null);
  assert.equal(problemaDeNumero("+1 809 555 0101"), null);
  assert.match(problemaDeNumero("")!, /Escribe tu teléfono/);
  assert.match(problemaDeNumero("abc")!, /con números/);
  assert.match(problemaDeNumero("809-555")!, /le faltan números: tiene 6/);
  assert.match(problemaDeNumero("1".repeat(16))!, /demasiados números/);
  assert.match(problemaDeNumero("", "tu WhatsApp")!, /Escribe tu WhatsApp/);
});

test("revisarAcceso: normaliza y dice en qué campo falló", () => {
  const ok = revisarAcceso({ usuario: " Ana.Luis ", telefono: "809-555-0101", pin: "2468" });
  assert.deepEqual(ok, { ok: true, usuario: "ana.luis", telefono: "18095550101", pin: "2468" });
  assert.deepEqual(revisarAcceso({ usuario: "a", telefono: "8095550101", pin: "2468" }), { ok: false, error: problemaDeUsuario("a")!, campo: "usuario" });
  assert.equal((revisarAcceso({ usuario: "ana", telefono: "55", pin: "2468" }) as { campo: string }).campo, "telefono");
  assert.equal((revisarAcceso({ usuario: "ana", telefono: "8095550101", pin: "1234" }) as { campo: string }).campo, "pin");
});

// ---------- Bloqueo ----------
test("minutosDeBloqueo: 15, 30, 60… con tope de un día (igual que la función SQL)", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7, 50].map(minutosDeBloqueo), [15, 30, 60, 120, 240, 480, 960, 1440, 1440]);
  assert.equal(minutosDeBloqueo(-3), 15);
  assert.equal(esperaEnPalabras(15), "15 minutos");
  assert.equal(esperaEnPalabras(0.2), "1 minutos");
  assert.equal(esperaEnPalabras(60), "1 hora");
  assert.equal(esperaEnPalabras(1440), "24 horas");
});

// ---------- Lo que el formulario guarda ----------
test("leerConfigConfirmaciones: lee sin fiarse de la forma", () => {
  assert.deepEqual(leerConfigConfirmaciones(undefined), { canal: null, whatsapp: "", usuario: "", telefono: "" });
  assert.deepEqual(leerConfigConfirmaciones("hola"), { canal: null, whatsapp: "", usuario: "", telefono: "" });
  const c = leerConfigConfirmaciones({ canal: "whatsapp", whatsapp: "809-555-0101", usuario: "X", telefono: 5 });
  assert.equal(c.canal, "whatsapp");
  assert.equal(c.whatsapp, "18095550101");
  assert.equal(leerConfigConfirmaciones({ canal: "paloma" }).canal, null);
  // Un número inservible no cuenta como número.
  assert.equal(leerConfigConfirmaciones({ canal: "whatsapp", whatsapp: "12" }).whatsapp, "");
});

test("sanearRespuestasConfirmaciones: nunca deja pasar un PIN ni claves desconocidas", () => {
  const limpio = sanearRespuestasConfirmaciones({
    otra: "se queda",
    config_rsvp: { canal: "panel", usuario: "ana", telefono: "8095550101", pin: "2468", pin2: "2468", password: "x", fecha_limite: "2026-05-01", acompanantes: "si" },
  }) as { otra: string; config_rsvp: Record<string, unknown> };
  assert.equal(limpio.otra, "se queda");
  assert.deepEqual(Object.keys(limpio.config_rsvp).sort(), ["acompanantes", "canal", "fecha_limite", "telefono", "usuario"]);
  assert.ok(!JSON.stringify(limpio).includes("2468"));
  assert.deepEqual(sanearRespuestasConfirmaciones(null), {});
  assert.deepEqual(sanearRespuestasConfirmaciones({ config_rsvp: "texto" }), { config_rsvp: {} });
});

test("problemaDeConfirmaciones: qué falta para cerrar la pregunta", () => {
  const vacio = leerConfigConfirmaciones(undefined);
  assert.match(problemaDeConfirmaciones(vacio, false)!, /Elige por dónde/);
  assert.match(problemaDeConfirmaciones({ ...vacio, canal: "whatsapp" }, false)!, /número de WhatsApp/);
  assert.equal(problemaDeConfirmaciones({ ...vacio, canal: "whatsapp", whatsapp: "18095550101" }, false), null);
  assert.match(problemaDeConfirmaciones({ ...vacio, canal: "panel" }, false)!, /Guardar mi acceso/);
  assert.equal(problemaDeConfirmaciones({ ...vacio, canal: "panel" }, true), null);
});

test("whatsappParaLaInvitacion: el panel no abre WhatsApp; WhatsApp usa el número elegido; lo viejo, el del pedido", () => {
  const base = leerConfigConfirmaciones(undefined);
  assert.equal(whatsappParaLaInvitacion({ ...base, canal: "panel" }, "18095550101"), "");
  assert.equal(whatsappParaLaInvitacion({ ...base, canal: "whatsapp", whatsapp: "18295550000" }, "18095550101"), "18295550000");
  assert.equal(whatsappParaLaInvitacion(base, "18095550101"), "18095550101");
  assert.equal(whatsappParaLaInvitacion(base, null), "");
});

test("la invitación nace con el canal elegido", () => {
  const con = (config: unknown, tel = "18095550101") => derivarDatosInvitacion("boda", { config_rsvp: config }, tel, null).datos.rsvp;
  assert.deepEqual({ w: con({ canal: "panel", usuario: "ana" }).whatsapp, c: con({ canal: "panel" }).canal }, { w: "", c: "panel" });
  assert.deepEqual({ w: con({ canal: "whatsapp", whatsapp: "829-555-0000" }).whatsapp, c: con({ canal: "whatsapp", whatsapp: "829-555-0000" }).canal }, { w: "18295550000", c: "whatsapp" });
  // Un formulario de antes: sin canal, todo como siempre.
  const viejo = derivarDatosInvitacion("boda", { config_rsvp: { fecha_limite: "2026-05-01" } }, "18095550101", null).datos.rsvp;
  assert.equal(viejo.whatsapp, "18095550101");
  assert.equal(viejo.canal, undefined);
});

// ---------- El PIN guardado ----------
test("hashearPin: no contiene el PIN, cada vez distinto y verificable", async () => {
  const h1 = await hashearPin("ana", "2468");
  const h2 = await hashearPin("ana", "2468");
  assert.match(h1, /^scrypt\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
  assert.notEqual(h1, h2); // sal distinta
  assert.ok(!h1.includes("2468"));
  assert.equal(await verificarPin("ana", "2468", h1), true);
  assert.equal(await verificarPin("ana", "2469", h1), false);
  assert.equal(await verificarPin("luis", "2468", h1), false); // el hash está atado al usuario
});

test("verificarPin: un hash dañado o ausente es simplemente «no»", async () => {
  for (const malo of [null, undefined, "", "xxx", "scrypt$zz", "scrypt$aa$bb$cc", "md5$aa$bb"]) {
    assert.equal(await verificarPin("ana", "2468", malo), false, String(malo));
  }
});

test("el hash depende de la clave del servidor: otra clave no valida el PIN", async () => {
  const h = await hashearPin("ana", "2468");
  process.env.ANFITRION_PIN_CLAVE = "otra-clave";
  try {
    assert.equal(await verificarPin("ana", "2468", h), false);
  } finally {
    delete process.env.ANFITRION_PIN_CLAVE;
  }
  assert.equal(await verificarPin("ana", "2468", h), true);
});

// ---------- guardarAcceso / entrarConPin con una base de mentira ----------
type Llamada = { tabla?: string; fn?: string; args?: unknown };

function baseFalsa(opciones: {
  rpc?: Record<string, unknown>;
  errorUpsert?: { code: string; message: string };
  token?: string | null;
}) {
  const llamadas: Llamada[] = [];
  const cadena = (tabla: string): unknown => {
    const c: Record<string, unknown> = {
      upsert: async (args: unknown) => {
        llamadas.push({ tabla, fn: "upsert", args });
        return { error: opciones.errorUpsert ?? null };
      },
      select: () => c, eq: () => c, not: () => c, order: () => c, limit: () => c,
      maybeSingle: async () => ({ data: opciones.token === null ? null : { token_lista: opciones.token ?? "tok123" } }),
    };
    return c;
  };
  const admin = {
    from: (tabla: string) => cadena(tabla),
    rpc: async (fn: string, args: unknown) => {
      llamadas.push({ fn, args });
      return { data: opciones.rpc?.[fn] ?? null, error: null };
    },
  } as unknown as SupabaseClient;
  return { admin, llamadas };
}

test("guardarAcceso: guarda el hash (nunca el PIN) y limpia los intentos", async () => {
  const { admin, llamadas } = baseFalsa({});
  const r = await guardarAcceso(admin, "pedido-1", { usuario: "Ana.Luis", telefono: "809-555-0101", pin: "2468" });
  assert.deepEqual(r, { ok: true, usuario: "ana.luis", telefono: "18095550101" });
  const fila = llamadas[0].args as Record<string, unknown>;
  assert.equal(fila.usuario, "ana.luis");
  assert.equal(fila.pin_largo, 4);
  assert.equal(fila.intentos_fallidos, 0);
  assert.equal(fila.bloqueado_hasta, null);
  assert.ok(!JSON.stringify(fila).includes("2468"));
  assert.equal(await verificarPin("ana.luis", "2468", fila.pin_hash as string), true);
});

test("guardarAcceso: un PIN de 6 guarda largo 6; datos malos ni tocan la base", async () => {
  const { admin, llamadas } = baseFalsa({});
  await guardarAcceso(admin, "p", { usuario: "ana", telefono: "8095550101", pin: "839204" });
  assert.equal((llamadas[0].args as { pin_largo: number }).pin_largo, 6);
  const otra = baseFalsa({});
  const mal = await guardarAcceso(otra.admin, "p", { usuario: "ana", telefono: "8095550101", pin: "1234" });
  assert.equal(mal.ok, false);
  assert.equal(otra.llamadas.length, 0);
});

test("guardarAcceso: un usuario repetido se dice en claro", async () => {
  const { admin } = baseFalsa({ errorUpsert: { code: "23505", message: "duplicate key" } });
  const r = await guardarAcceso(admin, "p", { usuario: "ana", telefono: "8095550101", pin: "2468" });
  assert.deepEqual(r, { ok: false, error: "Ese usuario ya lo usa otra persona. Elige otro.", campo: "usuario" });
});

test("entrarConPin: el PIN correcto entra y borra los intentos", async () => {
  const hash = await hashearPin("ana", "2468");
  const { admin, llamadas } = baseFalsa({ rpc: { intentar_acceso_anfitrion: [{ pedido_id: "p1", pin_hash: hash, permitido: true, espera_min: 0 }] } });
  const r = await entrarConPin(admin, " Ana ", "2468");
  assert.deepEqual(r, { ok: true, token: "tok123" });
  assert.deepEqual(llamadas.map((l) => l.fn), ["intentar_acceso_anfitrion", "acceso_anfitrion_correcto"]);
});

test("entrarConPin: PIN equivocado, usuario inexistente y bloqueado dan lo mismo y no borran intentos", async () => {
  const hash = await hashearPin("ana", "2468");
  const casos: Record<string, unknown> = {
    "PIN equivocado": [{ pedido_id: "p1", pin_hash: hash, permitido: true, espera_min: 0 }],
    "usuario inexistente": [],
    "bloqueado": [{ pedido_id: "p1", pin_hash: null, permitido: false, espera_min: 15 }],
  };
  for (const [caso, filas] of Object.entries(casos)) {
    const { admin, llamadas } = baseFalsa({ rpc: { intentar_acceso_anfitrion: filas } });
    assert.deepEqual(await entrarConPin(admin, "ana", "9999"), { ok: false }, caso);
    assert.ok(!llamadas.some((l) => l.fn === "acceso_anfitrion_correcto"), caso);
  }
  // Y un bloqueado que acierta el PIN tampoco entra: ni se compara.
  const { admin } = baseFalsa({ rpc: { intentar_acceso_anfitrion: [{ pedido_id: "p1", pin_hash: null, permitido: false, espera_min: 15 }] } });
  assert.deepEqual(await entrarConPin(admin, "ana", "2468"), { ok: false });
});

test("entrarConPin: entradas con mala forma ni tocan la base", async () => {
  for (const [u, p] of [["", "2468"], ["ana", ""], ["ana", "12"], ["ana", "abcd"], ["ana", "1234567"], ["a b!", "2468"]]) {
    const { admin, llamadas } = baseFalsa({});
    assert.deepEqual(await entrarConPin(admin, u, p), { ok: false }, `${u}/${p}`);
    assert.equal(llamadas.length, 0, `${u}/${p}`);
  }
});

test("entrarConPin: sin invitación todavía entra, pero sin dirección", async () => {
  const hash = await hashearPin("ana", "2468");
  const { admin } = baseFalsa({ token: null, rpc: { intentar_acceso_anfitrion: [{ pedido_id: "p1", pin_hash: hash, permitido: true, espera_min: 0 }] } });
  assert.deepEqual(await entrarConPin(admin, "ana", "2468"), { ok: true, token: null });
});

// ---------- Todo está conectado ----------
const leer = (ruta: string) => readFileSync(new URL(`../src/${ruta}`, import.meta.url), "utf8");

test("conexión: el formulario no guarda PIN en las respuestas y exige la elección al cerrar", () => {
  const api = leer("app/api/formulario/[token]/route.ts");
  assert.match(api, /sanearRespuestasConfirmaciones\(body\.respuestas\)/); // autosave
  assert.match(api, /respuestasFinales = sanearRespuestasConfirmaciones/); // cierre
  assert.match(api, /problemaDeConfirmaciones\(config, !!acceso\)/);
  assert.match(api, /delete\(\)\.eq\("pedido_id"/); // eligió WhatsApp: se borra el acceso
  const asistente = leer("components/formulario/Asistente.tsx");
  assert.match(asistente, /problemaDeConfirmaciones\(leerConfigConfirmaciones/);
  assert.match(asistente, /<CampoRsvp/);
});

test("conexión: el PIN solo viaja por su ruta, con freno, y la puerta contesta igual a todo fallo", () => {
  const acceso = leer("app/api/formulario/[token]/acceso/route.ts");
  assert.match(acceso, /limitarCompartido/);
  assert.match(acceso, /estado === "completado"/);
  const entrar = leer("app/api/anfitrion/entrar/route.ts");
  assert.match(entrar, /limitarCompartido/);
  assert.equal((entrar.match(/error: FALLO/g) ?? []).length, 2);
  assert.match(entrar, /no-store/);
});

test("conexión: la invitación sin WhatsApp muestra el RSVP si eligió el panel, y no ofrece WhatsApp", () => {
  assert.match(leer("components/invitacion/base/Secciones.tsx"), /canal !== "panel"/);
  // Los botones de WhatsApp salen de la lista de números: sin números (eligió el panel), no hay ninguno.
  assert.match(leer("components/invitacion/base/Piezas.tsx"), /!esBorrador &&\s+lista\.map/);
});

test("conexión: el equipo ve el canal y desbloquea con permiso, sin ver nunca el PIN", () => {
  const accion = leer("lib/acciones-acceso-anfitrion.ts");
  assert.match(accion, /exigirPermiso\(supabase, "gestionar_cuentas"\)/);
  assert.match(accion, /registrarAccion\(supabase, quien, "acceso_anfitrion\.desbloquear"/);
  const pagina = leer("app/panel/pedidos/[id]/page.tsx");
  assert.match(pagina, /<AccesoDelAnfitrion/);
  assert.ok(!/pin_hash/.test(pagina), "la ficha no debe leer el hash");
});
