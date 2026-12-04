import test from "node:test";
import assert from "node:assert/strict";

import {
  saldosPorPlan, totalDeSaldos, netoDePedido, validarPaquete, validarAbono, validarAjuste, decidirConsumo,
  decidirDevolucion, decidirCambioDePlan, estadoDeCuenta, puedeAnularPaquete, validarPrecioVenta, numero,
  claveConsumo, claveDevolucion, claveCambioPlan,
} from "@/lib/cupos";
import { PRECIO_MAYORISTA_SUGERIDO, PAQUETE_MINIMO_SUGERIDO } from "@/config/mayorista";

/* ---------- saldos ---------- */

test("el saldo por plan es la suma del libro y el total suma los planes", () => {
  const s = saldosPorPlan([
    { plan: "popular", delta: 10 }, { plan: "popular", delta: -1 }, { plan: "esencial", delta: 5 }, { plan: "popular", delta: 1 },
  ]);
  assert.deepEqual(s, { esencial: 5, popular: 10, premium: 0, luxury: 0 });
  assert.equal(totalDeSaldos(s), 15);
});

test("filas raras del libro no rompen el saldo", () => {
  const s = saldosPorPlan([
    { plan: "otro" as never, delta: 5 }, { plan: "popular", delta: 1.5 }, { plan: "popular", delta: 2 },
  ]);
  assert.equal(s.popular, 2);
});

test("el neto de un pedido solo cuenta sus movimientos", () => {
  const movs = [
    { delta: -1, pedidoId: "a" }, { delta: 1, pedidoId: "a" }, { delta: -1, pedidoId: "a" }, { delta: -1, pedidoId: "b" }, { delta: 10, pedidoId: null },
  ];
  assert.equal(netoDePedido(movs, "a"), -1);
  assert.equal(netoDePedido(movs, "b"), -1);
  assert.equal(netoDePedido(movs, "c"), 0);
});

/* ---------- paquetes ---------- */

test("un paquete válido calcula el total y avisa si es chico, sin bloquear", () => {
  const r = validarPaquete({ plan: "popular", cantidad: "20", precioUnitario: "1,500", nota: "  Primer  paquete " }, { minimoSugerido: PAQUETE_MINIMO_SUGERIDO });
  assert.ok(r.ok);
  assert.equal(r.paquete.total, 30000);
  assert.equal(r.paquete.nota, "Primer paquete");
  assert.equal(r.paquete.aviso, null);
  const chico = validarPaquete({ plan: "esencial", cantidad: 3, precioUnitario: 750 }, { minimoSugerido: 10 });
  assert.ok(chico.ok);
  assert.match(chico.paquete.aviso ?? "", /desde 10/);
});

test("paquetes inválidos se rechazan con un mensaje claro", () => {
  assert.equal(validarPaquete({ plan: "x", cantidad: 5, precioUnitario: 1 }).ok, false);
  assert.equal(validarPaquete({ plan: "popular", cantidad: 0, precioUnitario: 1 }).ok, false);
  assert.equal(validarPaquete({ plan: "popular", cantidad: 2.5, precioUnitario: 1 }).ok, false);
  assert.equal(validarPaquete({ plan: "popular", cantidad: -3, precioUnitario: 1 }).ok, false);
  assert.equal(validarPaquete({ plan: "popular", cantidad: 5, precioUnitario: -1 }).ok, false);
  assert.equal(validarPaquete({ plan: "popular", cantidad: 5, precioUnitario: "abc" }).ok, false);
  assert.equal(validarPaquete({ plan: "popular", cantidad: 10001, precioUnitario: 1 }).ok, false);
  assert.equal(validarPaquete({ plan: "popular", cantidad: 10, precioUnitario: 0 }).ok, true); // regalo/cortesía a precio cero: válido
});

test("los precios mayoristas sugeridos son los del mensaje del propietario", () => {
  assert.deepEqual(PRECIO_MAYORISTA_SUGERIDO, { esencial: 750, popular: 1500, premium: 2400, luxury: 3900 });
});

test("numero acepta separadores de miles y rechaza basura", () => {
  assert.equal(numero("1,500.50"), 1500.5);
  assert.equal(numero(" 12 "), 12);
  assert.equal(numero("12abc"), null);
  assert.equal(numero(""), null);
  assert.equal(numero(NaN), null);
  assert.equal(numero(null), null);
});

