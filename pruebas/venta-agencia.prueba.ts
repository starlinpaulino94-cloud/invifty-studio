import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import {
  validarPrecioDeVentaAgencia, validarNuevaVenta, claveDeVenta, planesParaVender, validarSolicitudCupos, validarRechazo,
  sanearPreferencias, debeAvisar, TIPOS_AVISO_AGENCIA, ESTADO_SOLICITUD,
} from "@/lib/venta-agencia";
import { construirAvisoAgencia, decidirAvisoAgencia } from "@/lib/avisos-agencia";
import { saldosVacios } from "@/lib/cupos";
import { PLANES } from "@/lib/planes";
import { LIMITE_PRECIO_VENTA_VECES_LISTA } from "@/config/mayorista";

const raiz = path.resolve(import.meta.dirname, "..");
const fuente = (ruta: string) => readFileSync(path.join(raiz, ruta), "utf8");
const sinComentarios = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

/* ---------- precio de venta (7.2) ---------- */

test("el precio de venta rechaza lo absurdo y marca lo raro", () => {
  assert.deepEqual(validarPrecioDeVentaAgencia("2,500", "popular"), { ok: true, precio: 2500, aviso: null });
  for (const malo of ["", "abc", "-5", "0", 0, -1, null, NaN]) {
    assert.equal(validarPrecioDeVentaAgencia(malo, "popular").ok, false, `debe rechazar ${String(malo)}`);
  }
  const tope = PLANES.popular.precioDOP * LIMITE_PRECIO_VENTA_VECES_LISTA;
  assert.equal(validarPrecioDeVentaAgencia(tope, "popular").ok, true, "justo en el tope se acepta");
  const r = validarPrecioDeVentaAgencia(tope + 1, "popular");
  assert.equal(r.ok, false);
  assert.match((r as { error: string }).error, /parece un error/);
});

test("vender por debajo del costo del cupo no se bloquea: se marca como pérdida", () => {
  const r = validarPrecioDeVentaAgencia(1000, "popular", 1500);
  assert.ok(r.ok);
  assert.match(r.aviso ?? "", /por debajo/);
  assert.equal((validarPrecioDeVentaAgencia(1500, "popular", 1500) as { aviso: string | null }).aviso, null);
  assert.equal((validarPrecioDeVentaAgencia(1000, "popular", null) as { aviso: string | null }).aviso, null);
});

/* ---------- nueva venta (7.1) ---------- */

const buena = { nombre: "  María  José ", telefono: "(809) 555-0100", tipoEvento: "boda", plan: "popular", plantilla: "editorial", fechaEvento: "2027-03-14", precioVenta: "3000", clave: "abcdefgh12345678" };

test("una venta válida se normaliza: teléfono en formato WhatsApp, nombre limpio", () => {
  const r = validarNuevaVenta(buena);
  assert.ok(r.ok);
  assert.equal(r.venta.nombre, "María José");
  assert.equal(r.venta.telefono, "18095550100");
  assert.equal(r.venta.precioVenta, 3000);
  assert.equal(r.venta.plantilla, "editorial");
  assert.equal(validarNuevaVenta({ ...buena, precioVenta: "", plantilla: "", fechaEvento: "" }).ok, true, "precio, plantilla y fecha son opcionales");
});

test("una venta inválida dice qué está mal", () => {
  const casos: [Record<string, unknown>, RegExp][] = [
    [{ ...buena, nombre: "A" }, /nombre/i],
    [{ ...buena, telefono: "123" }, /WhatsApp/],
    [{ ...buena, tipoEvento: "fiesta-rara" }, /tipo de evento/],
    [{ ...buena, plan: "diamante" }, /plan/i],
    [{ ...buena, plantilla: "../../etc/passwd" }, /plantilla/i],
    [{ ...buena, fechaEvento: "2027-02-30" }, /fecha/i],
    [{ ...buena, precioVenta: "-3" }, /mayor que cero/],
    [{ ...buena, precioVenta: "9999999" }, /parece un error/],
    [{ ...buena, clave: "" }, /clave/i],
  ];
  for (const [entrada, patron] of casos) {
    const r = validarNuevaVenta(entrada);
    assert.equal(r.ok, false);
    assert.match((r as { error: string }).error, patron);
  }
});

test("la clave del pedido está atada a la agencia: dos agencias nunca chocan y el doble clic repite la misma", () => {
  assert.equal(claveDeVenta("a", "k1"), claveDeVenta("a", "k1"));
  assert.notEqual(claveDeVenta("a", "k1"), claveDeVenta("b", "k1"));
});

