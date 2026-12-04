import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import {
  COLUMNAS, estadoParaAgencia, fechaDeVenta, ventasDeAgencia, gananciaPorMes, gananciaPorPlan, totalGanancia, cuposDelPortal,
  atencionDeAgencia, resumenDelPortal, filtrarInvitaciones, csvDeGanancias, cuentaDeAgencia, rotuloMovimiento, nombreDeMes,
  type DatosPortal, type FilaPedidoAgencia,
} from "@/lib/portal-agencia";
import { economiaDeAgencia } from "@/lib/ganancias";
import { correoValido, mensajeActivacionAgencia, mensajeRecuperacionAgencia } from "@/lib/agencia-acceso";

const raiz = path.resolve(import.meta.dirname, "..");
const fuente = (ruta: string) => readFileSync(path.join(raiz, ruta), "utf8");

const pedido = (o: Partial<FilaPedidoAgencia> & { id: string }): FilaPedidoAgencia => ({
  cliente_nombre: "Ana", tipo_evento: "boda", fecha_evento: null, plan: "popular", estado: "en_diseno", creado_en: "2026-12-01T10:00:00Z",
  precio_venta_agencia: null, costo_cupo: null, cupo_plan: null, invitacion_slug: null, invitacion_estado: null, publicada_en: null, ...o,
});
const base = (o: Partial<DatosPortal> = {}): DatosPortal => ({
  agencia: { id: "a", nombre: "Agencia A", codigo: "agencia-a", modelo: "cupos", comision_pct: null, credito_permitido: false, limite_credito: 0 },
  pedidos: [], movimientos: [], paquetes: [], abonos: [], historial: [], ...o,
});

/* ---------- el estado, en palabras de agencia ---------- */

test("la agencia nunca ve los estados internos, solo palabras que entiende", () => {
  const internos = ["nuevo", "formulario_enviado", "formulario_completado", "en_diseno", "revision_cliente", "entregada", "activa", "vencida", "cancelado"];
  const textos = new Set<string>();
  for (const e of internos) {
    const r = estadoParaAgencia(e, e === "activa" ? "publicada" : null);
    assert.ok(r.texto.length > 0 && r.explicacion.length > 10, e);
    assert.doesNotMatch(r.texto, /_|formulario_|en_diseno|revision_cliente/, `el texto de «${e}» filtra un estado interno`);
    textos.add(r.texto);
  }
  assert.equal(textos.size >= 8, true, "cada estado importante tiene su propia frase");
});

test("entregada/activa: «Publicada» solo si la invitación está publicada", () => {
  assert.equal(estadoParaAgencia("activa", "publicada").texto, "Publicada");
  assert.equal(estadoParaAgencia("entregada", "borrador").texto, "Lista para publicar");
  assert.equal(estadoParaAgencia("quien-sabe", null).tono, "trabajo");
});

/* ---------- ventas y ganancias ---------- */

test("solo cuentan como vendidas las invitaciones que gastaron cupo; la ganancia es precio − costo", () => {
  const datos = base({
    pedidos: [
      pedido({ id: "1", cupo_plan: "popular", costo_cupo: 1500, precio_venta_agencia: 2500 }),
      pedido({ id: "2", cupo_plan: "esencial", costo_cupo: 750, precio_venta_agencia: 500 }), // pérdida: se muestra tal cual
      pedido({ id: "3", cupo_plan: "popular", costo_cupo: 1500, precio_venta_agencia: null }), // sin precio anotado
      pedido({ id: "4" }), // sin cupo gastado: no es una venta
    ],
  });
  const v = ventasDeAgencia(datos);
  assert.equal(v.length, 3);
  assert.equal(v.find((x) => x.pedidoId === "1")!.ganancia, 1000);
  assert.equal(v.find((x) => x.pedidoId === "2")!.ganancia, -250);
  assert.equal(v.find((x) => x.pedidoId === "3")!.ganancia, null);
});

