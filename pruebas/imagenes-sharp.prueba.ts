import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";

import { generarDerivados } from "@/lib/imagenes";
import { jpegDeVistaPrevia } from "@/lib/vista-previa-servidor";

/**
 * LO QUE EL SISTEMA LE PIDE A SHARP
 * ==================================
 * Las fotos del cliente (WebP web y miniatura) y la imagen que se ve al
 * compartir (JPEG de 1200 × 630) dependen de sharp. Esta prueba existe para
 * que subir de versión no rompa las imágenes sin que nadie se entere.
 */

const foto = () =>
  sharp({ create: { width: 3000, height: 2000, channels: 3, background: "#c9a24a" } }).jpeg().toBuffer();

test("una foto grande se convierte en WebP web y miniatura", async () => {
  const d = await generarDerivados(await foto());
  assert.ok(d);
  const web = await sharp(d.web).metadata();
  assert.equal(web.format, "webp");
  assert.equal(web.width, 1600);
  const mini = await sharp(d.miniatura).metadata();
  assert.equal(mini.format, "webp");
  assert.equal(mini.width, 600);
});

test("lo que no es una imagen no revienta: no genera derivados", async () => {
  assert.equal(await generarDerivados(Buffer.from("no es una imagen")), null);
});

test("la imagen al compartir sale JPEG de 1200 × 630", async () => {
  const vista = await sharp(await jpegDeVistaPrevia(await foto())).metadata();
  assert.equal(vista.format, "jpeg");
  assert.equal(vista.width, 1200);
  assert.equal(vista.height, 630);
});
