import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import { decidirAlertas, evaluarCondiciones, condicionesDeCuposBajos, type Condicion, type DatosDeAlertas } from "@/lib/alertas";
import { construirResumenSemanal, lunesDeLaSemana, tocaResumen } from "@/lib/resumen-semanal";
import { csvDeCanales, csvDeAgencias } from "@/lib/csv-canales";
import { gananciasPorCanal } from "@/lib/ganancias";
import { repasoDeCanales } from "@/lib/repaso-canales";

const raiz = path.resolve(import.meta.dirname, "..");
const DIA = 86_400_000;
const AHORA = Date.UTC(2026, 11, 21, 13); // lunes 21 dic 2026, 13:00 UTC

const cond = (clave: string, activa: boolean): Condicion => ({ clave, activa, titulo: `T ${clave}`, detalle: "d", ruta: "/panel" });

/* ---------- decidir: una vez por causa ---------- */

test("una causa nueva dispara; mientras siga activa NO se repite", () => {
  assert.deepEqual(decidirAlertas([cond("a", true)], []).disparar.map((c) => c.clave), ["a"]);
  const d = decidirAlertas([cond("a", true)], [{ clave: "a", activa: true }]);
  assert.deepEqual(d, { disparar: [], resolver: [] });
});

test("al desaparecer la causa se resuelve; si reaparece, vuelve a avisar", () => {
  const resuelve = decidirAlertas([cond("a", false)], [{ clave: "a", activa: true }]);
  assert.deepEqual(resuelve.resolver, ["a"]);
  const vuelve = decidirAlertas([cond("a", true)], [{ clave: "a", activa: false }]);
  assert.deepEqual(vuelve.disparar.map((c) => c.clave), ["a"]);
});

test("una causa inactiva que nunca estuvo activa no hace nada", () => {
  assert.deepEqual(decidirAlertas([cond("a", false)], []), { disparar: [], resolver: [] });
  assert.deepEqual(decidirAlertas([cond("a", false)], [{ clave: "a", activa: false }]), { disparar: [], resolver: [] });
});

test("una causa activa de la que ya no se habla (agencia borrada) se cierra, pero no el registro de resúmenes", () => {
  const d = decidirAlertas([], [{ clave: "agencia_inactiva:x", activa: true }, { clave: "resumen:2026-12-14", activa: true }, { clave: "otra", activa: false }]);
  assert.deepEqual(d.resolver, ["agencia_inactiva:x"]);
});

test("una clave repetida en la misma pasada cuenta una sola vez", () => {
  assert.equal(decidirAlertas([cond("a", true), cond("a", true)], []).disparar.length, 1);
});

/* ---------- las causas ---------- */

const pedido = (id: string, o: Record<string, unknown> = {}) => ({
  id, clienteId: `c-${id}`, canal: "web" as string | null, creadoEn: "2026-12-01T10:00:00Z", primerContactoEn: null, agenciaId: null as string | null, estado: "nuevo", ...o,
});
const base = (o: Partial<DatosDeAlertas> = {}): DatosDeAlertas => ({ pedidos: [], pagos: [], gastos: [], agencias: [], ahoraMs: AHORA, ...o });
const activas = (d: DatosDeAlertas) => evaluarCondiciones(d).filter((c) => c.activa).map((c) => c.clave);

test("sin clasificar: salta por encima del 5 % y no con muy pocos pedidos", () => {
  const sano = base({ pedidos: Array.from({ length: 20 }, (_, i) => pedido(`p${i}`)) });
  assert.ok(!activas(sano).includes("sin_clasificar"));
  const mal = base({ pedidos: [...Array.from({ length: 18 }, (_, i) => pedido(`p${i}`)), pedido("x", { canal: null }), pedido("y", { canal: "sin_clasificar" })] });
  assert.ok(activas(mal).includes("sin_clasificar"), "10 % sin canal");
  const pocos = base({ pedidos: [pedido("a", { canal: null }), pedido("b")] });
  assert.ok(!activas(pocos).includes("sin_clasificar"), "con 2 pedidos un porcentaje no dice nada");
});