test("planes que puede vender: los que tienen cupo (o crédito); comisión vende todos; sin libro, ninguno", () => {
  const saldos = { ...saldosVacios(), popular: 3, premium: 0 };
  const sinCredito = { permitido: false, limite: 0 };
  const a = planesParaVender({ modelo: "cupos", saldos, credito: sinCredito, usaCupos: true });
  assert.deepEqual(a.map((p) => [p.plan, p.puede]), [["esencial", false], ["popular", true], ["premium", false], ["luxury", false]]);
  const c = planesParaVender({ modelo: "cupos", saldos, credito: { permitido: true, limite: 2 }, usaCupos: true });
  assert.equal(c.find((p) => p.plan === "premium")!.puede, true, "con crédito puede vender aunque esté en cero");
  assert.ok(planesParaVender({ modelo: "comision", saldos: saldosVacios(), credito: sinCredito, usaCupos: false }).every((p) => p.puede));
  assert.ok(planesParaVender({ modelo: "cupos", saldos: saldosVacios(), credito: sinCredito, usaCupos: false }).every((p) => !p.puede));
});

/* ---------- solicitudes (7.4) ---------- */

test("solicitud de cupos: plan, cantidad entera y nota corta; el rechazo exige motivo", () => {
  assert.deepEqual(validarSolicitudCupos({ plan: "popular", cantidad: "20", nota: "  para   diciembre " }), { ok: true, solicitud: { plan: "popular", cantidad: 20, nota: "para diciembre" } });
  for (const mala of [{ plan: "x", cantidad: 5 }, { plan: "popular", cantidad: 0 }, { plan: "popular", cantidad: 2.5 }, { plan: "popular", cantidad: 10001 }]) {
    assert.equal(validarSolicitudCupos(mala).ok, false);
  }
  assert.equal(validarRechazo("no").ok, false);
  assert.deepEqual(validarRechazo("  Falta el pago anterior "), { ok: true, motivo: "Falta el pago anterior" });
  assert.ok(ESTADO_SOLICITUD.pendiente && ESTADO_SOLICITUD.aprobada && ESTADO_SOLICITUD.rechazada);
});

/* ---------- avisos (7.3) ---------- */

test("las preferencias de avisos: todo encendido salvo que se apague con false", () => {
  assert.deepEqual(sanearPreferencias(undefined), { formulario_completo: true, publicada: true, cupos_bajos: true, regalo: true });
  assert.deepEqual(sanearPreferencias({ publicada: false, cupos_bajos: "false", formulario_completo: 0 }), { formulario_completo: true, publicada: false, cupos_bajos: true, regalo: true });
  assert.equal(debeAvisar({ publicada: false }, "publicada"), false);
  assert.equal(debeAvisar({ publicada: false }, "cupos_bajos"), true);
  assert.equal(TIPOS_AVISO_AGENCIA.length, 4);
});

test("el correo a la agencia no lleva datos sensibles y escapa el nombre", () => {
  for (const tipo of ["formulario_completo", "publicada", "cupos_bajos"] as const) {
    const c = construirAvisoAgencia(tipo, { agencia: "A", cliente: '<img src=x onerror=alert(1)>', detalle: "Plan Popular: te quedan 2", urlBase: "https://x.test/", seccion: "cupos" });
    assert.doesNotMatch(c.cuerpo_html, /<img src=x/, `${tipo}: el nombre se escapa`);
    assert.doesNotMatch(c.cuerpo_html, /\/f\/|formulario\/|tel:|wa\.me|@.*\.test|respuestas/i, `${tipo}: no filtra enlaces del cliente ni contacto`);
    assert.match(c.cuerpo_html, /https:\/\/x\.test\/agencia/);
    assert.match(c.cuerpo_html, /Puedes apagar cada aviso/);
  }
});