test("la fecha de venta es la del primer cupo descontado; sin dato, la del pedido", () => {
  const p = pedido({ id: "1", creado_en: "2026-11-30T00:00:00Z" });
  const movs = [
    { pedido_id: "1", delta: 1, creado_en: "2026-12-01T00:00:00Z" },
    { pedido_id: "1", delta: -1, creado_en: "2026-12-05T00:00:00Z" },
    { pedido_id: "1", delta: -1, creado_en: "2026-12-03T00:00:00Z" },
    { pedido_id: "2", delta: -1, creado_en: "2026-12-02T00:00:00Z" },
  ];
  assert.equal(fechaDeVenta(p, movs), "2026-12-03T00:00:00Z");
  assert.equal(fechaDeVenta(p, []), "2026-11-30T00:00:00Z");
});

test("las ganancias por mes y por plan suman lo mismo que la ficha del equipo (economiaDeAgencia)", () => {
  const pedidos = [
    pedido({ id: "1", cupo_plan: "popular", costo_cupo: 1500, precio_venta_agencia: 2500 }),
    pedido({ id: "2", cupo_plan: "popular", costo_cupo: 1500, precio_venta_agencia: 3000 }),
    pedido({ id: "3", cupo_plan: "premium", costo_cupo: 2400, precio_venta_agencia: 2000 }),
    pedido({ id: "4", cupo_plan: "popular", costo_cupo: 1500, precio_venta_agencia: null }),
  ];
  const movimientos = [
    { id: "m1", plan: "popular", delta: -1, motivo: "consumo", pedido_id: "1", cliente_nombre: "x", creado_en: "2026-11-10T00:00:00Z" },
    { id: "m2", plan: "popular", delta: -1, motivo: "consumo", pedido_id: "2", cliente_nombre: "x", creado_en: "2026-12-10T00:00:00Z" },
    { id: "m3", plan: "premium", delta: -1, motivo: "consumo", pedido_id: "3", cliente_nombre: "x", creado_en: "2026-12-11T00:00:00Z" },
  ];
  const datos = base({ pedidos, movimientos });
  const ventas = ventasDeAgencia(datos);
  const porMes = gananciaPorMes(ventas);
  assert.deepEqual(porMes.map((f) => f.clave), ["2026-12", "2026-11"], "el mes más reciente primero");
  const total = totalGanancia(porMes);
  const equipo = economiaDeAgencia({
    paquetes: [],
    consumos: pedidos.map((p) => ({ costoCupo: Number(p.costo_cupo), precioVenta: p.precio_venta_agencia })),
  });
  assert.equal(total.ganancia, equipo.gananciaAgencia, "el portal y la ficha del equipo no pueden discrepar");
  assert.equal(total.vendido, equipo.ventasDeclaradas);
  assert.equal(totalGanancia(gananciaPorPlan(ventas)).ganancia, total.ganancia, "por plan suma lo mismo que por mes");
  assert.equal(total.invitaciones, 4);
  assert.equal(total.conPrecio, 3);
  assert.deepEqual(gananciaPorPlan(ventas).map((f) => f.clave), ["popular", "premium"]);
});

/* ---------- cupos y atención ---------- */

test("cupos del portal: bajo con 3 o menos, sin cupos con 0; un plan que nunca recibió no es «bajo»", () => {
  const movs = [
    { plan: "popular", delta: 10, pedido_id: null }, { plan: "popular", delta: -8, pedido_id: "a" },
    { plan: "premium", delta: 2, pedido_id: null }, { plan: "premium", delta: -2, pedido_id: "b" },
  ];
  const c = cuposDelPortal(movs);
  const pop = c.planes.find((p) => p.plan === "popular")!;
  assert.deepEqual([pop.recibidos, pop.usados, pop.disponibles, pop.bajo, pop.sinCupos], [10, 8, 2, true, false]);
  const pre = c.planes.find((p) => p.plan === "premium")!;
  assert.deepEqual([pre.disponibles, pre.bajo, pre.sinCupos], [0, true, true]);
  const lux = c.planes.find((p) => p.plan === "luxury")!;
  assert.deepEqual([lux.disponibles, lux.bajo, lux.sinCupos], [0, false, false]);
  assert.equal(c.total, 2);
});