test("agencia inactiva: más de 30 días sin pedidos; una nueva sin pedidos no es «inactiva»", () => {
  const agencias = [{ id: "luna", nombre: "Luna", activa: true }, { id: "sol", nombre: "Sol", activa: true }, { id: "nueva", nombre: "Nueva", activa: true }, { id: "pausada", nombre: "P", activa: false }];
  const hace = (dias: number) => new Date(AHORA - dias * DIA).toISOString();
  const d = base({
    agencias,
    pedidos: [
      pedido("1", { canal: "agencia", agenciaId: "luna", creadoEn: hace(5) }),
      pedido("2", { canal: "agencia", agenciaId: "sol", creadoEn: hace(45) }),
      pedido("3", { canal: "agencia", agenciaId: "pausada", creadoEn: hace(90) }),
    ],
  });
  const a = activas(d);
  assert.ok(a.includes("agencia_inactiva:sol"));
  assert.ok(!a.includes("agencia_inactiva:luna"));
  assert.ok(!a.includes("agencia_inactiva:nueva"), "nunca tuvo pedidos: no se enfrió");
  assert.ok(!a.includes("agencia_inactiva:pausada"), "una agencia pausada ya se sabe que no mueve");
  const justo = base({ agencias: [agencias[0]!], pedidos: [pedido("1", { canal: "agencia", agenciaId: "luna", creadoEn: hace(30) })] });
  assert.ok(!activas(justo).includes("agencia_inactiva:luna"), "30 días justos aún no");
});

test("gasto sin clientes: el gasto sube 30 % y los clientes nuevos no", () => {
  const hace = (dias: number) => new Date(AHORA - dias * DIA).toISOString();
  const gasto = (desde: number, hasta: number, monto: number) => ({ canal: "anuncio", desde: hace(desde).slice(0, 10), hasta: hace(hasta).slice(0, 10), montoDop: monto, anulado: false });
  const comun = {
    pedidos: [pedido("a", { canal: "anuncio" }), pedido("b", { canal: "anuncio" })],
    pagos: [
      { pedidoId: "a", monto: 1000, tipo: "pago" as const, anuladoEn: null, fecha: hace(45) }, // cliente nuevo del periodo anterior
      { pedidoId: "b", monto: 1000, tipo: "pago" as const, anuladoEn: null, fecha: hace(10) },  // cliente nuevo del reciente
    ],
  };
  const sube = base({ ...comun, gastos: [gasto(59, 31, 3000), gasto(29, 1, 6000)] });
  assert.ok(activas(sube).includes("gasto_sin_clientes:anuncio"), "gasto ×2 con los mismos clientes (1 y 1)");
  const bien = base({ ...comun, pagos: [...comun.pagos, { pedidoId: "c", monto: 900, tipo: "pago" as const, anuladoEn: null, fecha: hace(8) }], pedidos: [...comun.pedidos, pedido("c", { canal: "anuncio" })], gastos: [gasto(59, 31, 3000), gasto(29, 1, 6000)] });
  assert.ok(!activas(bien).includes("gasto_sin_clientes:anuncio"), "gastó más pero trajo más clientes");
  const igual = base({ ...comun, gastos: [gasto(59, 31, 3000), gasto(29, 1, 3300)] });
  assert.ok(!activas(igual).includes("gasto_sin_clientes:anuncio"), "subió solo 10 %");
  const pequeno = base({ ...comun, gastos: [gasto(59, 31, 100), gasto(29, 1, 500)] });
  assert.ok(!activas(pequeno).includes("gasto_sin_clientes:anuncio"), "gastos mínimos no son alerta");
});

test("con datos normales ninguna alerta salta y el cuadre cuadra", () => {
  const d = base({
    pedidos: Array.from({ length: 10 }, (_, i) => pedido(`p${i}`, { canal: i % 2 ? "web" : "anuncio" })),
    pagos: [{ pedidoId: "p1", monto: 2500, tipo: "pago", anuladoEn: null, fecha: new Date(AHORA - 2 * DIA).toISOString() }],
  });
  assert.deepEqual(activas(d), []);
});