/* ---------- abonos ---------- */

test("un abono válido, con fecha real y no futura", () => {
  const r = validarAbono({ monto: "5,000", metodo: "Transferencia", fechaEfectiva: "2026-12-01" }, "2026-12-04");
  assert.ok(r.ok);
  assert.equal(r.abono.monto, 5000);
  assert.equal(r.abono.fechaEfectiva, "2026-12-01");
  assert.equal(validarAbono({ monto: 100 }, "2026-12-04").ok, true);
});

test("abonos inválidos: monto cero o negativo, fecha futura o inexistente", () => {
  assert.equal(validarAbono({ monto: 0 }, "2026-12-04").ok, false);
  assert.equal(validarAbono({ monto: -5 }, "2026-12-04").ok, false);
  assert.equal(validarAbono({ monto: 10, fechaEfectiva: "2026-12-05" }, "2026-12-04").ok, false);
  assert.equal(validarAbono({ monto: 10, fechaEfectiva: "2026-02-30" }, "2026-12-04").ok, false);
  assert.equal(validarAbono({ monto: 10, fechaEfectiva: "ayer" }, "2026-12-04").ok, false);
});

/* ---------- ajustes y cortesías ---------- */

test("un ajuste exige motivo escrito; una cortesía solo suma", () => {
  assert.equal(validarAjuste({ plan: "popular", delta: 2, nota: "" }).ok, false);
  assert.equal(validarAjuste({ plan: "popular", delta: 0, nota: "motivo válido" }).ok, false);
  assert.equal(validarAjuste({ plan: "popular", delta: 1.5, nota: "motivo válido" }).ok, false);
  const resta = validarAjuste({ plan: "popular", delta: -2, nota: "Error de conteo" });
  assert.ok(resta.ok);
  assert.equal(resta.motivo, "ajuste");
  const cort = validarAjuste({ plan: "esencial", delta: 3, tipo: "cortesia", nota: "Promoción de apertura" });
  assert.ok(cort.ok);
  assert.equal(cort.motivo, "cortesia");
  assert.equal(validarAjuste({ plan: "esencial", delta: -3, tipo: "cortesia", nota: "Promoción" }).ok, false);
});

/* ---------- consumo ---------- */

const sinCredito = { permitido: false, limite: 0 };

test("con saldo se consume; si el pedido ya consumió, no se vuelve a gastar", () => {
  assert.deepEqual(decidirConsumo({ plan: "popular", saldo: 5, credito: sinCredito, netoPedido: 0, autorizacion: null }), { accion: "consumir", autorizado: false });
  assert.deepEqual(decidirConsumo({ plan: "popular", saldo: 5, credito: sinCredito, netoPedido: -1, autorizacion: null }), { accion: "ya_consumido" });
});

test("sin saldo el pedido queda pendiente de aprobación", () => {
  const r = decidirConsumo({ plan: "premium", saldo: 0, credito: sinCredito, netoPedido: 0, autorizacion: null });
  assert.equal(r.accion, "pendiente_aprobacion");
  assert.match((r as { error: string }).error, /pendiente de aprobación/);
  assert.equal(decidirConsumo({ plan: "premium", saldo: -1, credito: sinCredito, netoPedido: 0, autorizacion: "ok" }).accion, "pendiente_aprobacion"); // motivo muy corto
});

test("el equipo puede autorizar con un motivo; queda marcado como autorizado", () => {
  assert.deepEqual(
    decidirConsumo({ plan: "premium", saldo: 0, credito: sinCredito, netoPedido: 0, autorizacion: "Pagará el paquete el viernes" }),
    { accion: "consumir", autorizado: true }
  );
});

test("con crédito, consume hasta el límite y no más", () => {
  const credito = { permitido: true, limite: 2 };
  assert.deepEqual(decidirConsumo({ plan: "popular", saldo: 0, credito, netoPedido: 0, autorizacion: null }), { accion: "consumir", autorizado: false });
  assert.deepEqual(decidirConsumo({ plan: "popular", saldo: -1, credito, netoPedido: 0, autorizacion: null }), { accion: "consumir", autorizado: false });
  assert.equal(decidirConsumo({ plan: "popular", saldo: -2, credito, netoPedido: 0, autorizacion: null }).accion, "pendiente_aprobacion");
});

