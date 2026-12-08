import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import sharp from "sharp";

import { idDeImagenCompartir, urlImagenDeVista } from "@/lib/vista-previa";
import { imagenPrincipalDeVista, type InvitacionParaVista } from "@/lib/vista-previa-servidor";

/**
 * LA IMAGEN QUE SALE AL COMPARTIR EL ENLACE
 * WhatsApp guarda la vista previa por la dirección del enlace y de la imagen. Dos cosas la mantienen al
 * día: la imagen elegida a propósito va primero, y la dirección de la imagen lleva la versión del guardado.
 */

test("urlImagenDeVista: la versión cambia con cada guardado", () => {
  const a = urlImagenDeVista("https://x.com", "boda-ana", "2026-12-08T14:01:55.212817+00:00");
  const b = urlImagenDeVista("https://x.com", "boda-ana", "2026-12-08T14:05:00.000000+00:00");
  assert.match(a, /^https:\/\/x\.com\/i\/boda-ana\/opengraph-image\?v=\d+$/);
  assert.notEqual(a, b);
  // Sin fecha, la dirección de siempre.
  assert.equal(urlImagenDeVista("https://x.com", "s", null), "https://x.com/i/s/opengraph-image");
  assert.equal(urlImagenDeVista("https://x.com", "s", undefined), "https://x.com/i/s/opengraph-image");
});

test("idDeImagenCompartir: solo un marcador de archivo alojado", () => {
  assert.equal(idDeImagenCompartir("{{MEDIO_0123456789ABCDEF}}"), "0123456789ABCDEF");
  assert.equal(idDeImagenCompartir("  {{ MEDIO_0123456789ABCDEF }} "), "0123456789ABCDEF");
  for (const no of ["", undefined, null, 5, "https://x.com/a.jpg", "{{PORTADA}}", "{{MEDIO_abc}}", "../../secreto"]) {
    assert.equal(idDeImagenCompartir(no), null, String(no));
  }
});

/** Una base de mentira: anota qué rutas se piden y solo «tiene» las de `conImagen`. */
async function baseFalsa(conImagen: string[]) {
  const jpeg = await sharp({ create: { width: 800, height: 420, channels: 3, background: "#336699" } }).jpeg().toBuffer();
  const pedidas: string[] = [];
  const admin = {
    storage: {
      from: () => ({
        // Lo alojado aparte se lista con su tipo y peso (así se sabe que es una imagen sin bajarla).
        list: async (carpeta: string) => ({
          data: String(carpeta).endsWith("/codigo") ? [{ name: "FEDCBA9876543210", metadata: { mimetype: "image/jpeg", size: 1000 } }] : [],
          error: null,
        }),
        download: async (ruta: string) => {
          pedidas.push(ruta);
          return conImagen.includes(ruta)
            ? { data: new Blob([new Uint8Array(jpeg)]), error: null }
            : { data: null, error: { message: "no existe" } };
        },
      }),
    },
  } as unknown as Parameters<typeof imagenPrincipalDeVista>[0];
  return { admin, pedidas };
}

const inv = (extra: Partial<InvitacionParaVista["datos"]> = {}, html = '<img src="{{PORTADA}}">'): InvitacionParaVista => ({
  estado: "publicada",
  plantilla: "codigo",
  codigo_html: html,
  pedido_id: "pedido-1",
  datos: { ...extra } as InvitacionParaVista["datos"],
});

test("la imagen elegida para compartir se prueba PRIMERO y es la que sale", async () => {
  const elegida = "pedido-1/codigo/0123456789ABCDEF";
  const { admin, pedidas } = await baseFalsa([elegida]);
  const buf = await imagenPrincipalDeVista(admin, inv({ imagenCompartir: "{{MEDIO_0123456789ABCDEF}}" }));
  assert.ok(buf && buf.length > 0);
  assert.equal(pedidas[0], elegida);
  assert.equal(pedidas.length, 1, "al encontrarla no busca más");
});

test("si la elegida ya no existe, se sigue con las de siempre en vez de quedarse sin imagen", async () => {
  const { admin, pedidas } = await baseFalsa([]);
  const buf = await imagenPrincipalDeVista(admin, inv({ imagenCompartir: "{{MEDIO_0123456789ABCDEF}}" }, '<img src="{{MEDIO_FEDCBA9876543210}}">'));
  assert.equal(buf, null);
  assert.deepEqual(pedidas, ["pedido-1/codigo/0123456789ABCDEF", "pedido-1/codigo/FEDCBA9876543210"]);
});

test("sin elegir ninguna, nada cambia: va la primera del diseño", async () => {
  const { admin, pedidas } = await baseFalsa(["pedido-1/codigo/FEDCBA9876543210"]);
  const buf = await imagenPrincipalDeVista(admin, inv({}, '<img src="{{MEDIO_FEDCBA9876543210}}">'));
  assert.ok(buf);
  assert.deepEqual(pedidas, ["pedido-1/codigo/FEDCBA9876543210"]);
});

test("un borrador nunca enseña su imagen", async () => {
  const { admin, pedidas } = await baseFalsa(["pedido-1/codigo/0123456789ABCDEF"]);
  assert.equal(await imagenPrincipalDeVista(admin, { ...inv({ imagenCompartir: "{{MEDIO_0123456789ABCDEF}}" }), estado: "borrador" }), null);
  assert.equal(pedidas.length, 0);
});

const leer = (ruta: string) => readFileSync(new URL(`../src/${ruta}`, import.meta.url), "utf8");

test("conexión: las páginas declaran la imagen con versión, el editor la sube y se sanea al guardar", () => {
  assert.match(leer("app/i/[slug]/page.tsx"), /urlImagenDeVista\(urlBase\(\), slug, invitacion\.actualizado_en\)/);
  assert.match(leer("app/d/[host]/page.tsx"), /urlImagenDeVista\(/);
  const editor = leer("components/panel/EditorInvitacion.tsx");
  assert.match(editor, /<ImagenParaCompartir/);
  assert.match(editor, /Copiar enlace para compartir/);
  assert.match(leer("lib/acciones-invitacion.ts"), /idDeImagenCompartir\(datos\.imagenCompartir\)/);
  assert.match(leer("app/panel/invitaciones/[id]/page.tsx"), /esMarcadorDeMedio\(invitacion\.datos\?\.imagenCompartir\)/);
});