test("cupos bajos: salta con 3 o menos y se conectará al libro de cupos en la Fase 5", () => {
  const c = condicionesDeCuposBajos([
    { agenciaId: "a", agencia: "Luna", plan: "popular", disponibles: 3 },
    { agenciaId: "a", agencia: "Luna", plan: "premium", disponibles: 4 },
    { agenciaId: "b", agencia: "Sol", plan: "popular", disponibles: 0 },
  ]);
  assert.deepEqual(c.filter((x) => x.activa).map((x) => x.clave), ["cupos_bajos:a:popular", "cupos_bajos:b:popular"]);
});

/* ---------- resumen semanal ---------- */

const fila = (canal: string, o: Record<string, unknown> = {}) => ({
  canal, ingreso: 0, reembolsos: 0, costo: 0, ganancia: 0, pedidosPagados: 0, clientesNuevos: 0, ticketPromedio: null, cac: null, roas: null, roi: null, cicloDias: null, recompradores: 0, ...o,
}) as never;

test("el resumen cuenta la semana, nombra el mejor y el más flojo, y no lleva datos de clientes", () => {
  const r = construirResumenSemanal({
    semana: [fila("agencia", { ingreso: 9000, ganancia: 9000, clientesNuevos: 4 }), fila("anuncio", { ingreso: 3000, costo: 5000, ganancia: -2000, clientesNuevos: 1 }), fila("web"), fila("sin_clasificar", { ingreso: 700, ganancia: 700 })],
    anterior: [fila("agencia", { ingreso: 6000 }), fila("anuncio", { ingreso: 3000 })],
    totalSemana: fila("sin_clasificar", { ingreso: 12700, ganancia: 7700 }), totalAnterior: fila("sin_clasificar", { ingreso: 9000, ganancia: 6000 }),
    agenciasInactivas: ["Sol", "Luna"], cuposBajos: [], pctSinClasificar: 8, periodo: "14 dic → 20 dic 2026",
  });
  const texto = r.lineas.join("\n");
  assert.match(texto, /Mejor canal: Agencia/);
  assert.match(texto, /Canal más flojo: Anuncio/);
  assert.match(texto, /▲ 41\.1 %/, "ingreso 12.700 contra 9.000");
  assert.match(texto, /Agencias sin pedidos hace más de 30 días: Sol, Luna/);
  assert.match(texto, /8 % de los pedidos sigue sin canal/);
  assert.doesNotMatch(texto, /@|\+1\s?809|tel[eé]fono/i);
  assert.ok(!texto.includes("Sin clasificar:"), "«sin clasificar» no compite como canal");
});

test("una semana sin movimiento lo dice sin inventar un «mejor canal»", () => {
  const r = construirResumenSemanal({
    semana: [fila("web"), fila("anuncio")], anterior: [], totalSemana: fila("sin_clasificar"), totalAnterior: fila("sin_clasificar"),
    agenciasInactivas: [], cuposBajos: [], pctSinClasificar: 0, periodo: "x",
  });
  assert.match(r.lineas.join("\n"), /Ningún canal tuvo movimiento/);
  assert.doesNotMatch(r.lineas.join("\n"), /Mejor canal/);
  assert.match(r.lineas.join("\n"), /sin base de comparación/);
});

test("el resumen sale lunes (o martes y miércoles si falló) y una sola vez por semana", () => {
  assert.equal(lunesDeLaSemana(Date.UTC(2026, 11, 23)), "2026-12-21");
  assert.equal(lunesDeLaSemana(Date.UTC(2026, 11, 27)), "2026-12-21", "sábado");
  assert.equal(lunesDeLaSemana(Date.UTC(2026, 11, 27, 23)), "2026-12-21", "el domingo cuenta a la semana que termina");
  assert.equal(lunesDeLaSemana(Date.UTC(2026, 11, 28)), "2026-12-28");
  assert.equal(tocaResumen(AHORA, [], false), true, "lunes");
  assert.equal(tocaResumen(AHORA + DIA, [], false), true, "martes, si el lunes falló");
  assert.equal(tocaResumen(AHORA + 3 * DIA, [], false), false, "jueves ya no");
  assert.equal(tocaResumen(AHORA, ["2026-12-21"], false), false, "ya salió esta semana");
  assert.equal(tocaResumen(AHORA, ["2026-12-14"], false), true, "el de la semana pasada no cuenta");
  assert.equal(tocaResumen(AHORA, [], true), false, "apagado con RESUMEN_SEMANAL=off");
});