/* ---------- devolución ---------- */

test("el cupo se devuelve solo al cancelar antes de empezar el diseño", () => {
  for (const antes of ["nuevo", "formulario_enviado", "formulario_completado"]) {
    assert.deepEqual(decidirDevolucion({ estadoAnterior: antes, estadoNuevo: "cancelado", netoPedido: -1 }), { devolver: true });
  }
  for (const despues of ["en_diseno", "revision_cliente", "entregado"]) {
    assert.equal(decidirDevolucion({ estadoAnterior: despues, estadoNuevo: "cancelado", netoPedido: -1 }).devolver, false);
  }
});

test("no se devuelve lo que no se gastó ni si el pedido no se cancela", () => {
  assert.equal(decidirDevolucion({ estadoAnterior: "nuevo", estadoNuevo: "cancelado", netoPedido: 0 }).devolver, false);
  assert.equal(decidirDevolucion({ estadoAnterior: "nuevo", estadoNuevo: "en_diseno", netoPedido: -1 }).devolver, false);
});

/* ---------- cambio de plan ---------- */

test("cambiar de plan con cupo gastado devuelve el anterior y gasta el nuevo", () => {
  assert.deepEqual(
    decidirCambioDePlan({ cupoPlan: "esencial", planNuevo: "premium", netoPedido: -1 }),
    { accion: "mover", devolverPlan: "esencial", consumirPlan: "premium" }
  );
  assert.deepEqual(decidirCambioDePlan({ cupoPlan: "premium", planNuevo: "premium", netoPedido: -1 }), { accion: "nada" });
  assert.deepEqual(decidirCambioDePlan({ cupoPlan: null, planNuevo: "premium", netoPedido: 0 }), { accion: "nada" });
  assert.deepEqual(decidirCambioDePlan({ cupoPlan: "esencial", planNuevo: "premium", netoPedido: 0 }), { accion: "nada" });
});

/* ---------- claves ---------- */

test("las claves de idempotencia son estables y distintas por hecho", () => {
  assert.equal(claveConsumo("p1", 1), claveConsumo("p1", 1));
  assert.notEqual(claveConsumo("p1", 1), claveConsumo("p1", 2));
  assert.notEqual(claveConsumo("p1", 1), claveDevolucion("p1", 1));
  assert.notEqual(claveCambioPlan("p1", 1, "sale"), claveCambioPlan("p1", 1, "entra"));
});

/* ---------- estado de cuenta ---------- */

test("estado de cuenta: comprado − abonado, sin contar anulados", () => {
  const e = estadoDeCuenta(
    [
      { cantidad: 10, precioUnitario: 1500 },
      { cantidad: 5, precioUnitario: 750, estado: "anulado" },
      { cantidad: 4, precioUnitario: 2400, estado: "activo" },
    ],
    [{ monto: 10000 }, { monto: 5000, anuladoEn: "2026-12-02T00:00:00Z" }, { monto: 2000 }]
  );
  assert.deepEqual(e, { comprado: 24600, abonado: 12000, porPagar: 12600, saldoAFavor: 0 });
});

test("pagar de más deja saldo a favor", () => {
  const e = estadoDeCuenta([{ cantidad: 2, precioUnitario: 100 }], [{ monto: 250 }]);
  assert.equal(e.porPagar, -50);
  assert.equal(e.saldoAFavor, 50);
});

test("no se anula un paquete cuyos cupos ya se gastaron", () => {
  assert.deepEqual(puedeAnularPaquete({ cantidad: 10, saldoDelPlan: 10 }), { ok: true });
  assert.deepEqual(puedeAnularPaquete({ cantidad: 10, saldoDelPlan: 15 }), { ok: true });
  const r = puedeAnularPaquete({ cantidad: 10, saldoDelPlan: 7 });
  assert.equal(r.ok, false);
  assert.match((r as { error: string }).error, /ya se gastaron 3/);
});

/* ---------- precio de venta ---------- */