test("lo que requiere atención: cupos, formularios sin llenar y revisiones", () => {
  const ahora = Date.parse("2026-12-10T00:00:00Z");
  const datos = base({
    movimientos: [{ id: "1", plan: "popular", delta: 2, motivo: "compra", pedido_id: null, cliente_nombre: null, creado_en: "2026-12-01T00:00:00Z" }],
    pedidos: [
      pedido({ id: "1", estado: "formulario_enviado", creado_en: "2026-12-01T00:00:00Z" }), // lleva 9 días
      pedido({ id: "2", estado: "formulario_enviado", creado_en: "2026-12-09T00:00:00Z" }), // reciente: no cuenta
      pedido({ id: "3", estado: "revision_cliente" }),
    ],
  });
  const a = atencionDeAgencia(datos, ahora);
  assert.ok(a.some((x) => x.clave === "bajo:popular" && x.nivel === "aviso"));
  const f = a.find((x) => x.clave === "formularios")!;
  assert.match(f.texto, /^1 cliente no ha llenado/);
  assert.ok(a.some((x) => x.clave === "revision" && x.nivel === "info"));
  assert.deepEqual(atencionDeAgencia(base(), ahora), []);
});

test("el resumen cuenta el mes en curso y dice cuántas ventas no tienen precio", () => {
  const ahora = Date.parse("2026-12-15T12:00:00Z");
  const datos = base({
    pedidos: [
      pedido({ id: "1", cupo_plan: "popular", costo_cupo: 1500, precio_venta_agencia: 2500, estado: "activa", invitacion_estado: "publicada" }),
      pedido({ id: "2", cupo_plan: "popular", costo_cupo: 1500, precio_venta_agencia: null }),
      pedido({ id: "3", cupo_plan: "popular", costo_cupo: 1500, precio_venta_agencia: 9000 }), // de otro mes
      pedido({ id: "4", estado: "cancelado" }),
    ],
    movimientos: [
      { id: "a", plan: "popular", delta: -1, motivo: "consumo", pedido_id: "1", cliente_nombre: null, creado_en: "2026-12-02T00:00:00Z" },
      { id: "b", plan: "popular", delta: -1, motivo: "consumo", pedido_id: "2", cliente_nombre: null, creado_en: "2026-12-03T00:00:00Z" },
      { id: "c", plan: "popular", delta: -1, motivo: "consumo", pedido_id: "3", cliente_nombre: null, creado_en: "2026-11-03T00:00:00Z" },
    ],
  });
  const r = resumenDelPortal(datos, ahora);
  assert.equal(r.vendidasEsteMes, 2);
  assert.equal(r.gananciaEsteMes, 1000);
  assert.equal(r.sinPrecioEsteMes, 1);
  assert.equal(r.publicadas, 1);
  assert.equal(r.enCurso, 2); // la publicada (activa) y la cancelada no están «en proceso»
});

test("estado de cuenta: lo abonado excluye los abonos anulados", () => {
  const c = cuentaDeAgencia(base({
    paquetes: [{ id: "p", plan: "popular", cantidad: 10, precio_unitario: 1500, total: 15000, estado: "activo", creado_en: "x" }],
    abonos: [
      { id: "1", monto: 5000, metodo: null, referencia: null, fecha_efectiva: null, creado_en: "x", anulado: false },
      { id: "2", monto: 3000, metodo: null, referencia: null, fecha_efectiva: null, creado_en: "x", anulado: true },
    ],
  }));
  assert.deepEqual([c.comprado, c.abonado, c.porPagar, c.saldoAFavor], [15000, 5000, 10000, 0]);
});

/* ---------- filtros y CSV ---------- */

test("filtrar invitaciones: por nombre sin tildes ni mayúsculas, por estado en palabras, plan y evento", () => {
  const lista = [
    pedido({ id: "1", cliente_nombre: "María José", plan: "popular", tipo_evento: "boda", estado: "revision_cliente" }),
    pedido({ id: "2", cliente_nombre: "Pedro", plan: "premium", tipo_evento: "xv_anos", estado: "nuevo" }),
  ];
  assert.deepEqual(filtrarInvitaciones(lista, { q: "maria jose" }).map((p) => p.id), ["1"]);
  assert.deepEqual(filtrarInvitaciones(lista, { estado: "espera" }).map((p) => p.id), ["2"]);
  assert.deepEqual(filtrarInvitaciones(lista, { plan: "premium", evento: "xv_anos" }).map((p) => p.id), ["2"]);
  assert.deepEqual(filtrarInvitaciones(lista, {}).length, 2);
});

