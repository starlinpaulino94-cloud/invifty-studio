import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { crearPlegado, type Almacen } from "@/lib/plegado";

/**
 * TARJETAS PLEGABLES DEL EDITOR
 * Plegar es solo comodidad de pantalla: se recuerda en el navegador de quien revisa.
 */

function almacenEnMemoria(inicial: Record<string, string> = {}): Almacen & { datos: Record<string, string> } {
  const datos = { ...inicial };
  return { datos, getItem: (k) => datos[k] ?? null, setItem: (k, v) => { datos[k] = v; } };
}

test("por defecto todo está abierto", () => {
  const p = crearPlegado(almacenEnMemoria());
  assert.equal(p.estaAbierta("tarjeta:Portada"), true);
});

test("plegar, desplegar y alternar", () => {
  const p = crearPlegado(almacenEnMemoria());
  p.poner("a", false);
  assert.equal(p.estaAbierta("a"), false);
  p.alternar("a");
  assert.equal(p.estaAbierta("a"), true);
  p.alternar("a");
  assert.equal(p.estaAbierta("a"), false);
});

test("se recuerda entre cargas de la página", () => {
  const al = almacenEnMemoria();
  const uno = crearPlegado(al);
  uno.poner("tarjeta:Lugares", false);
  const dos = crearPlegado(al); // «recargar»
  assert.equal(dos.estaAbierta("tarjeta:Lugares"), false);
  assert.equal(dos.estaAbierta("tarjeta:Portada"), true);
});

test("avisa a quien escucha solo cuando algo cambia", () => {
  const p = crearPlegado(almacenEnMemoria());
  let avisos = 0;
  const baja = p.suscribir(() => { avisos++; });
  p.poner("a", false);
  p.poner("a", false); // ya estaba así: nada que avisar
  assert.equal(avisos, 1);
  baja();
  p.poner("a", true);
  assert.equal(avisos, 1);
});

test("contraer todo y desplegar todo actúan sobre las tarjetas que hay en pantalla", () => {
  const p = crearPlegado(almacenEnMemoria());
  const sueltaA = p.registrar("a");
  p.registrar("b");
  p.poner("fuera", false); // plegada antes y que ahora no está en pantalla
  p.cerrarTodo();
  assert.deepEqual([p.estaAbierta("a"), p.estaAbierta("b")], [false, false]);
  assert.equal(p.plegadasVisibles(), 2);
  assert.equal(p.totalVisibles(), 2);
  p.abrirTodo();
  assert.deepEqual([p.estaAbierta("a"), p.estaAbierta("b")], [true, true]);
  assert.equal(p.estaAbierta("fuera"), false, "desplegar todo no toca lo que no está en pantalla");
  sueltaA();
  assert.equal(p.totalVisibles(), 1);
});

test("las tarjetas que aparecen o desaparecen también avisan (para el botón «Desplegar todo»)", () => {
  const al = almacenEnMemoria({ "invifty:editor:plegadas": '["a"]' });
  const p = crearPlegado(al);
  let avisos = 0;
  p.suscribir(() => { avisos++; });
  const suelta = p.registrar("a"); // tarjeta que ya estaba plegada y acaba de montarse
  assert.equal(avisos, 1);
  assert.equal(p.plegadasVisibles(), 1);
  suelta();
  assert.equal(avisos, 2);
  assert.equal(p.plegadasVisibles(), 0);
});

test("sin almacenamiento, o con datos dañados, funciona igual (solo que no recuerda)", () => {
  const sin = crearPlegado(null);
  sin.poner("a", false);
  assert.equal(sin.estaAbierta("a"), false);
  for (const roto of ["{no es json", '"texto"', "42", '[1, null, "ok"]']) {
    const p = crearPlegado(almacenEnMemoria({ "invifty:editor:plegadas": roto }));
    assert.equal(p.estaAbierta("ok"), roto === '[1, null, "ok"]' ? false : true, roto);
  }
  const malo: Almacen = { getItem: () => { throw new Error("bloqueado"); }, setItem: () => { throw new Error("bloqueado"); } };
  const p = crearPlegado(malo);
  p.poner("a", false);
  assert.equal(p.estaAbierta("a"), false);
});

const leer = (ruta: string) => readFileSync(new URL(`../src/${ruta}`, import.meta.url), "utf8");

test("conexión: las tarjetas del editor y de personalizar se pliegan, y hay botones para todas", () => {
  const editor = leer("components/panel/EditorInvitacion.tsx");
  assert.match(editor, /usePlegable\(`tarjeta:\$\{titulo\}`\)/);
  assert.match(editor, /<BotonesPlegarTodo \/>/);
  assert.match(editor, /if \(resaltada\) abrir\(\)/); // la vista previa señala un bloque: se despliega
  const personalizar = leer("components/panel/PersonalizarPlantilla.tsx");
  assert.match(personalizar, /usePlegable\("personalizar"\)/);
  assert.match(personalizar, /usePlegable\(`personalizar:\$\{titulo\}`\)/);
  for (const f of ["PanelSeccionesPlan", "BibliotecaPlantillas", "PanelMusicaPlantilla"]) {
    assert.match(leer(`components/panel/${f}.tsx`), /<TarjetaPlegable/, f);
  }
  // El cuerpo se oculta, no se desmonta: no se pierde lo que se estaba escribiendo.
  assert.match(leer("components/panel/Plegable.tsx"), /abierta \? "" : "hidden"/);
});
