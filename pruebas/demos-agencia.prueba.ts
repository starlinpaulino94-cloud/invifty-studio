import test from "node:test";
import assert from "node:assert/strict";

import {
  DIAS_SIN_MOVIMIENTO, ESTADOS_DEMO, efectosDeEstado, enlaceValido, estaAbierta, estaOlvidada, exigeMotivo,
  fechaValida, filtrarDemos, limpiarAnotacion, limpiarDemo, ordenarDemos, resumenDeDemos, resumenPorAgencia,
  seguimientoDeHoy, seguimientoVencido, type DemoFila,
} from "@/lib/demos-agencia";

const HOY = "2026-12-10";
const AHORA = Date.parse("2026-12-10T15:00:00Z");
const UUID = "a1a00000-0000-4000-8000-00000000a001";

function demo(extra: Partial<DemoFila> = {}): DemoFila {
  return {
    id: "d" + Math.random().toString(36).slice(2), agencia_id: UUID, agencia: "Eventos Soleil", titulo: "XV rosa",
    tipo_evento: "xv_anos", plantilla_html_id: null, invitacion_id: null, enlace: null, estado: "enviada",
    canal: "whatsapp", contacto: "Marta", enviada_en: "2026-12-01", proximo_contacto: null, resultado: null,
    notas: null, estado_cambiado_en: "2026-12-09T10:00:00Z", creado_en: "2026-12-01T10:00:00Z", ...extra,
  };
}

test("estados: hay cuatro abiertos y dos de cierre", () => {
  assert.equal(ESTADOS_DEMO.length, 6);
  assert.deepEqual(ESTADOS_DEMO.filter(estaAbierta), ["preparando", "enviada", "vista", "seguimiento"]);
  assert.equal(estaAbierta("ganada"), false);
  assert.equal(estaAbierta("perdida"), false);
  assert.equal(estaAbierta("inventado"), false);
});

test("fecha válida: rechaza días que no existen y años absurdos", () => {
  assert.equal(fechaValida("2026-12-10"), true);
  assert.equal(fechaValida("2026-02-31"), false);
  assert.equal(fechaValida("2026-13-01"), false);
  assert.equal(fechaValida("26-12-10"), false);
  assert.equal(fechaValida("1999-01-01"), false);
  assert.equal(fechaValida(""), false);
});

test("enlace válido: solo http(s) sin espacios", () => {
  assert.equal(enlaceValido("https://invifty.com/modelos/a/xv"), true);
  assert.equal(enlaceValido("http://localhost:3000/x"), true);
  assert.equal(enlaceValido("javascript:alert(1)"), false);
  assert.equal(enlaceValido("ftp://x.com/a"), false);
  assert.equal(enlaceValido("https://a b.com"), false);
  assert.equal(enlaceValido("https://" + "a".repeat(600)), false);
});

test("limpiar: lo mínimo es un título y una agencia o un prospecto", () => {
  assert.equal(limpiarDemo({}, HOY).ok, false);
  assert.equal(limpiarDemo({ titulo: "X" }, HOY).ok, false);
  const sinAgencia = limpiarDemo({ titulo: "Demo XV" }, HOY);
  assert.equal(sinAgencia.ok, false);
  assert.match((sinAgencia as { error: string }).error, /agencia/i);

  const conAgencia = limpiarDemo({ titulo: "  Demo   XV  ", agencia_id: UUID }, HOY);
  assert.ok(conAgencia.ok);
  assert.equal(conAgencia.ok && conAgencia.demo.titulo, "Demo XV");
  assert.equal(conAgencia.ok && conAgencia.demo.prospecto, null);

  const prospecto = limpiarDemo({ titulo: "Demo XV", prospecto: "Bodas del Este" }, HOY);
  assert.ok(prospecto.ok);
  assert.equal(prospecto.ok && prospecto.demo.agencia_id, null);
  assert.equal(prospecto.ok && prospecto.demo.prospecto, "Bodas del Este");
});

test("limpiar: con agencia dada de alta el prospecto se descarta", () => {
  const r = limpiarDemo({ titulo: "Demo", agencia_id: UUID, prospecto: "Otro nombre" }, HOY);
  assert.ok(r.ok);
  assert.equal(r.ok && r.demo.prospecto, null);
});

test("limpiar: rechaza ids, tipos, canales, enlaces y fechas inválidos con un motivo claro", () => {
  const base = { titulo: "Demo", agencia_id: UUID };
  const malo = (extra: Record<string, unknown>) => limpiarDemo({ ...base, ...extra }, HOY);
  assert.equal(malo({ agencia_id: "no-es-uuid" }).ok, false);
  assert.equal(malo({ plantilla_html_id: "x" }).ok, false);
  assert.equal(malo({ invitacion_id: "x" }).ok, false);
  assert.equal(malo({ tipo_evento: "fiesta_inventada" }).ok, false);
  assert.equal(malo({ canal: "paloma" }).ok, false);
  assert.equal(malo({ enlace: "javascript:alert(1)" }).ok, false);
  assert.equal(malo({ enviada_en: "2026-02-31" }).ok, false);
  assert.equal(malo({ proximo_contacto: "mañana" }).ok, false);
  const futura = malo({ enviada_en: "2026-12-11" });
  assert.equal(futura.ok, false);
  assert.match((futura as { error: string }).error, /futura/);
});