test("el CSV abre bien en Excel en español y no ejecuta fórmulas", () => {
  const csv = csvDeGanancias(
    [
      { pedidoId: "1", cliente: '=HYPERLINK("http://malo")', plan: "popular", fecha: "2026-12-03T00:00:00Z", mes: "2026-12", precioVenta: 2500, costoCupo: 1500, ganancia: 1000 },
      { pedidoId: "2", cliente: "Ana; \"la\" mejor", plan: "premium", fecha: "2026-12-04T00:00:00Z", mes: "2026-12", precioVenta: null, costoCupo: 2400, ganancia: null },
    ],
    (p) => p.toUpperCase()
  );
  assert.ok(csv.startsWith("﻿"), "lleva BOM para los acentos");
  const filas = csv.split("\r\n").filter(Boolean); // sin trim(): quitaría el BOM
  assert.equal(filas[0], "﻿Fecha;Cliente;Plan;Precio de venta (RD$);Costo del cupo (RD$);Ganancia (RD$)");
  assert.match(filas[1], /^2026-12-03;"'=HYPERLINK\(""http:\/\/malo""\)";POPULAR;2500;1500;1000$/);
  assert.equal(filas[2], '2026-12-04;"Ana; ""la"" mejor";PREMIUM;;2400;');
});

test("rótulos y mes legibles", () => {
  assert.equal(rotuloMovimiento("consumo", -1), "Invitación vendida");
  assert.match(rotuloMovimiento("cambio_plan", 1), /sale/);
  assert.match(rotuloMovimiento("cambio_plan", -1), /entra/);
  assert.match(nombreDeMes("2026-12"), /diciembre.*2026/i);
});

/* ---------- acceso: mensajes y correo ---------- */

test("los mensajes de acceso no llevan contraseñas y sí el enlace y el vencimiento", () => {
  const m = mensajeActivacionAgencia("Agencia A", "https://x.test/activar/abc");
  assert.match(m, /https:\/\/x\.test\/activar\/abc/);
  assert.match(m, /7 días/);
  assert.match(m, /Nunca te pediremos tu contraseña/);
  assert.match(mensajeRecuperacionAgencia("Agencia A", "https://x.test/recuperar/abc"), /24 horas/);
  assert.equal(correoValido("  Ana@Agencia.COM "), "ana@agencia.com");
  assert.equal(correoValido("sin-arroba"), null);
  assert.equal(correoValido(42), null);
});

/* ---------- cableado y seguridad en el código ---------- */

test("lo que el portal pide a las vistas es exactamente lo que las vistas exponen", () => {
  const sql = fuente("supabase/migrations/20261213090000_portal-agencia.sql").replace(/--.*$/gm, "");
  const vistaDe = (nombre: string) => sql.slice(sql.indexOf(`view public.${nombre}`)).split(/;\s*\n/)[0];
  const aliasDe = (def: string): string[] => {
    // Columnas de salida: lo que va entre «select» y «from», separadas por comas de primer nivel.
    const cuerpo = def.slice(def.indexOf("select") + 6, def.indexOf("\n  from"));
    const out: string[] = []; let nivel = 0, actual = "";
    for (const ch of cuerpo) { if (ch === "(") nivel++; if (ch === ")") nivel--; if (ch === "," && nivel === 0) { out.push(actual); actual = ""; } else actual += ch; }
    out.push(actual);
    return out.map((c) => c.trim().split(/\s+as\s+/i).pop()!.split(".").pop()!.trim());
  };
  const pares: [keyof typeof COLUMNAS, string][] = [
    ["agencia", "v_mi_agencia"], ["pedidos", "v_pedidos_agencia"], ["movimientos", "v_cupos_agencia"],
    ["paquetes", "v_paquetes_agencia"], ["abonos", "v_abonos_agencia"], ["historial", "v_historial_agencia"],
  ];
  for (const [clave, vista] of pares) {
    const pedidas = COLUMNAS[clave].split(",").map((c) => c.trim()).sort();
    assert.deepEqual(aliasDe(vistaDe(vista)).sort(), pedidas, `${vista}: el portal pide columnas que la vista no tiene (o al revés)`);
  }
});

