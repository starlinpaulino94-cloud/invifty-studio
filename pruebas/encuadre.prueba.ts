import test from "node:test";
import assert from "node:assert/strict";

import {
  LADO_MAXIMO_SALIDA, fraccionVisible, nombreDeRatio, ratioValido, recorteDe, salidaCompleta, salidaLlenar,
} from "@/lib/encuadre";

const casi = (a: number, b: number, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≉ ${b}`);

test("recorte: una foto horizontal en un marco vertical recorta los lados, no el alto", () => {
  const r = recorteDe(3000, 2000, 4 / 5);
  casi(r.sh, 2000);
  casi(r.sw / r.sh, 4 / 5);
  casi(r.sx, (3000 - r.sw) / 2); // centrada
  casi(r.sy, 0);
});

test("recorte: una foto vertical en un marco cuadrado recorta arriba y abajo", () => {
  const r = recorteDe(1000, 1500, 1);
  casi(r.sw, 1000);
  casi(r.sh, 1000);
  casi(r.sy, 250);
});

test("recorte: la ventana siempre queda dentro de la foto, con cualquier zoom y posición", () => {
  for (const zoom of [1, 1.3, 2, 3, 0.2, NaN]) {
    for (const cx of [-1, 0, 0.5, 1, 4, NaN]) {
      for (const cy of [-1, 0, 0.5, 1, 4, NaN]) {
        const r = recorteDe(1234, 987, 2 / 3, zoom, cx, cy);
        assert.ok(r.sx >= -1e-9 && r.sy >= -1e-9, "no se sale por arriba/izquierda");
        assert.ok(r.sx + r.sw <= 1234 + 1e-6 && r.sy + r.sh <= 987 + 1e-6, "no se sale por abajo/derecha");
        casi(r.sw / r.sh, 2 / 3, 1e-9);
      }
    }
  }
});

test("recorte: el zoom acerca (ventana más chica) y nunca aleja", () => {
  const sin = recorteDe(2000, 3000, 2 / 3, 1);
  const con = recorteDe(2000, 3000, 2 / 3, 2);
  casi(con.sw, sin.sw / 2);
  const menor = recorteDe(2000, 3000, 2 / 3, 0.3);
  casi(menor.sw, sin.sw); // zoom < 1 se trata como 1
});

test("recorte: cx 0 y 1 llevan la ventana a cada borde", () => {
  const izq = recorteDe(3000, 2000, 1, 1, 0, 0.5);
  const der = recorteDe(3000, 2000, 1, 1, 1, 0.5);
  casi(izq.sx, 0);
  casi(der.sx + der.sw, 3000);
});

test("salida llenar: tiene la forma del marco y no pasa del lado máximo", () => {
  const s = salidaLlenar(6000, 4000, 4 / 5);
  assert.ok(Math.max(s.w, s.h) <= LADO_MAXIMO_SALIDA);
  assert.ok(Math.abs(s.w / s.h - 4 / 5) < 0.01);
});

test("salida llenar: no agranda una foto chica", () => {
  const s = salidaLlenar(400, 500, 4 / 5);
  assert.equal(s.w, 400);
  assert.equal(s.h, 500);
});

test("salida completa: la foto entera cabe en el lienzo, centrada y sin deformarse", () => {
  // Foto horizontal en marco vertical: se ve de ancho a ancho con franjas arriba y abajo.
  const s = salidaCompleta(3000, 2000, 2 / 3);
  assert.ok(Math.abs(s.w / s.h - 2 / 3) < 0.01);
  assert.ok(s.dx >= -1e-6 && s.dy >= -1e-6);
  assert.ok(s.dx + s.dw <= s.w + 1e-6 && s.dy + s.dh <= s.h + 1e-6);
  casi(s.dw / s.dh, 3000 / 2000, 1e-6); // misma proporción que la foto
  casi(s.dx, (s.w - s.dw) / 2);
  casi(s.dy, (s.h - s.dh) / 2);
  assert.ok(s.dy > 0, "hay franja arriba y abajo");
});

test("salida completa: si la foto ya tiene la forma del marco, la llena sin franjas", () => {
  const s = salidaCompleta(2000, 2500, 4 / 5);
  casi(s.dx, 0, 0.6);
  casi(s.dy, 0, 0.6);
});

test("fracción visible: avisa cuánto se corta", () => {
  const f = fraccionVisible(3000, 2000, 4 / 5);
  casi(f.alto, 1);
  assert.ok(f.ancho < 0.6);
  const igual = fraccionVisible(800, 1000, 4 / 5);
  casi(igual.ancho, 1);
  casi(igual.alto, 1);
});

test("ratio válido y nombre legible", () => {
  assert.equal(ratioValido(0.8), true);
  assert.equal(ratioValido(0), false);
  assert.equal(ratioValido(NaN), false);
  assert.equal(ratioValido(99), false);
  assert.equal(ratioValido("0.8"), false);
  assert.equal(nombreDeRatio(0.8), "4:5");
  assert.equal(nombreDeRatio(2 / 3), "2:3");
  assert.equal(nombreDeRatio(1), "1:1");
  assert.equal(nombreDeRatio(0.123 + 0.6), "0,72");
});
