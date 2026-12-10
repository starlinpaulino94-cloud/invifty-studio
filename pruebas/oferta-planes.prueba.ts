import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  CATALOGO, PLANES, formatoUSD, ofertaVigente, precioVigenteDOP, precioVigenteUSD, type FichaPlan,
} from "@/lib/planes";
import { catalogoPublico } from "@/lib/catalogo-publico";
import { snapshotDeContrato } from "@/lib/capacidades";

/**
 * LA OFERTA POR TIEMPO INDEFINIDO (desde 2026-12-09)
 * Esencial 690, Popular 1,190, Premium 1,690. El precio de lista no se borra: queda para enseñarlo tachado y
 * para volver a él cuando la oferta se quite. Luxury se cotiza y no entra.
 */

test("los precios de la oferta: 690 / 1,190 / 1,690, y Luxury sin oferta", () => {
  assert.deepEqual(
    [PLANES.esencial.precioDOP, PLANES.popular.precioDOP, PLANES.premium.precioDOP, PLANES.luxury.precioDOP],
    [690, 1190, 1690, 6500]
  );
  assert.equal(CATALOGO.luxury.oferta, undefined);
  // Los precios de lista siguen ahí.
  assert.deepEqual([CATALOGO.esencial.precioDOP, CATALOGO.popular.precioDOP, CATALOGO.premium.precioDOP], [1200, 2500, 4000]);
});

test("la oferta es indefinida: vale hoy y dentro de diez años", () => {
  for (const plan of ["esencial", "popular", "premium"] as const) {
    const o = CATALOGO[plan].oferta!;
    assert.equal(o.hasta, null, `${plan} no debe tener fecha de fin`);
    assert.ok(o.precioDOP < CATALOGO[plan].precioDOP, `${plan}: la oferta tiene que ser más barata que la lista`);
    assert.equal(ofertaVigente(CATALOGO[plan], new Date("2036-01-01T00:00:00Z"))?.precioDOP, o.precioDOP);
  }
});

test("una oferta con fecha vale hasta el final de ese día en Santo Domingo y después vuelve el precio de lista", () => {
  const ficha: FichaPlan = { ...CATALOGO.popular, oferta: { precioDOP: 1000, hasta: "2027-01-31", etiqueta: "Oferta" } };
  // 31 de enero, 11:59 pm en Santo Domingo (UTC-4) = 1 de febrero 03:59 UTC: todavía vale.
  assert.equal(precioVigenteDOP(ficha, new Date("2027-02-01T03:59:00Z")), 1000);
  // Un minuto después ya no.
  assert.equal(precioVigenteDOP(ficha, new Date("2027-02-01T04:00:01Z")), ficha.precioDOP);
  // Una fecha mal escrita no regala el precio para siempre.
  const mala: FichaPlan = { ...ficha, oferta: { precioDOP: 1000, hasta: "mañana", etiqueta: "Oferta" } };
  assert.equal(precioVigenteDOP(mala), mala.precioDOP);
  // Sin oferta, el de lista.
  assert.equal(precioVigenteDOP({ ...ficha, oferta: undefined }), ficha.precioDOP);
});

test("el catálogo público manda el precio vigente y, con oferta, el de lista y la etiqueta", () => {
  const planes = Object.fromEntries(catalogoPublico().planes.map((p) => [p.id, p]));
  assert.deepEqual(
    [planes.esencial.precioDOP, planes.popular.precioDOP, planes.premium.precioDOP],
    [690, 1190, 1690]
  );
  assert.deepEqual(
    [planes.esencial.precioListaDOP, planes.popular.precioListaDOP, planes.premium.precioListaDOP],
    [1200, 2500, 4000]
  );
  assert.deepEqual(planes.popular.oferta, { etiqueta: "Oferta", hasta: null });
  assert.equal(planes.luxury.precioDOP, 6500);
  assert.ok(!("oferta" in planes.luxury) && !("precioListaDOP" in planes.luxury), "Luxury no anuncia oferta");
});

test("un pedido nuevo congela el precio de la oferta en su contrato", () => {
  const f = snapshotDeContrato("popular", new Date("2026-12-10T12:00:00Z"));
  assert.equal(f.precioDOP, 1190);
});

test("CATALOGO_ACTUALIZADO se movió: la web recibe los precios nuevos en su próxima lectura", () => {
  const planes = readFileSync(new URL("../src/lib/planes.ts", import.meta.url), "utf8");
  assert.match(planes, /CATALOGO_ACTUALIZADO = "2026-12-09"/);
});


/* ---------- Pesos y dólares ---------- */

test("los precios también en dólares: oferta 14 / 24 / 34 y lista 25 / 49 / 79; Luxury sin dólares", () => {
  assert.deepEqual(
    [CATALOGO.esencial, CATALOGO.popular, CATALOGO.premium].map((f) => precioVigenteUSD(f)),
    [14, 24, 34]
  );
  assert.deepEqual([CATALOGO.esencial.precioUSD, CATALOGO.popular.precioUSD, CATALOGO.premium.precioUSD], [25, 49, 79]);
  assert.equal(precioVigenteUSD(CATALOGO.luxury), null, "Luxury se cotiza: sin precio en dólares");
});

test("la oferta en dólares sigue a la oferta en pesos: al vencer vuelven los dos precios de lista", () => {
  const ficha: FichaPlan = { ...CATALOGO.popular, oferta: { precioDOP: 1190, precioUSD: 24, hasta: "2027-01-31", etiqueta: "Oferta" } };
  const antes = new Date("2027-01-31T12:00:00Z");
  const despues = new Date("2027-02-02T12:00:00Z");
  assert.deepEqual([precioVigenteDOP(ficha, antes), precioVigenteUSD(ficha, antes)], [1190, 24]);
  assert.deepEqual([precioVigenteDOP(ficha, despues), precioVigenteUSD(ficha, despues)], [2500, 49]);
  // Una oferta sin dólares no hereda el precio de lista en dólares (sería enseñar 49 al lado de 1,190 pesos).
  const sinUsd: FichaPlan = { ...ficha, oferta: { precioDOP: 1190, hasta: null, etiqueta: "Oferta" } };
  assert.equal(precioVigenteUSD(sinUsd), null);
});

test("el catálogo público trae pesos y dólares, vigente y de lista", () => {
  const p = Object.fromEntries(catalogoPublico().planes.map((x) => [x.id, x]));
  assert.deepEqual([p.esencial.precioUSD, p.popular.precioUSD, p.premium.precioUSD], [14, 24, 34]);
  assert.deepEqual([p.esencial.precioListaUSD, p.popular.precioListaUSD, p.premium.precioListaUSD], [25, 49, 79]);
  assert.ok(!("precioUSD" in p.luxury) && !("precioListaUSD" in p.luxury), "Luxury no anuncia dólares");
  assert.equal(p.luxury.precioDOP, 6500);
});

test("formatoUSD: «US$ 24»", () => {
  assert.equal(formatoUSD(24), "US$ 24");
  assert.equal(formatoUSD(1234), "US$ 1,234");
});