test("solo se avisa a una cuenta activa, con el aviso encendido y el envío configurado; siempre a SU correo", () => {
  const ctx = { agencia: "A", cliente: "Ana", urlBase: "https://x.test" };
  const cuenta = { email: "a@agencia.test", estado: "activa", avisos: {} };
  const ok = decidirAvisoAgencia({ cuenta, tipo: "publicada", ctx, envioConfigurado: true });
  assert.equal(ok?.destinatario, "a@agencia.test");
  assert.equal(decidirAvisoAgencia({ cuenta, tipo: "publicada", ctx, envioConfigurado: true, esPruebas: true })?.asunto.startsWith("[PRUEBAS]"), true);
  assert.equal(decidirAvisoAgencia({ cuenta, tipo: "publicada", ctx, envioConfigurado: false }), null, "sin envío configurado no hace nada");
  assert.equal(decidirAvisoAgencia({ cuenta: null, tipo: "publicada", ctx, envioConfigurado: true }), null);
  assert.equal(decidirAvisoAgencia({ cuenta: { ...cuenta, estado: "pendiente" }, tipo: "publicada", ctx, envioConfigurado: true }), null);
  assert.equal(decidirAvisoAgencia({ cuenta: { ...cuenta, estado: "suspendida" }, tipo: "publicada", ctx, envioConfigurado: true }), null);
  assert.equal(decidirAvisoAgencia({ cuenta: { ...cuenta, avisos: { publicada: false } }, tipo: "publicada", ctx, envioConfigurado: true }), null, "la agencia lo apagó");
  assert.ok(decidirAvisoAgencia({ cuenta: { ...cuenta, avisos: { publicada: false } }, tipo: "cupos_bajos", ctx, envioConfigurado: true }), "apagar uno no apaga los demás");
  assert.equal(decidirAvisoAgencia({ cuenta: { ...cuenta, email: "no-es-correo" }, tipo: "publicada", ctx, envioConfigurado: true }), null);
});

test("el correo se busca por la agencia del pedido, nunca por datos del cliente", () => {
  const s = sinComentarios(fuente("src/lib/avisos-agencia-servidor.ts"));
  const cuerpo = s.slice(s.indexOf("export async function avisarALaAgencia"), s.indexOf("export async function avisarAgencia"));
  assert.match(cuerpo, /\.from\("cuentas_agencia"\)[\s\S]*\.eq\("agencia_id", agenciaId\)/);
  assert.match(cuerpo, /destinatario: decision\.destinatario/);
  assert.doesNotMatch(cuerpo, /clientes|telefono/);
  assert.match(cuerpo, /if \(!configuracionEnvio\(\)\) return/);
});