test("limpiar: guarda lo bueno y recorta lo largo", () => {
  const r = limpiarDemo(
    {
      titulo: "T".repeat(300), agencia_id: UUID, tipo_evento: "xv_anos", canal: "whatsapp", contacto: " Marta  Pérez ",
      enlace: "https://invifty.com/x", enviada_en: "2026-12-10", proximo_contacto: "2026-12-17", notas: "N".repeat(900),
    },
    HOY
  );
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.demo.titulo.length, 120);
  assert.equal(r.demo.notas?.length, 500);
  assert.equal(r.demo.contacto, "Marta Pérez");
  assert.equal(r.demo.enviada_en, "2026-12-10"); // hoy sí vale
  assert.equal(r.demo.proximo_contacto, "2026-12-17"); // el próximo contacto sí puede ser futuro
});

test("anotación: mínimo dos letras y se recorta", () => {
  assert.equal(limpiarAnotacion("").ok, false);
  assert.equal(limpiarAnotacion("a").ok, false);
  assert.equal(limpiarAnotacion(42).ok, false);
  const r = limpiarAnotacion("  Le gustó el sobre  ");
  assert.ok(r.ok);
  assert.equal(r.ok && r.texto, "Le gustó el sobre");
  const larga = limpiarAnotacion("x".repeat(900));
  assert.equal(larga.ok && larga.texto.length, 500);
});

test("efectos de estado: al enviar se pone la fecha de hoy y al cerrar se quita el seguimiento", () => {
  const a = efectosDeEstado({ enviada_en: null, proximo_contacto: "2026-12-12" }, "enviada", HOY);
  assert.deepEqual(a, { enviada_en: HOY, proximo_contacto: "2026-12-12" });
  const b = efectosDeEstado({ enviada_en: "2026-12-01", proximo_contacto: "2026-12-12" }, "vista", HOY);
  assert.equal(b.enviada_en, "2026-12-01"); // no pisa la fecha que ya había
  const c = efectosDeEstado({ enviada_en: "2026-12-01", proximo_contacto: "2026-12-12" }, "ganada", HOY);
  assert.equal(c.proximo_contacto, null);
  assert.equal(efectosDeEstado({ enviada_en: null, proximo_contacto: null }, "perdida", HOY).proximo_contacto, null);
  // Volver a «preparando» no inventa una fecha de envío.
  assert.equal(efectosDeEstado({ enviada_en: null, proximo_contacto: null }, "preparando", HOY).enviada_en, null);
});

test("perder una demo exige motivo; ganarla no", () => {
  assert.equal(exigeMotivo("perdida"), true);
  assert.equal(exigeMotivo("ganada"), false);
  assert.equal(exigeMotivo("enviada"), false);
});

test("seguimiento: vencido solo si está abierta y la fecha ya pasó", () => {
  assert.equal(seguimientoVencido({ estado: "enviada", proximo_contacto: "2026-12-09" }, HOY), true);
  assert.equal(seguimientoVencido({ estado: "enviada", proximo_contacto: HOY }, HOY), false);
  assert.equal(seguimientoVencido({ estado: "enviada", proximo_contacto: null }, HOY), false);
  assert.equal(seguimientoVencido({ estado: "ganada", proximo_contacto: "2026-12-01" }, HOY), false);
  assert.equal(seguimientoDeHoy({ estado: "vista", proximo_contacto: HOY }, HOY), true);
  assert.equal(seguimientoDeHoy({ estado: "perdida", proximo_contacto: HOY }, HOY), false);
});

test("olvidada: abierta, sin moverse hace una semana y sin contacto agendado", () => {
  const vieja = "2026-11-30T10:00:00Z";
  assert.equal(estaOlvidada({ estado: "enviada", estado_cambiado_en: vieja, proximo_contacto: null }, AHORA), true);
  assert.equal(estaOlvidada({ estado: "enviada", estado_cambiado_en: vieja, proximo_contacto: "2026-12-20" }, AHORA), false);
  assert.equal(estaOlvidada({ estado: "ganada", estado_cambiado_en: vieja, proximo_contacto: null }, AHORA), false);
  assert.equal(estaOlvidada({ estado: "enviada", estado_cambiado_en: "2026-12-09T10:00:00Z", proximo_contacto: null }, AHORA), false);
  assert.ok(DIAS_SIN_MOVIMIENTO >= 3);
});