/* ---------- CSV ---------- */

const D = (s: string) => new Date(`${s}T00:00:00Z`);

test("el CSV lleva los mismos números que la pantalla, el periodo, BOM y vacíos para «—»", () => {
  const periodo = { desde: D("2026-12-01"), hasta: D("2027-01-01") };
  const r = gananciasPorCanal({
    pedidos: [{ id: "a", clienteId: "c", canal: "web", creadoEn: "2026-11-30T00:00:00Z", primerContactoEn: null }],
    pagos: [{ pedidoId: "a", monto: 2500.5, tipo: "pago", anuladoEn: null, fecha: "2026-12-05T12:00:00Z" }], gastos: [], ...periodo,
  });
  const csv = csvDeCanales(r.filas, r.total, periodo);
  assert.ok(csv.startsWith("﻿"), "BOM para Excel");
  const lineas = csv.slice(1).split("\r\n");
  assert.equal(lineas.length, 1 + 6 + 1, "cabecera + 6 canales + total");
  assert.match(lineas[0]!, /^Desde,Hasta,Canal,Ingreso neto \(DOP\)/);
  const web = lineas.find((l) => l.includes(",Página web,"))!;
  assert.match(web, /^2026-12-01,2026-12-31,Página web,2500\.5,0,0,2500\.5,1,1,2500\.5,,,,/, "periodo con «hasta» incluido, ñ/tildes intactas y CAC/ROAS/ROI vacíos");
  const total = lineas[lineas.length - 1]!;
  assert.match(total, /,Total,2500\.5,/);
});

test("el CSV de agencias lleva nombres con tildes y marca las inactivas", () => {
  const csv = csvDeAgencias(
    [{ agenciaId: "a", pedidos: 3, pedidosEnPeriodo: 1, conFormulario: 2, estancados: 1, abandonoPct: 33.3, ingreso: 1500, ultimoPedido: "2026-10-01T00:00:00Z", diasSinPedidos: 80, inactiva: true }],
    new Map([["a", "Eventos Ñandú, S.R.L."]]), { desde: D("2026-01-01"), hasta: D("2027-01-01") }
  );
  assert.match(csv, /"Eventos Ñandú, S\.R\.L\."/, "las comas dentro del nombre van entre comillas");
  assert.match(csv, /,sí\s*$/);
});

/* ---------- el repaso, con una base de mentira ---------- */

