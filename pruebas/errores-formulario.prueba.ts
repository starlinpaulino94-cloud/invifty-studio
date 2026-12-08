import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";

import path from "node:path";

import { esErrorDeNavegacion, esErrorDeUsuario, mensajeParaPersona } from "@/lib/errores-formulario";
import { leerTelefonoOpcional, problemaDeTelefono } from "@/lib/telefono";

const raiz = path.resolve(import.meta.dirname, "..");

test("teléfono: dice QUÉ corregir, no solo «obligatorio»", () => {
  assert.match(problemaDeTelefono("")!, /Escribe el WhatsApp/);
  assert.match(problemaDeTelefono("   ")!, /Escribe el WhatsApp/);
  assert.match(problemaDeTelefono("no tiene")!, /no tiene ningún número/);
  assert.match(problemaDeTelefono("829-451")!, /faltan números: tiene 6/);
  assert.match(problemaDeTelefono("1234567890123456789")!, /demasiado largo/);
});

test("teléfono: los formatos de siempre se aceptan", () => {
  assert.equal(problemaDeTelefono("829-451-5842"), null);
  assert.equal(problemaDeTelefono("(809) 555 0101"), null);
  assert.equal(problemaDeTelefono("18294515842"), null);
  assert.equal(problemaDeTelefono("+1 829 451 5842"), null);
  assert.equal(problemaDeTelefono("+34 612 345 678"), null); // un número extranjero
});

test("teléfono: el texto escrito se recorta en el aviso", () => {
  const largo = "x".repeat(200);
  assert.ok(problemaDeTelefono(largo)!.length < 200);
});

test("navegación: redirect y notFound de Next NO son errores y deben pasar", () => {
  assert.equal(esErrorDeNavegacion(Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/panel/pedidos/x;307;" })), true);
  assert.equal(esErrorDeNavegacion(Object.assign(new Error("x"), { digest: "NEXT_NOT_FOUND" })), true);
  assert.equal(esErrorDeNavegacion(Object.assign(new Error("x"), { digest: "NEXT_HTTP_ERROR_FALLBACK;404" })), true);
  assert.equal(esErrorDeNavegacion(new Error("Escribe el nombre")), false);
  assert.equal(esErrorDeNavegacion(Object.assign(new Error("x"), { digest: "1234567" })), false);
  assert.equal(esErrorDeNavegacion(null), false);
  assert.equal(esErrorDeNavegacion("NEXT_REDIRECT"), false);
});

test("usuario: lo corregible se muestra; un fallo del sistema se anota", () => {
  assert.equal(esErrorDeUsuario(new Error("Escribe el nombre completo del cliente.")), true);
  assert.equal(esErrorDeUsuario(new Error("Tu rol (lectura) no permite esta acción (crear_pedidos).")), true);
  assert.equal(esErrorDeUsuario(new Error("Ese WhatsApp ya es de «Camila». ¿Es la misma persona?")), true);
  assert.equal(esErrorDeUsuario(new Error("No se pudo crear el pedido: duplicate key value violates unique constraint")), false);
  assert.equal(esErrorDeUsuario(new Error("fetch failed")), false);
  assert.equal(esErrorDeUsuario(new Error('Could not find the "canal" column in the schema cache')), false);
  assert.equal(esErrorDeUsuario("texto suelto"), false);
});

test("mensaje: nunca sale vacío ni enorme", () => {
  assert.equal(mensajeParaPersona(new Error("  Hola  ")), "Hola");
  assert.equal(mensajeParaPersona(new Error("")), "No se pudo completar. Inténtalo de nuevo.");
  assert.equal(mensajeParaPersona(undefined), "No se pudo completar. Inténtalo de nuevo.");
  assert.equal(mensajeParaPersona(new Error("x".repeat(1000))).length, 400);
  assert.match(mensajeParaPersona(new Error("Sin sesión")), /sesión se cerró.*entra de nuevo/i);
});

test("el alta de pedidos usa la puerta que devuelve el error, no la que lo lanza", () => {
  const pagina = readFileSync(path.join(raiz, "src/app/panel/pedidos/nuevo/page.tsx"), "utf8");
  assert.doesNotMatch(pagina, /action=\{crearPedido\}/, "el formulario volvió a lanzar errores a la pantalla genérica");
  assert.match(pagina, /<FormularioNuevoPedido>/);

  const formulario = readFileSync(path.join(raiz, "src/components/panel/FormularioNuevoPedido.tsx"), "utf8");
  assert.match(formulario, /crearPedidoDesdeFormulario/);
  assert.match(formulario, /preventDefault/, "sin esto React vacía los campos al fallar");
  assert.match(formulario, /disabled=\{pendiente\}/, "el doble clic podría crear dos pedidos");

  const acciones = readFileSync(path.join(raiz, "src/lib/acciones.ts"), "utf8");
  const puerta = /export async function crearPedidoDesdeFormulario[\s\S]*?\n\}\n/.exec(acciones)?.[0] ?? "";
  assert.match(puerta, /esErrorDeNavegacion\(e\)\) throw e/, "se tragaría el redirect y el pedido creado no abriría su ficha");
  assert.match(puerta, /return \{ error: mensajeParaPersona\(e\) \}/);
});

/* ---- WhatsApp opcional ---- */

test("whatsapp opcional: vacío es «sin número» (null, nunca '')", () => {
  assert.deepEqual(leerTelefonoOpcional(""), { telefono: null });
  assert.deepEqual(leerTelefonoOpcional("   "), { telefono: null });
  assert.deepEqual(leerTelefonoOpcional("\n\t"), { telefono: null });
});

test("whatsapp opcional: si se escribe, se normaliza y se valida", () => {
  assert.deepEqual(leerTelefonoOpcional("829-451-5842"), { telefono: "18294515842" });
  assert.deepEqual(leerTelefonoOpcional("(809) 555 0101"), { telefono: "18095550101" });
  assert.deepEqual(leerTelefonoOpcional("+1 829 451 5842"), { telefono: "18294515842" });
  const corto = leerTelefonoOpcional("829-45");
  assert.ok("error" in corto && /faltan números/.test(corto.error));
  const letras = leerTelefonoOpcional("no tengo");
  assert.ok("error" in letras && /ningún número/.test(letras.error));
});

test("el alta de pedidos no pide WhatsApp ni en el formulario ni en el servidor", () => {
  const campo = readFileSync(path.join(raiz, "src/components/panel/CampoCliente.tsx"), "utf8");
  assert.doesNotMatch(campo, /name="telefono"[^>]*required/, "el campo del WhatsApp volvió a ser obligatorio");
  assert.match(campo, /WhatsApp[\s\S]{0,80}opcional/);

  const ficha = readFileSync(path.join(raiz, "src/components/panel/EditarFicha.tsx"), "utf8");
  assert.doesNotMatch(ficha, /name="telefono"[^>]*required/);

  const acciones = readFileSync(path.join(raiz, "src/lib/acciones.ts"), "utf8");
  assert.doesNotMatch(acciones, /!nombre \|\| !telefono/, "el servidor volvió a exigir el WhatsApp");
  assert.match(acciones, /leerTelefonoOpcional\(String\(formData\.get\("telefono"\)/);
  // Sin número no se busca un cliente existente (se compararía contra NULL y juntaría a desconocidos).
  assert.match(acciones, /if \(telefono\) \{\s*const \{ data \} = await supabase\.from\("clientes"\)/);
});