test("resumen: cuenta por estado, vencidas, de hoy y la tasa de cierre", () => {
  const filas = [
    demo({ estado: "preparando" }),
    demo({ estado: "enviada", proximo_contacto: "2026-12-05" }),
    demo({ estado: "vista", proximo_contacto: HOY }),
    demo({ estado: "ganada" }),
    demo({ estado: "ganada" }),
    demo({ estado: "ganada" }),
    demo({ estado: "perdida" }),
  ];
  const r = resumenDeDemos(filas, HOY, AHORA);
  assert.equal(r.total, 7);
  assert.equal(r.abiertas, 3);
  assert.equal(r.vencidas, 1);
  assert.equal(r.paraHoy, 1);
  assert.equal(r.ganadas, 3);
  assert.equal(r.perdidas, 1);
  assert.equal(r.tasaDeCierre, 75);
  assert.equal(r.porEstado.vista, 1);
});

test("resumen: sin cerradas no hay tasa (null, no 0 %)", () => {
  assert.equal(resumenDeDemos([demo()], HOY, AHORA).tasaDeCierre, null);
  assert.equal(resumenDeDemos([], HOY, AHORA).total, 0);
  assert.equal(resumenDeDemos([], HOY, AHORA).tasaDeCierre, null);
});

test("filtrar: por estado, por grupo, por agencia, vencidas y texto sin acentos", () => {
  const a = demo({ estado: "enviada", agencia: "Eventos Soleil", titulo: "XV rosa" });
  const b = demo({ estado: "ganada", agencia_id: "b1b00000-0000-4000-8000-00000000b001", agencia: "Bodas del Este", titulo: "Boda verde", contacto: "José" });
  const c = demo({ estado: "vista", proximo_contacto: "2026-12-01", titulo: "Cumple" });
  const todas = [a, b, c];
  assert.equal(filtrarDemos(todas, {}, HOY).length, 3);
  assert.deepEqual(filtrarDemos(todas, { estado: "abiertas" }, HOY), [a, c]);
  assert.deepEqual(filtrarDemos(todas, { estado: "cerradas" }, HOY), [b]);
  assert.deepEqual(filtrarDemos(todas, { estado: "vista" }, HOY), [c]);
  assert.deepEqual(filtrarDemos(todas, { agenciaId: b.agencia_id! }, HOY), [b]);
  assert.deepEqual(filtrarDemos(todas, { soloVencidas: true }, HOY), [c]);
  assert.deepEqual(filtrarDemos(todas, { q: "jose" }, HOY), [b]); // sin acento y por contacto
  assert.deepEqual(filtrarDemos(todas, { q: "BODAS" }, HOY), [b]);
  assert.deepEqual(filtrarDemos(todas, { q: "nada" }, HOY), []);
});

test("ordenar: primero las vencidas, luego por fecha, las sin fecha al final y las cerradas al fondo", () => {
  const vencida = demo({ titulo: "vencida", proximo_contacto: "2026-12-01" });
  const proxima = demo({ titulo: "proxima", proximo_contacto: "2026-12-12" });
  const sinFecha = demo({ titulo: "sin fecha", proximo_contacto: null });
  const ganada = demo({ titulo: "ganada", estado: "ganada", estado_cambiado_en: "2026-12-09T12:00:00Z" });
  const perdidaVieja = demo({ titulo: "perdida", estado: "perdida", estado_cambiado_en: "2026-11-01T12:00:00Z" });
  const r = ordenarDemos([perdidaVieja, sinFecha, ganada, proxima, vencida]).map((d) => d.titulo);
  assert.deepEqual(r, ["vencida", "proxima", "sin fecha", "ganada", "perdida"]);
});

test("por agencia: una línea por agencia, con las que más atención piden arriba", () => {
  const filas = [
    demo({ agencia: "Soleil", estado: "enviada" }),
    demo({ agencia: "Soleil", estado: "ganada", estado_cambiado_en: "2026-12-09T10:00:00Z" }),
    demo({ agencia: "Este", agencia_id: "b1b00000-0000-4000-8000-00000000b001", estado: "vista", proximo_contacto: "2026-12-01" }),
    demo({ agencia: "Prospecto Uno", agencia_id: null, estado: "preparando" }),
    demo({ agencia: "prospecto uno", agencia_id: null, estado: "perdida" }), // mismo prospecto, otra escritura
  ];
  const r = resumenPorAgencia(filas, HOY);
  assert.equal(r.length, 3);
  assert.equal(r[0].agencia, "Este"); // tiene una vencida
  const soleil = r.find((x) => x.agencia === "Soleil");
  assert.equal(soleil?.demos, 2);
  assert.equal(soleil?.ganadas, 1);
  assert.equal(soleil?.abiertas, 1);
  const prospecto = r.find((x) => x.agencia_id === null);
  assert.equal(prospecto?.demos, 2); // se juntan aunque cambien mayúsculas
});
