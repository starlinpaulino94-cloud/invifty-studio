import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import { validarCortesia, costoConRegalos, regalosSinGastar, RAZONES_CORTESIA, MAX_CORTESIA } from "@/lib/cupos";
import { cuposTexto, usadosDeTexto, regalosDeLaAgencia, rotuloMovimiento } from "@/lib/portal-agencia";
import { construirAvisoAgencia } from "@/lib/avisos-agencia";

const raiz = path.resolve(import.meta.dirname, "..");
const fuente = (ruta: string) => readFileSync(path.join(raiz, ruta), "utf8");

/* ---------------- Regalar invitaciones ---------------- */

test("regalar: plan, cantidad entera de 1 al tope y una razón de la lista", () => {
  const ok = validarCortesia({ plan: "popular", cantidad: "5", razon: "trabajo", detalle: "vendió 12 en noviembre" });
  assert.deepEqual(ok, { ok: true, plan: "popular", delta: 5, razon: "trabajo", nota: "Reconocimiento por su trabajo — vendió 12 en noviembre" });
  const sinDetalle = validarCortesia({ plan: "luxury", cantidad: 1, razon: "enganche" });
  assert.equal(sinDetalle.ok && sinDetalle.nota, "Enganche inicial (bienvenida)");
  const err = (e: Record<string, unknown>) => { const r = validarCortesia({ plan: "popular", cantidad: 3, razon: "trabajo", ...e }); return r.ok ? null : r.error; };
  assert.match(err({ plan: "gratis" })!, /plan/);
  assert.match(err({ cantidad: 0 })!, /entero/);
  assert.match(err({ cantidad: -2 })!, /entero/);
  assert.match(err({ cantidad: 1.5 })!, /entero/);
  assert.match(err({ cantidad: "abc" })!, /entero/);
  assert.match(err({ cantidad: MAX_CORTESIA + 1 })!, /Máximo/);
  assert.equal(err({ cantidad: MAX_CORTESIA }), null);
  assert.match(err({ razon: "porque sí" })!, /razón/);
  assert.match(err({ razon: undefined })!, /razón/);
});

test("«Otra razón» exige explicarla; las demás no", () => {
  const e = (detalle: unknown) => { const r = validarCortesia({ plan: "popular", cantidad: 2, razon: "otra", detalle }); return r.ok ? null : r.error; };
  assert.match(e("")!, /Explica/);
  assert.match(e("ok")!, /Explica/);
  assert.equal(e("cumpleaños de la dueña"), null);
  assert.equal(RAZONES_CORTESIA.some((r) => r.id === "otra"), true);
});

test("los regalos se gastan primero y salen en 0; sin regalos pendientes vale lo normal", () => {
  assert.equal(regalosSinGastar(5, 0), 5);
  assert.equal(regalosSinGastar(5, 5), 0);
  assert.equal(regalosSinGastar(5, 9), 0, "nunca negativo");
  assert.equal(costoConRegalos(3, 1500), 0);
  assert.equal(costoConRegalos(0, 1500), 1500);
  // Cinco regalos y siete ventas del plan: las 5 primeras gratis, las 2 siguientes al precio de su paquete.
  const costos: number[] = [];
  let gratis = 0;
  for (let i = 0; i < 7; i++) {
    const c = costoConRegalos(regalosSinGastar(5, gratis), 1500);
    if (c === 0) gratis++;
    costos.push(c);
  }
  assert.deepEqual(costos, [0, 0, 0, 0, 0, 1500, 1500]);
});

