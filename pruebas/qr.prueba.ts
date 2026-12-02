import test from "node:test";
import assert from "node:assert/strict";

import { tieneQr } from "@/lib/checkin";
import { contratoDePedido, snapshotDeContrato } from "@/lib/capacidades";
import type { Plan } from "@/lib/tipos";

/**
 * EL QR POR INVITACIÓN Y LA PUERTA
 * =================================
 * Es de Premium y Luxury. Se valida en pantalla, en la hoja de QR y en la
 * API de la puerta: ocultar el botón no es seguridad.
 */

test("Premium y Luxury tienen el QR; Esencial y Popular no", () => {
  const tiene = (plan: Plan) => tieneQr(contratoDePedido({ plan }));
  assert.equal(tiene("esencial"), false);
  assert.equal(tiene("popular"), false);
  assert.equal(tiene("premium"), true);
  assert.equal(tiene("luxury"), true);
});

test("un contrato viejo que lo pagó como promesa lo conserva", () => {
  const foto = JSON.parse(JSON.stringify(snapshotDeContrato("premium", new Date("2026-08-20T12:00:00Z"))));
  for (const c of foto.capacidades) if (c.id === "qr_individual") c.estado = "vendida_sin_implementar";
  assert.equal(tieneQr(contratoDePedido({ plan: "premium", capacidades_contratadas: foto })), true);
});

test("un contrato de Premium que se congeló SIN el QR no lo gana por cambiar el catálogo", () => {
  const foto = JSON.parse(JSON.stringify(snapshotDeContrato("premium", new Date("2026-08-20T12:00:00Z"))));
  foto.capacidades = foto.capacidades.filter((c: { id: string }) => c.id !== "qr_individual");
  assert.equal(tieneQr(contratoDePedido({ plan: "premium", capacidades_contratadas: foto })), false);
});

// ---- Rondas de cambios (revisiones)

import { resumenDeRondas, rondasDeCambios } from "@/lib/revision";

test("una ronda es una revisión en la que el cliente pidió cambios", () => {
  assert.equal(rondasDeCambios([]), 0);
  assert.equal(
    rondasDeCambios([
      { estado: "abierta" },
      { estado: "cambios_solicitados" },
      { estado: "aprobada" },
      { estado: "cambios_solicitados" },
    ]),
    2
  );
});

test("sin tope en el plan solo se cuenta; con tope, avisa al llegar", () => {
  assert.deepEqual(resumenDeRondas(0, null), { texto: "0 rondas de cambios pedidas por el cliente", aviso: false });
  assert.deepEqual(resumenDeRondas(1, null), { texto: "1 ronda de cambios pedida por el cliente", aviso: false });
  assert.equal(resumenDeRondas(5, Infinity).aviso, false);
  assert.deepEqual(resumenDeRondas(2, 3), { texto: "2 de 3 rondas incluidas", aviso: false });
  assert.equal(resumenDeRondas(3, 3).aviso, true);
  assert.equal(resumenDeRondas(4, 3).aviso, true);
});
