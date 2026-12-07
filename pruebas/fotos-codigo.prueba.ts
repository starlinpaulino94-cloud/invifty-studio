import test from "node:test";
import assert from "node:assert/strict";

import { conFotoCambiada, fotosDelCodigo } from "@/lib/fotos-codigo";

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