test("los avisos se disparan en los tres momentos: formulario completo, publicada y cupos bajos", () => {
  assert.match(fuente("src/app/api/formulario/[token]/route.ts"), /avisarALaAgencia\(supabase, pedido\.agencia_id as string, "formulario_completo"/);
  assert.match(fuente("src/lib/acciones-invitacion.ts"), /avisarALaAgencia\(crearClienteAdmin\(\), pedido\.agencia_id as string, "publicada"/);
  assert.match(fuente("src/lib/repaso-canales.ts"), /avisarALaAgencia\(admin, agenciaId, "cupos_bajos"/);
});

/* ---------- seguridad de las acciones de la agencia ---------- */

test("ninguna acción de la agencia recibe la agencia del navegador: sale de la sesión", () => {
  const s = sinComentarios(fuente("src/lib/acciones-venta-agencia.ts"));
  for (const fn of ["nuevaVentaAgencia", "editarPrecioVentaAgencia", "solicitarCupos", "guardarAvisosAgencia"]) {
    const firma = s.slice(s.indexOf(`export async function ${fn}`)).split("{")[0];
    assert.doesNotMatch(firma, /agenciaId|agencia_id/, `${fn} no debe aceptar la agencia como parámetro`);
    const cuerpo = s.slice(s.indexOf(`export async function ${fn}`)).split("export async function")[1] ?? s.slice(s.indexOf(`export async function ${fn}`));
    assert.match(cuerpo, /agenciaDeSesion\(\)/, `${fn} debe resolver la agencia con la sesión`);
  }
  assert.match(s, /rpc\("mi_agencia_id"\)/);
  assert.doesNotMatch(s, /exigirPermiso/, "la agencia no usa permisos del panel");
  assert.doesNotMatch(s, /formData\.get\("agencia/, "nunca se lee una agencia del formulario");
});

test("nueva venta: idempotente, comprueba cupo ANTES de crear, formulario antes que cupo y deshace si falla", () => {
  const s = sinComentarios(fuente("src/lib/acciones-venta-agencia.ts"));
  const venta = s.slice(s.indexOf("export async function nuevaVentaAgencia"), s.indexOf("export async function editarPrecioVentaAgencia"));
  const iClave = venta.indexOf('.eq("clave_eleccion", clave)');
  const iCupoPre = venta.indexOf("decidirConsumo(");
  const iPedido = venta.indexOf('.from("pedidos").insert(base)');
  const iForm = venta.indexOf('.from("formularios").insert');
  const iAsegurar = venta.indexOf("asegurarCupo(");
  assert.ok(iClave > 0 && iClave < iPedido, "primero la idempotencia");
  assert.ok(iCupoPre > 0 && iCupoPre < iPedido, "el cupo se comprueba antes de crear el pedido");
  assert.ok(iPedido < iForm && iForm < iAsegurar, "pedido → formulario → cupo");
  assert.match(venta, /await deshacer\(pedidoId\)/, "si el cupo falla todo se deshace");
  assert.match(venta, /origen: "portal_agencia"/);
  assert.match(venta, /canal: "agencia"/);
  assert.match(venta, /encolarAvisoEquipo\(\s*admin, "venta_portal_agencia"/);
  assert.match(venta, /limitarCompartido/);
  assert.match(venta, /Ese WhatsApp ya está registrado/, "no se reutiliza ni se revela una ficha ajena");
});

test("editar el precio: solo de su agencia, con historial y sin pedidos cancelados", () => {
  const s = sinComentarios(fuente("src/lib/acciones-venta-agencia.ts"));
  const f = s.slice(s.indexOf("export async function editarPrecioVentaAgencia"), s.indexOf("export async function solicitarCupos"));
  assert.match(f, /\.eq\("id", pedidoId\)\.eq\("agencia_id", agenciaId\)\.maybeSingle\(\)/);
  assert.match(f, /\.update\(\{ precio_venta_agencia: r\.precio \}\)\.eq\("id", pedidoId\)\.eq\("agencia_id", agenciaId\)/);
  assert.match(f, /registrarCambioPrecioVenta\(admin, \{ pedidoId, agenciaId/);
  assert.match(f, /cancelado/);
});

test("solicitar cupos no escribe en el libro; solo crea una solicitud (una pendiente por plan)", () => {
  const s = sinComentarios(fuente("src/lib/acciones-venta-agencia.ts"));
  const f = s.slice(s.indexOf("export async function solicitarCupos"), s.indexOf("export async function guardarAvisosAgencia"));
  assert.doesNotMatch(f, /agencia_movimientos|agencia_paquetes|agencia_pagos/);
  assert.match(f, /from\("solicitudes_cupos"\)\.insert/);
  assert.match(f, /23505/);
  const sql = fuente("supabase/migrations/20261214090000_ventas-portal-agencia.sql");
  assert.match(sql, /solicitudes_cupos_pendiente_idx[\s\S]*where estado = 'pendiente'/);
});

test("aprobar una solicitud la reclama ANTES de crear el paquete y rechazar exige motivo", () => {
  const s = sinComentarios(fuente("src/lib/acciones-cupos.ts"));
  const ap = s.slice(s.indexOf("export async function aprobarSolicitudCupos"), s.indexOf("export async function rechazarSolicitudCupos"));
  assert.ok(ap.indexOf('.eq("estado", "pendiente").select("id")') < ap.indexOf("crearPaqueteConCupos("), "se reclama primero");
  assert.match(ap, /exigirPermiso\(supabase, "registrar_pagos"\)/);
  assert.match(ap, /estado: "pendiente", resuelta_en: null/, "si el paquete falla, vuelve a pendiente");
  const re = s.slice(s.indexOf("export async function rechazarSolicitudCupos"));
  assert.match(re, /validarRechazo\(motivo\)/);
});

test("la migración de ventas no da escritura a las agencias y deja el historial de precios solo-agregar", () => {
  const sql = sinComentarios(fuente("supabase/migrations/20261214090000_ventas-portal-agencia.sql"));
  assert.doesNotMatch(sql, /grant (insert|update|delete)/i);
  for (const politica of sql.match(/create policy[\s\S]*?;/g) ?? []) {
    assert.match(politica, /es_del_equipo\(\)/, `una política sin es_del_equipo(): ${politica.slice(0, 80)}`);
  }
  assert.match(sql, /before update or delete on public\.precios_venta_historial/);
  assert.match(sql, /origen in \('equipo', 'catalogo', 'portal_agencia'\)/);
});

/* ---------- el recorrido, con dos agencias, en memoria (7.5) ---------- */

import { decidirConsumo, saldosPorPlan, desglosePorPlan, type Movimiento } from "@/lib/cupos";
import { economiaDeAgencia } from "@/lib/ganancias";
import { ventasDeAgencia, gananciaPorMes, totalGanancia, cuposDelPortal, cuentaDeAgencia, type DatosPortal } from "@/lib/portal-agencia";

test("dos agencias venden a la vez: cero cruces y el portal cuadra con las cuentas del equipo", () => {
  type Ag = { id: string; libro: (Movimiento & { creado: string })[]; pedidos: DatosPortal["pedidos"] };
  const agencias: Record<string, Ag> = { A: { id: "A", libro: [], pedidos: [] }, B: { id: "B", libro: [], pedidos: [] } };
  const compra = (a: Ag, cantidad: number) => a.libro.push({ plan: "popular", delta: cantidad, motivo: "compra", pedidoId: null, creado: "2026-12-01T00:00:00Z" });
  const vender = (a: Ag, id: string, precio: number | null, costo: number): boolean => {
    const d = decidirConsumo({ plan: "popular", saldo: saldosPorPlan(a.libro)["popular"], credito: { permitido: false, limite: 0 }, netoPedido: 0, autorizacion: null });
    if (d.accion !== "consumir") return false; // sin cupo no se puede enviar
    a.libro.push({ plan: "popular", delta: -1, motivo: "consumo", pedidoId: id, creado: "2026-12-05T00:00:00Z" });
    a.pedidos.push({
      id, cliente_nombre: `Cliente ${id}`, tipo_evento: "boda", fecha_evento: null, plan: "popular", estado: "formulario_enviado", creado_en: "2026-12-05T00:00:00Z",
      precio_venta_agencia: precio, costo_cupo: costo, cupo_plan: "popular", invitacion_slug: null, invitacion_estado: null, publicada_en: null,
    });
    return true;
  };
  const datosDe = (a: Ag, costoPaquete: number): DatosPortal => ({
    agencia: { id: a.id, nombre: a.id, codigo: a.id, modelo: "cupos", comision_pct: null, credito_permitido: false, limite_credito: 0 },
    pedidos: a.pedidos,
    movimientos: a.libro.map((m, i) => ({ id: String(i), plan: m.plan, delta: m.delta, motivo: m.motivo, pedido_id: m.pedidoId ?? null, cliente_nombre: null, creado_en: m.creado })),
    paquetes: [{ id: "p", plan: "popular", cantidad: a.libro.filter((m) => m.delta > 0).reduce((s, m) => s + m.delta, 0), precio_unitario: costoPaquete, total: 0, estado: "activo", creado_en: "2026-12-01T00:00:00Z" }],
    abonos: [], historial: [], solicitudes: [], avisos: { formulario_completo: true, publicada: true, cupos_bajos: true, regalo: true },
  });

  compra(agencias.A, 3); compra(agencias.B, 1);
  assert.equal(vender(agencias.A, "a1", 2500, 1500), true);
  assert.equal(vender(agencias.A, "a2", 3000, 1500), true);
  assert.equal(vender(agencias.B, "b1", 2000, 1400), true);
  assert.equal(vender(agencias.B, "b2", 2000, 1400), false, "B se quedó sin cupo: no se puede enviar");

  const a = datosDe(agencias.A, 1500), b = datosDe(agencias.B, 1400);
  // Cero cruces: cada portal solo tiene sus pedidos.
  assert.deepEqual(a.pedidos.map((p) => p.id), ["a1", "a2"]);
  assert.deepEqual(b.pedidos.map((p) => p.id), ["b1"]);
  // Cupos: lo que muestra el portal = el libro = comprado − vendido.
  assert.equal(cuposDelPortal(a.movimientos).total, 1);
  assert.equal(cuposDelPortal(b.movimientos).total, 0);
  assert.ok(cuposDelPortal(b.movimientos).planes.find((p) => p.plan === "popular")!.sinCupos);
  assert.equal(desglosePorPlan(agencias.A.libro).find((d) => d.plan === "popular")!.disponibles, 1);
  // Ganancias: el portal y las cuentas del equipo coinciden, agencia por agencia (cuadre en 0).
  for (const d of [a, b]) {
    const portal = totalGanancia(gananciaPorMes(ventasDeAgencia(d))).ganancia;
    const equipo = economiaDeAgencia({
      paquetes: d.paquetes.map((p) => ({ cantidad: p.cantidad, precioUnitario: p.precio_unitario })),
      consumos: d.pedidos.map((p) => ({ costoCupo: Number(p.costo_cupo), precioVenta: p.precio_venta_agencia })),
    });
    assert.equal(portal - equipo.gananciaAgencia, 0);
    assert.equal(cuentaDeAgencia(d).economia.cuposDisponibles, cuposDelPortal(d.movimientos).total);
  }
  assert.equal(totalGanancia(gananciaPorMes(ventasDeAgencia(a))).ganancia, 2500);
  assert.equal(totalGanancia(gananciaPorMes(ventasDeAgencia(b))).ganancia, 600);
});