type Tablas = Record<string, Record<string, unknown>[]>;
function baseSimulada(tablas: Tablas, ausentes: string[] = []) {
  const escritas: { tabla: string; op: string; fila: unknown }[] = [];
  const from = (tabla: string) => {
    const filtros: ((f: Record<string, unknown>) => boolean)[] = [];
    let modo: "leer" | "insertar" | "upsert" | "actualizar" = "leer";
    let carga: Record<string, unknown> | Record<string, unknown>[] = {};
    const resultado = () => {
      if (ausentes.includes(tabla)) return { data: null, error: { code: "42P01", message: `relation ${tabla} does not exist` } };
      tablas[tabla] ??= [];
      const filas = tablas[tabla]!;
      if (modo === "insertar" || modo === "upsert") {
        for (const f of Array.isArray(carga) ? carga : [carga]) {
          const i = tabla === "alertas_control" ? filas.findIndex((x) => x.clave === f.clave) : -1;
          if (i >= 0 && modo === "insertar") return { data: null, error: { code: "23505", message: "duplicate" } };
          if (i >= 0) filas[i] = { ...filas[i], ...f }; else filas.push({ ...f });
          escritas.push({ tabla, op: modo, fila: f });
        }
        return { data: null, error: null };
      }
      if (modo === "actualizar") {
        for (const f of filas.filter((x) => filtros.every((p) => p(x)))) Object.assign(f, carga);
        escritas.push({ tabla, op: "update", fila: carga });
        return { data: null, error: null };
      }
      return { data: filas.filter((x) => filtros.every((p) => p(x))), error: null };
    };
    const q: Record<string, unknown> = {
      select: () => q, order: () => q, limit: () => q,
      // Paginado (lib/paginar.ts): el falso devuelve todo en la primera página y una página corta termina la lectura.
      range: (desde: number, hasta: number) => Promise.resolve(resultado()).then((r) => {
        const x = r as { data: unknown[] | null; error: unknown };
        return { ...x, data: x.data ? x.data.slice(desde, hasta + 1) : x.data };
      }),
      eq: (c: string, v: unknown) => (filtros.push((f) => f[c] === v), q),
      like: (c: string, v: string) => (filtros.push((f) => String(f[c]).startsWith(v.replace("%", ""))), q),
      insert: (f: Record<string, unknown> | Record<string, unknown>[]) => ((modo = "insertar"), (carga = f), q),
      upsert: (f: Record<string, unknown>) => ((modo = "upsert"), (carga = f), q),
      update: (f: Record<string, unknown>) => ((modo = "actualizar"), (carga = f), q),
      then: (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve(resultado()).then(ok, ko),
    };
    return q;
  };
  return { admin: { from } as never, escritas };
}

const pedidoFila = (id: string, o: Record<string, unknown> = {}) => ({
  id, cliente_id: `c-${id}`, canal: "web", agencia_id: null, estado: "nuevo", plan: "popular", tipo_evento: "boda", precio: 0,
  utm: {}, creado_en: "2026-12-10T10:00:00Z", primer_contacto_en: null, canal_corregido_en: null, ...o,
});

test("repaso: una alerta nueva avisa UNA vez aunque el repaso corra cada día", async () => {
  const tablas: Tablas = {
    // 4 de 10 sin canal → 40 %
    pedidos: [...Array.from({ length: 6 }, (_, i) => pedidoFila(`p${i}`)), ...Array.from({ length: 4 }, (_, i) => pedidoFila(`s${i}`, { canal: "sin_clasificar" }))],
    pagos: [], gastos_canal: [], leads: [], agencias: [], alertas_control: [], novedades: [],
  };
  const { admin } = baseSimulada(tablas);
  const miercoles = new Date(Date.UTC(2026, 11, 23, 13)); // sin resumen: ya pasó la ventana de martes/miércoles? (miércoles sí cuenta) → se usa jueves
  const jueves = new Date(miercoles.getTime() + DIA);

  const primera = await repasoDeCanales(admin, jueves);
  assert.equal(primera.alertasNuevas, 1);
  assert.equal(tablas.novedades!.filter((n) => String(n.titulo).includes("no tiene canal")).length, 1);
  assert.equal(tablas.alertas_control!.find((a) => a.clave === "sin_clasificar")?.activa, true);

  const segunda = await repasoDeCanales(admin, new Date(jueves.getTime() + DIA));
  assert.equal(segunda.alertasNuevas, 0, "la causa sigue ahí: no se repite");
  assert.equal(tablas.novedades!.filter((n) => String(n.titulo).includes("no tiene canal")).length, 1);

  // Se limpia todo: la alerta se resuelve…
  for (const p of tablas.pedidos!) p.canal = "web";
  const tercera = await repasoDeCanales(admin, new Date(jueves.getTime() + 2 * DIA));
  assert.equal(tercera.alertasResueltas, 1);
  assert.equal(tablas.alertas_control!.find((a) => a.clave === "sin_clasificar")?.activa, false);

  // …y si reaparece, vuelve a avisar.
  for (const p of tablas.pedidos!.slice(0, 4)) p.canal = null;
  const cuarta = await repasoDeCanales(admin, new Date(jueves.getTime() + 3 * DIA));
  assert.equal(cuarta.alertasNuevas, 1);
  assert.equal(tablas.novedades!.filter((n) => String(n.titulo).includes("no tiene canal")).length, 2);
});

test("repaso: el resumen semanal sale el lunes UNA vez y se puede apagar", async () => {
  const tablas: Tablas = { pedidos: [pedidoFila("a")], pagos: [], gastos_canal: [], leads: [], agencias: [], alertas_control: [], novedades: [] };
  const { admin } = baseSimulada(tablas);
  const lunes = new Date(AHORA);
  const r1 = await repasoDeCanales(admin, lunes);
  assert.equal(r1.resumenEnviado, true);
  assert.equal(tablas.novedades!.filter((n) => n.tipo === "resumen_semanal").length, 1);
  assert.ok(tablas.alertas_control!.some((a) => a.clave === "resumen:2026-12-21"));
  const r2 = await repasoDeCanales(admin, new Date(lunes.getTime() + 3600_000));
  assert.equal(r2.resumenEnviado, false, "ya salió esta semana");

  process.env.RESUMEN_SEMANAL = "off";
  try {
    const t2: Tablas = { pedidos: [pedidoFila("a")], pagos: [], gastos_canal: [], leads: [], agencias: [], alertas_control: [], novedades: [] };
    const r3 = await repasoDeCanales(baseSimulada(t2).admin, lunes);
    assert.equal(r3.resumenEnviado, false);
  } finally {
    delete process.env.RESUMEN_SEMANAL;
  }
});

test("repaso: sin las migraciones no avisa ni rompe nada", async () => {
  for (const ausentes of [["alertas_control"], ["pedidos"]]) {
    const tablas: Tablas = { pedidos: [pedidoFila("a", { canal: null })], pagos: [], gastos_canal: [], leads: [], agencias: [], alertas_control: [], novedades: [] };
    const { admin } = baseSimulada(tablas, ausentes);
    const r = await repasoDeCanales(admin, new Date(AHORA));
    assert.deepEqual(r, { alertasNuevas: 0, alertasResueltas: 0, resumenEnviado: false });
    assert.equal(tablas.novedades!.length, 0);
  }
});

test("el repaso diario aísla el repaso de canales y lo reporta", () => {
  const src = readFileSync(path.join(raiz, "src/app/api/cron/vencimientos/route.ts"), "utf8");
  assert.match(src, /try \{\s*canales = await repasoDeCanales\(supabase, hoy\);\s*\} catch/);
  assert.match(src, /alertasNuevas: canales\.alertasNuevas/);
});

test("las pantallas de reportes existen, usan las funciones puras y están en el menú", () => {
  const leer = (a: string) => readFileSync(path.join(raiz, a), "utf8");
  const pantallas = ["src/app/panel/canales/page.tsx", "src/app/panel/canales/embudo/page.tsx", "src/app/panel/canales/[canal]/page.tsx", "src/app/panel/agencias/[id]/page.tsx"];
  for (const a of pantallas) assert.ok(leer(a).length > 500, a);
  // Ninguna pantalla hace las cuentas por su cuenta: usan lib/ganancias y lib/reporte-canales.
  assert.match(leer("src/app/panel/canales/page.tsx"), /gananciasPorCanal/);
  assert.match(leer("src/app/panel/canales/[canal]/page.tsx"), /gananciasPorCanal/);
  assert.doesNotMatch(leer("src/app/panel/canales/page.tsx"), /\.reduce\(\(s, p\)/, "cuentas sueltas en la pantalla");
  const menu = leer("src/app/panel/layout.tsx");
  assert.match(menu, /href: "\/panel\/canales", etiqueta: "Canales"/);
  assert.match(leer("src/app/panel/page.tsx"), /Canales este mes/);
});

test("exportar canales exige sesión y usa el cliente de sesión (el RLS filtra)", () => {
  const src = readFileSync(path.join(raiz, "src/app/api/panel/canales/exportar/route.ts"), "utf8");
  assert.match(src, /haySesion\(\)/);
  assert.match(src, /crearClienteServidor\(\)/);
  assert.doesNotMatch(src, /crearClienteAdmin/, "la exportación no debe saltarse el RLS");
  assert.match(src, /text\/csv; charset=utf-8/);
});

test("la ficha de agencia enseña sus cupos y cuenta, y enlaza al modo soporte de solo lectura", () => {
  const src = readFileSync(path.join(raiz, "src/app/panel/agencias/[id]/page.tsx"), "utf8");
  assert.match(src, /Cupos por plan/);
  assert.match(src, /Estado de cuenta/);
  assert.match(src, /Libro de movimientos/);
  // «Entrar como la agencia» existe (Fase 6) y es un enlace a la vista de solo lectura.
  assert.match(src, /href=\{`\/agencia\/ver\/\$\{id\}`\}/);
  assert.match(src, /Entrar como la agencia/);
});
