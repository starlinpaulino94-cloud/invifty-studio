import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";

import { DEMOS_AGENCIAS, demoDeAgencia } from "@/config/demos-agencias";
import { PLANTILLAS } from "@/config/plantillas";
import { enlaceWhatsApp, instagramDe } from "@/lib/creditos-agencia";

/**
 * LAS DEMOS DE AGENCIAS
 * ======================
 * Cada demo es un regalo con el contacto de la agencia: un número mal
 * escrito o un logo que no existe se descubre cuando la agencia ya lo abrió.
 */

test("cada demo apunta a una plantilla, un logo y un WhatsApp que existen", () => {
  assert.ok(DEMOS_AGENCIAS.length > 0);
  for (const d of DEMOS_AGENCIAS) {
    assert.match(d.slug, /^[a-z0-9-]+$/, `slug raro: ${d.slug}`);
    assert.ok(PLANTILLAS.some((p) => p.id === d.plantilla), `${d.slug}: plantilla inexistente`);
    // Una demo sin datos de contacto (agencia que aún no los entregó) no lleva créditos.
    if (!d.creditos) continue;
    assert.ok(existsSync(`public${d.creditos.logo}`), `${d.slug}: falta el logo ${d.creditos.logo}`);
    assert.ok(enlaceWhatsApp(d.creditos.whatsapp), `${d.slug}: WhatsApp inválido`);
  }
});

test("ningún texto de una demo nombra a Invifty", () => {
  for (const d of DEMOS_AGENCIAS) {
    assert.doesNotMatch(JSON.stringify(d), /invifty/i, d.slug);
  }
});

test("Studio Party by YIM: los datos son los que mandó la agencia", () => {
  const d = demoDeAgencia("studio-party-by-yim");
  assert.ok(d?.creditos);
  assert.equal(d.creditos.nombre, "Studio Party by YIM · Bodas & Eventos");
  assert.equal(enlaceWhatsApp(d.creditos.whatsapp), "https://wa.me/18299104199");
  assert.equal(d.creditos.telefono, "829-910-4199");
  // Sin Instagram ni zona: no se inventan.
  assert.equal(d.creditos.instagram, undefined);
  assert.equal(d.creditos.zona, undefined);
});

test("demoDeAgencia no distingue mayúsculas y devuelve null si no existe", () => {
  assert.ok(demoDeAgencia("STUDIO-PARTY-BY-YIM"));
  assert.equal(demoDeAgencia("otra"), null);
});

test("enlaceWhatsApp e instagramDe limpian y rechazan lo que no sirve", () => {
  assert.equal(enlaceWhatsApp("+1 (829) 910-4199"), "https://wa.me/18299104199");
  assert.equal(enlaceWhatsApp("123"), null);
  assert.deepEqual(instagramDe(" @studio.party "), { texto: "@studio.party", url: "https://instagram.com/studio.party" });
  assert.equal(instagramDe(undefined), null);
  assert.equal(instagramDe("@"), null);
  assert.equal(instagramDe("no es usuario!"), null);
});