test("el precio de venta puede quedar vacío, pero no negativo ni basura", () => {
  assert.deepEqual(validarPrecioVenta(""), { ok: true, precio: null });
  assert.deepEqual(validarPrecioVenta(null), { ok: true, precio: null });
  assert.deepEqual(validarPrecioVenta("2,500"), { ok: true, precio: 2500 });
  assert.deepEqual(validarPrecioVenta(0), { ok: true, precio: 0 });
  assert.equal(validarPrecioVenta(-1).ok, false);
  assert.equal(validarPrecioVenta("mucho").ok, false);
});

/* ---------- ¿usa cupos? y costo del cupo ---------- */

import { usaCupos, costoDeCupo } from "@/lib/cupos";

test("una agencia empieza a usar cupos con su primer movimiento; la de comisión nunca", () => {
  assert.equal(usaCupos("cupos", 0), false);
  assert.equal(usaCupos("cupos", 1), true);
  assert.equal(usaCupos("mixto", 3), true);
  assert.equal(usaCupos("comision", 5), false);
  assert.equal(usaCupos(null, 2), true);
});

test("el costo del cupo es el del último paquete activo del plan, o el sugerido", () => {
  const paquetes = [
    { plan: "popular", precioUnitario: 1500, creadoEn: "2026-12-01T00:00:00Z" },
    { plan: "popular", precioUnitario: 1400, creadoEn: "2026-12-10T00:00:00Z" },
    { plan: "popular", precioUnitario: 900, creadoEn: "2026-12-20T00:00:00Z", estado: "anulado" },
    { plan: "premium", precioUnitario: 2400, creadoEn: "2026-12-02T00:00:00Z" },
  ];
  assert.equal(costoDeCupo(paquetes, "popular", 1500), 1400);
  assert.equal(costoDeCupo(paquetes, "premium", 2400), 2400);
  assert.equal(costoDeCupo(paquetes, "esencial", 750), 750);
});

/* ---------- lo que muestra la ficha ---------- */

import { desglosePorPlan, estadoDeCupoDePedido, saldosVacios } from "@/lib/cupos";

test("el desglose por plan: recibidos, usados y disponibles cuadran con el libro", () => {
  const d = desglosePorPlan([
    { plan: "popular", delta: 10, pedidoId: null },
    { plan: "popular", delta: -1, pedidoId: "a" },
    { plan: "popular", delta: -1, pedidoId: "b" },
    { plan: "popular", delta: 1, pedidoId: "b" },
    { plan: "popular", delta: 2, pedidoId: null },
    { plan: "esencial", delta: 5, pedidoId: null },
  ]);
  const pop = d.find((x) => x.plan === "popular")!;
  assert.deepEqual(pop, { plan: "popular", recibidos: 12, usados: 1, disponibles: 11 });
  assert.equal(pop.recibidos - pop.usados, pop.disponibles);
  assert.deepEqual(d.find((x) => x.plan === "esencial"), { plan: "esencial", recibidos: 5, usados: 0, disponibles: 5 });
  assert.equal(d.find((x) => x.plan === "luxury")!.disponibles, 0);
});

test("el estado del cupo de un pedido: gastado, pendiente, por gastar o sin cupos", () => {
  const base = { cupoPlan: null, costoCupo: null, plan: "popular", estado: "nuevo", credito: { permitido: false, limite: 0 } };
  const conSaldo = { ...saldosVacios(), popular: 3 };
  assert.deepEqual(estadoDeCupoDePedido({ ...base, usaCupos: false, saldos: conSaldo }), { tipo: "sin_cupos" });
  assert.deepEqual(estadoDeCupoDePedido({ ...base, usaCupos: true, saldos: conSaldo }), { tipo: "por_gastar" });
  assert.deepEqual(estadoDeCupoDePedido({ ...base, usaCupos: true, saldos: saldosVacios() }), { tipo: "pendiente" });
  assert.deepEqual(
    estadoDeCupoDePedido({ ...base, usaCupos: true, cupoPlan: "popular", costoCupo: 1500, saldos: saldosVacios() }),
    { tipo: "gastado", plan: "popular", costo: 1500 }
  );
  assert.deepEqual(estadoDeCupoDePedido({ ...base, usaCupos: true, estado: "cancelado", saldos: saldosVacios() }), { tipo: "sin_cupos" });
});

/* ---------- cupos bajos para alertas ---------- */

