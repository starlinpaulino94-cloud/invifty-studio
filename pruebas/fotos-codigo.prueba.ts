import test from "node:test";
import assert from "node:assert/strict";

import { conFotoCambiada, conMusicaCambiada, fotosDelCodigo, musicaDelCodigo } from "@/lib/fotos-codigo";

const HTML = `<!doctype html><html><body>
<img data-img="3" alt="Camila de pie con su vestido rosa" data-ia="alt:alt_hero">
<figure><img data-img="2" loading="lazy" alt="Camila sentada con el cartel" data-ia="alt:alt_times"></figure>
<figure><img data-img="4" alt="" ></figure>
<img data-img="3" alt="repetida">
<script>
  window.__xvFotos = function (IMG) { img.src = IMG[img.dataset.img]; };
  window.__xvFotosOk = function () {};
</script>
<script>__xvFotos({
    2: "{{MEDIO_6CFC0277E0FECE26}}",
    3: "{{MEDIO_39627CD5F5265C25}}",
    4: "data:image/jpeg;base64,/9j/4AAQ",
    "5": "https://ejemplo.com/foto.jpg"
  });</script>
</body></html>`;

test("fotos: lista cada foto del bloque con su tipo y su alt", () => {
  const f = fotosDelCodigo(HTML);
  assert.deepEqual(f.map((x) => x.clave), ["2", "3", "4", "5"]);
  assert.equal(f[0].tipo, "medio");
  assert.equal(f[0].medioId, "6CFC0277E0FECE26");
  assert.equal(f[0].alt, "Camila sentada con el cartel");
  assert.equal(f[1].alt, "Camila de pie con su vestido rosa"); // la primera etiqueta manda
  assert.equal(f[2].tipo, "datos");
  assert.equal(f[2].alt, "");
  assert.equal(f[3].tipo, "direccion");
  assert.equal(f[3].alt, "");
});

test("fotos: sin bloque __xvFotos no hay fotos (y no se rompe)", () => {
  assert.deepEqual(fotosDelCodigo(""), []);
  assert.deepEqual(fotosDelCodigo("<img src='a.jpg'>"), []);
  assert.deepEqual(fotosDelCodigo("window.__xvFotos = function (IMG) {};"), []);
});

test("cambiar foto: reemplaza solo el valor de esa clave", () => {
  const nuevo = "{{MEDIO_AAAAAAAAAAAAAAAA}}";
  const r = conFotoCambiada(HTML, "3", nuevo);
  assert.ok(r);
  const f = fotosDelCodigo(r);
  assert.equal(f.find((x) => x.clave === "3")?.medioId, "AAAAAAAAAAAAAAAA");
  // Las demás quedan igual.
  assert.equal(f.find((x) => x.clave === "2")?.medioId, "6CFC0277E0FECE26");
  assert.equal(f.find((x) => x.clave === "4")?.valor, "data:image/jpeg;base64,/9j/4AAQ");
  assert.equal(f.find((x) => x.clave === "5")?.valor, "https://ejemplo.com/foto.jpg");
  // Y el resto del código no se toca.
  assert.equal(r.replace(nuevo, "{{MEDIO_39627CD5F5265C25}}"), HTML);
});

test("cambiar foto: sirve con la última entrada (sin coma) y con una clave entre comillas", () => {
  const r = conFotoCambiada(HTML, "5", "data:image/png;base64,AAAA");
  assert.ok(r);
  assert.equal(fotosDelCodigo(r).find((x) => x.clave === "5")?.valor, "data:image/png;base64,AAAA");
  assert.ok(r.includes("});</script>"));
});

test("cambiar foto: una data URI enorme se escribe entera y se lee de vuelta", () => {
  const grande = "data:image/jpeg;base64," + "A".repeat(300_000);
  const r = conFotoCambiada(HTML, "2", grande);
  assert.ok(r);
  const foto = fotosDelCodigo(r).find((x) => x.clave === "2");
  assert.equal(foto?.valor.length, grande.length);
  assert.equal(foto?.tipo, "datos");
  // La siguiente foto sigue encontrándose.
  assert.equal(fotosDelCodigo(r).find((x) => x.clave === "3")?.medioId, "39627CD5F5265C25");
});

test("cambiar foto: rechaza claves que no existen y valores que romperían el código", () => {
  assert.equal(conFotoCambiada(HTML, "99", "{{MEDIO_AAAAAAAAAAAAAAAA}}"), null);
  assert.equal(conFotoCambiada(HTML, "2", 'a"b'), null);
  assert.equal(conFotoCambiada(HTML, "2", "a\\b"), null);
  assert.equal(conFotoCambiada(HTML, "2", "a\nb"), null);
  assert.equal(conFotoCambiada(HTML, "2", ""), null);
  assert.equal(conFotoCambiada("<p>sin bloque</p>", "2", "x"), null);
});

/* ---- Música ---- */
const CON_MUSICA = `<script>
  window.__xvMusica = function (src) { audio.src = src; };
</script>
<script>__xvMusica("{{MEDIO_CA5E089E6318F452}}");</script></body>`;

test("música: lee la canción del bloque y no confunde la definición de la función", () => {
  const m = musicaDelCodigo(CON_MUSICA);
  assert.equal(m?.tipo, "medio");
  assert.equal(m?.medioId, "CA5E089E6318F452");
  assert.equal(musicaDelCodigo("window.__xvMusica = function (src) {};"), null);
  assert.equal(musicaDelCodigo(""), null);
  assert.equal(musicaDelCodigo("<p>sin música</p>"), null);
});

test("música: cambia solo la canción y deja el resto del código igual", () => {
  const r = conMusicaCambiada(CON_MUSICA, "{{MEDIO_AAAAAAAAAAAAAAAA}}");
  assert.ok(r);
  assert.equal(musicaDelCodigo(r)?.medioId, "AAAAAAAAAAAAAAAA");
  assert.equal(r.replace("AAAAAAAAAAAAAAAA", "CA5E089E6318F452"), CON_MUSICA);
});

test("música: una data URI enorme se escribe entera; valores inseguros se rechazan", () => {
  const grande = "data:audio/mpeg;base64," + "A".repeat(400_000);
  const r = conMusicaCambiada(CON_MUSICA, grande);
  assert.ok(r);
  assert.equal(musicaDelCodigo(r)?.valor.length, grande.length);
  assert.equal(musicaDelCodigo(r)?.tipo, "datos");
  assert.equal(conMusicaCambiada(CON_MUSICA, 'a"b'), null);
  assert.equal(conMusicaCambiada(CON_MUSICA, ""), null);
  assert.equal(conMusicaCambiada("<p>nada</p>", "x"), null);
});

test("música: una canción subida pasa por la extracción y queda como marcador", async () => {
  const { extraerMediosEmbebidos } = await import("@/lib/codigo-medios");
  const bytes = Buffer.alloc(9000, 7).toString("base64"); // > 8000 caracteres: se aloja aparte
  const r = conMusicaCambiada(CON_MUSICA, `data:audio/mpeg;base64,${bytes}`);
  assert.ok(r);
  const salida = await extraerMediosEmbebidos(r);
  assert.equal(salida.medios.length, 1);
  assert.equal(salida.medios[0].mime, "audio/mpeg");
  assert.deepEqual(salida.omitidos, []);
  const m = musicaDelCodigo(salida.html);
  assert.equal(m?.tipo, "medio");
  assert.equal(m?.medioId, salida.medios[0].id);
});