test("la agencia ve «Regalo de Invifty» y cuántos le han regalado (sin la razón interna)", () => {
  assert.equal(rotuloMovimiento("cortesia", 5), "🎁 Regalo de Invifty");
  const r = regalosDeLaAgencia([
    { plan: "popular", delta: 5, motivo: "cortesia" },
    { plan: "popular", delta: 2, motivo: "cortesia" },
    { plan: "luxury", delta: 1, motivo: "cortesia" },
    { plan: "popular", delta: 10, motivo: "compra" },
    { plan: "popular", delta: -1, motivo: "consumo" },
  ]);
  assert.equal(r.total, 8);
  assert.deepEqual(r.porPlan, [{ plan: "popular", cantidad: 7 }, { plan: "luxury", cantidad: 1 }]);
  assert.deepEqual(regalosDeLaAgencia([]), { total: 0, porPlan: [] });
  // La vista de la agencia no entrega la nota (la razón es interna).
  const vista = fuente("supabase/migrations/20261213090000_portal-agencia.sql");
  const v = vista.slice(vista.indexOf("create or replace view public.v_cupos_agencia"), vista.indexOf("create or replace view public.v_paquetes_agencia"));
  assert.doesNotMatch(v, /nota/);
});

test("el correo del regalo le llega a la agencia con lo regalado y sin datos internos", () => {
  const c = construirAvisoAgencia("regalo", { agencia: "Caribe", detalle: "5 invitaciones del plan Popular", urlBase: "https://x.test", seccion: "cupos" });
  assert.match(c.asunto, /regaló/);
  assert.match(c.cuerpo_html, /5 invitaciones del plan Popular/);
  assert.match(c.cuerpo_html, /https:\/\/x\.test\/agencia\/cupos/);
});

test("la acción exige permiso de administración, firma, deja la razón en la auditoría y avisa a la agencia", () => {
  const a = fuente("src/lib/acciones-cupos.ts");
  const cuerpo = a.slice(a.indexOf("export async function regalarCupos"), a.indexOf("export async function guardarModeloDeAgencia"));
  assert.match(cuerpo, /exigirPermiso\(supabase, "anular_pagos"\)/);
  assert.match(cuerpo, /motivo: "cortesia"/);
  assert.match(cuerpo, /registrarAccion\(supabase, quien, "cupo:cortesia"/);
  assert.match(cuerpo, /avisarALaAgencia\(/);
  assert.match(fuente("src/lib/cupos-servidor.ts"), /costoConRegalos\(pendientes/);
  assert.match(fuente("src/app/panel/agencias/[id]/page.tsx"), /<FormularioCortesia/);
});

/* ---------------- Portal en el celular ---------------- */

test("plurales correctos: «1 cupo», «1 usado de 15»", () => {
  assert.equal(cuposTexto(1), "1 cupo");
  assert.equal(cuposTexto(0), "0 cupos");
  assert.equal(cuposTexto(3), "3 cupos");
  assert.equal(usadosDeTexto(1, 15), "1 usado de 15");
  assert.equal(usadosDeTexto(4, 15), "4 usados de 15");
});

test("el menú: barra fija abajo en el celular (con zona segura y «Vender» al centro) y pestañas arriba en PC", () => {
  const m = fuente("src/components/agencia/MenuAgencia.tsx");
  assert.match(m, /md:hidden fixed bottom-0/);
  assert.match(m, /env\(safe-area-inset-bottom\)/);
  assert.match(m, /hidden md:block/);
  assert.match(m, /DE_LA_BARRA = \["", "invitaciones", "nueva-venta", "cupos"\]/);
  // El contenido deja espacio para que la barra fija no tape nada.
  assert.match(fuente("src/components/agencia/Marco.tsx"), /pb-28 md:pb-10/);
});

test("los campos de formulario del portal miden 16 px en el celular (si no, el iPhone hace zoom al tocarlos)", () => {
  for (const f of [
    "src/components/agencia/NuevaVenta.tsx", "src/components/agencia/SolicitarCupos.tsx", "src/components/agencia/EditarPrecioVenta.tsx",
    "src/components/agencia/EnlaceAgencia.tsx", "src/components/agencia/Portal.tsx", "src/app/agencia/entrar/page.tsx", "src/components/portal/FormActivar.tsx",
  ]) {
    const s = fuente(f);
    assert.match(s, /text-base sm:text-sm/, `${f} sin tamaño de 16 px en celular`);
    assert.doesNotMatch(s, /(rounded-xl px-[34] py-[23](\.5)? (text-white )?)text-sm (bg-white|focus)/, `${f} aún tiene un campo de 14 px`);
  }
});