import { saldosParaAlertas } from "@/lib/cupos";
import { condicionesDeCuposBajos } from "@/lib/alertas";

test("los saldos para alertas ignoran agencias en pausa, de comisión y planes que nunca recibió", () => {
  const agencias = [
    { id: "a", nombre: "Alfa", activa: true, modelo: "cupos" },
    { id: "b", nombre: "Beta", activa: false, modelo: "cupos" },
    { id: "c", nombre: "Gamma", activa: true, modelo: "comision" },
    { id: "d", nombre: "Delta", activa: true, modelo: "cupos" },
  ];
  const movs = [
    { agencia_id: "a", plan: "popular", delta: 10 }, { agencia_id: "a", plan: "popular", delta: -8 },
    { agencia_id: "a", plan: "premium", delta: -1 }, // solo consumo sin haber recibido nunca: no cuenta
    { agencia_id: "b", plan: "popular", delta: 1 },
    { agencia_id: "c", plan: "popular", delta: 1 },
  ];
  const s = saldosParaAlertas(agencias, movs);
  assert.deepEqual(s, [{ agenciaId: "a", agencia: "Alfa", plan: "popular", disponibles: 2 }]);
  const conds = condicionesDeCuposBajos(s);
  assert.equal(conds.length, 1);
  assert.equal(conds[0].activa, true); // 2 ≤ 3
  assert.equal(conds[0].clave, "cupos_bajos:a:popular");
});

/* ---------- los enganches existen y están en el orden correcto ---------- */

import { readFileSync } from "node:fs";
import path from "node:path";

const raizCupos = path.resolve(import.meta.dirname, "..");
const fuente = (ruta: string) => readFileSync(path.join(raizCupos, ruta), "utf8");

test("enviar el formulario gasta el cupo ANTES de crearlo (reintentar no gasta dos)", () => {
  const s = fuente("src/lib/acciones-eleccion.ts");
  assert.ok(s.indexOf("asegurarCupo(") > 0);
  assert.ok(s.indexOf("asegurarCupo(") < s.indexOf('from("formularios").insert'));
});

test("cancelar devuelve el cupo, cambiar de plan lo mueve y eliminar lo devuelve si no se diseñó", () => {
  const s = fuente("src/lib/acciones.ts");
  assert.match(s, /devolverCupoSiCorresponde\(supabase, quien, pedidoId, estadoActual, estado\)/);
  assert.match(s, /revisarCupo\([^)]*paraCambioDePlan: true/);
  assert.match(s, /moverCupoPorCambioDePlan\(/);
  assert.match(s, /devolverCupoSiCorresponde\(supabase, quien, pedidoId, String\(pedido\.estado\), "cancelado"\)/);
});

test("el cambio de plan se frena ANTES de actualizar el pedido", () => {
  const s = fuente("src/lib/acciones.ts");
  const revisar = s.indexOf("paraCambioDePlan: true");
  const actualizar = s.indexOf('.from("pedidos").update(fila)');
  assert.ok(revisar > 0 && actualizar > revisar);
});

test("las acciones de cupos piden el permiso correcto: abonos y paquetes = registrar, anular y ajustar = anular", () => {
  const s = fuente("src/lib/acciones-cupos.ts");
  const bloque = (nombre: string) => s.slice(s.indexOf(`export async function ${nombre}`)).split("export async function")[1] ?? "";
  assert.match(bloque("registrarPaquete"), /"registrar_pagos"/);
  assert.match(bloque("anularPaquete"), /"anular_pagos"/);
  assert.match(bloque("registrarAbono"), /"registrar_pagos"/);
  assert.match(bloque("anularAbono"), /"anular_pagos"/);
  assert.match(bloque("ajustarCupos"), /"anular_pagos"/);
});

test("la migración de cupos no deja editar ni borrar el libro", () => {
  const sql = fuente("supabase/migrations/20261212090000_agencias-cupos.sql").replace(/--.*$/gm, "");
  assert.match(sql, /before insert or update or delete on public\.agencia_movimientos/);
  assert.match(sql, /before truncate on public\.agencia_movimientos/);
  assert.doesNotMatch(sql, /for (update|delete|all) to authenticated using \(public\.es_del_equipo\(\)\)[^;]*agencia_movimientos/);
});