test("el portal de la agencia solo lee vistas, nunca tablas base ni el cliente administrador", () => {
  const cargador = fuente("src/lib/cargar-portal-agencia.ts");
  const desdeVistas = cargador.slice(cargador.indexOf("export async function cargarDesdeVistas"), cargador.indexOf("export async function cargarComoEquipo"));
  const tablas = [...desdeVistas.matchAll(/\.from\("([^"]+)"\)/g)].map((m) => m[1]);
  assert.ok(tablas.length >= 6);
  for (const t of tablas) assert.match(t, /^v_.*agencia$/, `cargarDesdeVistas lee «${t}», que no es una vista acotada`);
  for (const ruta of ["src/app/agencia/(privado)/[[...ruta]]/page.tsx", "src/app/agencia/(privado)/layout.tsx", "src/app/agencia/(privado)/ganancias/exportar/route.ts", "src/components/agencia/Portal.tsx"]) {
    assert.doesNotMatch(fuente(ruta), /crearClienteAdmin/, `${ruta} no debe usar el cliente administrador`);
  }
  // El layout de la agencia solo toca sus dos filas de acceso y una vista.
  const layout = fuente("src/app/agencia/(privado)/layout.tsx");
  assert.deepEqual([...layout.matchAll(/\.from\("([^"]+)"\)/g)].map((m) => m[1]).sort(), ["miembros_agencia", "v_mi_agencia"]);
});

test("la vista de soporte pide permiso en el servidor, es de solo lectura y deja auditoría", () => {
  const s = fuente("src/app/agencia/ver/[id]/[[...ruta]]/page.tsx");
  assert.match(s, /puede\(quien\.rol, "gestionar_cuentas"\)/);
  assert.match(s, /soloLectura\b/);
  assert.match(s, /registrarAccion\(supabase, quien, "agencia:entrar_como"/);
  assert.match(s, /role="status"/, "la franja de «estás viendo como» existe");
  assert.doesNotMatch(s, /crearClienteAdmin/);
  // Nada de botones que escriben en modo soporte.
  const portal = fuente("src/components/agencia/Portal.tsx");
  assert.match(portal, /!soloLectura && <SolicitarCupos/);
  assert.match(portal, /!soloLectura && ventas\.length > 0/);
});

test("el proxy protege /agencia y deja pública solo su puerta de entrada", () => {
  const p = fuente("src/proxy.ts");
  assert.match(p, /esEntradaAgencia = ruta\.startsWith\("\/agencia\/entrar"\)/);
  assert.match(p, /esAgencia && !user/);
  assert.match(p, /url\.pathname = "\/agencia\/entrar"/);
});

test("activar la agencia es de un solo uso y se deshace si falla", () => {
  const s = fuente("src/lib/acciones-agencia.ts");
  assert.match(s, /\.eq\("estado", "pendiente"\)/, "solo una activación simultánea gana");
  assert.match(s, /deleteUser\(creado\.user\.id\)/, "si falla, el usuario se deshace para poder reintentar");
  assert.match(s, /token_activacion: null/, "el token se quema");
  assert.match(s, /ban_duration: "876000h"/, "suspender también bloquea el login");
  // Las acciones del equipo exigen el permiso; la única pública es activarAgencia.
  for (const fn of ["crearAccesoAgencia", "reenviarActivacionAgencia", "suspenderAgencia", "reactivarAgencia", "generarRecuperacionAgencia"]) {
    const cuerpo = s.slice(s.indexOf(`export async function ${fn}`)).split("export async function")[1] ?? "";
    assert.match(cuerpo, /exigirPermiso\(supabase, "gestionar_cuentas"\)/, fn);
  }
});

test("«solicitar cupos» no escribe en el libro y limita las solicitudes", () => {
  const s = fuente("src/lib/acciones-agencia.ts");
  const cuerpo = s.slice(s.indexOf("export async function solicitarCupos"));
  assert.doesNotMatch(cuerpo, /agencia_movimientos|agencia_paquetes|agencia_pagos/);
  assert.match(cuerpo, /rpc\("mi_agencia_id"\)/);
  assert.match(cuerpo, /pide_cupos:/);
});
