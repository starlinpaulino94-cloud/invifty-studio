import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import { decidirNuevoVencimiento, esFechaReal } from "@/lib/vencimientos";
import { etiquetaDeAccion } from "@/lib/historial-auditoria";

const raiz = path.resolve(import.meta.dirname, "..");
const fuente = (ruta: string) => readFileSync(path.join(raiz, ruta), "utf8");

const HOY = new Date("2026-12-07T15:00:00Z");
const base = { motivo: "renovó seis meses más", estado: "activa" as const, fechaEntrega: "2026-06-01", fechaActual: "2026-12-01", hoy: HOY };

test("fechas: solo «YYYY-MM-DD» que existen en el calendario", () => {
  assert.equal(esFechaReal("2027-02-28"), true);
  assert.equal(esFechaReal("2027-02-31"), false);
  assert.equal(esFechaReal("2028-02-29"), true);
  assert.equal(esFechaReal("2027-2-3"), false);
  assert.equal(esFechaReal(null), false);
  assert.equal(esFechaReal("mañana"), false);
});

test("mover el vencimiento hacia adelante de una invitación viva: solo cambia la fecha", () => {
  const d = decidirNuevoVencimiento({ ...base, fecha: "2027-06-01" });
  assert.deepEqual(d, { ok: true, fecha: "2027-06-01", estadoNuevo: null, motivo: "renovó seis meses más" });
});

test("renovar una VENCIDA con fecha futura la vuelve «activa»; con fecha de hoy también", () => {
  assert.equal((decidirNuevoVencimiento({ ...base, estado: "vencida", fecha: "2027-03-01" }) as { estadoNuevo: string }).estadoNuevo, "activa");
  assert.equal((decidirNuevoVencimiento({ ...base, estado: "vencida", fecha: "2026-12-07" }) as { estadoNuevo: string }).estadoNuevo, "activa");
});

test("una vencida movida a otra fecha que también ya pasó sigue vencida (sin cambio de estado)", () => {
  const d = decidirNuevoVencimiento({ ...base, estado: "vencida", fecha: "2026-12-05", fechaActual: "2026-12-01" });
  assert.equal(d.ok && d.estadoNuevo, null);
});

test("una viva movida a una fecha que ya pasó queda «vencida» al instante", () => {
  for (const estado of ["entregada", "activa"] as const) {
    const d = decidirNuevoVencimiento({ ...base, estado, fecha: "2026-12-06" });
    assert.equal(d.ok && d.estadoNuevo, "vencida");
  }
});

test("rechaza: estado sin vencimiento, fecha inválida, igual, anterior a la entrega, a más de 5 años, sin motivo", () => {
  const err = (o: Record<string, unknown>) => { const d = decidirNuevoVencimiento({ ...base, fecha: "2027-06-01", ...o } as never); return d.ok ? null : d.error; };
  assert.match(err({ estado: "formulario_completado" })!, /ya entregada/);
  assert.match(err({ estado: "cancelado" })!, /ya entregada/);
  assert.match(err({ fecha: "2027-02-30" })!, /válida/);
  assert.match(err({ fecha: "" })!, /válida/);
  assert.match(err({ fecha: "2026-12-01" })!, /ya es la fecha/);
  assert.match(err({ fecha: "2026-05-31" })!, /anterior a la fecha de entrega/);
  assert.match(err({ fecha: "2031-12-08" })!, /5 años/);
  assert.equal(err({ fecha: "2031-12-07" }), null, "justo 5 años sí");
  assert.match(err({ motivo: "  hi " })!, /motivo/);
  assert.match(err({ motivo: undefined })!, /motivo/);
  assert.match(err({ motivo: "x".repeat(301) })!, /largo/);
});

test("el motivo se limpia (espacios repetidos) y la fecha de entrega con hora no estorba", () => {
  const d = decidirNuevoVencimiento({ ...base, fecha: "2027-06-01", motivo: "  renovó   seis \n meses  ", fechaEntrega: "2026-06-01T10:00:00Z" });
  assert.equal(d.ok && d.motivo, "renovó seis meses");
});

test("la acción exige permiso de edición, borra el aviso, firma el cambio y se muestra en el historial", () => {
  const a = fuente("src/lib/acciones-vencimiento.ts");
  assert.match(a, /exigirPermiso\(supabase, "editar_fichas"\)/);
  assert.match(a, /aviso_vencimiento_en: null/);
  assert.match(a, /registrarAccion\(supabase, quien, "pedido:cambiar_vencimiento"/);
  assert.match(a, /registrarCambioEstado/);
  assert.equal(etiquetaDeAccion("pedido:cambiar_vencimiento"), "Se cambió la fecha de vencimiento");
  const pagina = fuente("src/app/panel/pedidos/[id]/page.tsx");
  assert.match(pagina, /pedido:cambiar_vencimiento/);
  assert.match(pagina, /<CambiarVencimiento/);
});
