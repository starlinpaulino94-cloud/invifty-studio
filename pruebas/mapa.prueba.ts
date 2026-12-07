import test from "node:test";
import assert from "node:assert/strict";

import { enlaceDeGoogleMaps, coordenadasDeEnlace, mapaDeLugar, estadoDelEnlaceDeMapa } from "@/lib/mapa";

test("acepta los enlaces de Google Maps que se copian en el teléfono y en la computadora", () => {
  for (const url of [
    "https://maps.app.goo.gl/abc123XYZ",
    "https://goo.gl/maps/abc123",
    "https://www.google.com/maps/place/Iglesia+San+Estanislao/@18.4301,-68.9712,17z/data=!3m1",
    "https://www.google.com/maps?q=18.43,-68.97",
    "https://google.com/maps/search/?api=1&query=Hotel+Embajador",
    "https://www.google.com.do/maps/place/Casa+de+Campo",
    "https://maps.google.com/?q=18.43,-68.97",
  ]) assert.ok(enlaceDeGoogleMaps(url), url);
});

test("saca el enlace de un texto pegado y le pone https", () => {
  assert.equal(enlaceDeGoogleMaps("Mira este lugar: https://maps.app.goo.gl/abc123, ¡te espero!"), "https://maps.app.goo.gl/abc123");
  assert.equal(enlaceDeGoogleMaps("  maps.app.goo.gl/abc123  "), "https://maps.app.goo.gl/abc123");
  assert.equal(enlaceDeGoogleMaps("http://maps.app.goo.gl/abc123"), "https://maps.app.goo.gl/abc123", "http se sube a https");
});

test("rechaza lo que NO es de Google Maps, o no es seguro (nada de javascript:, otros sitios ni dominios parecidos)", () => {
  for (const malo of [
    "", "   ", null, undefined, 42, "Salón Los Almendros, Casa de Campo",
    "javascript:alert(1)", "data:text/html,<script>1</script>", "ftp://maps.app.goo.gl/x",
    "https://evil.com/maps/place/x", "https://google.com.evil.com/maps/x", "https://evilgoogle.com/maps/x",
    "https://maps.app.goo.gl.evil.com/x", "https://www.google.com/search?q=maps", "https://www.google.com/",
    "https://goo.gl/otra-cosa", "https://usuario:clave@maps.app.goo.gl/x", "https://facebook.com/maps",
    "https://www.google.com/maps/" + "a".repeat(2100),
  ]) assert.equal(enlaceDeGoogleMaps(malo as never), null, String(malo).slice(0, 50));
});

test("coordenadas: de enlaces largos sí; de cortos no", () => {
  assert.deepEqual(coordenadasDeEnlace("https://www.google.com/maps/place/X/@18.4301,-68.9712,17z"), { lat: 18.4301, lng: -68.9712 });
  assert.deepEqual(coordenadasDeEnlace("https://www.google.com/maps/place/X/data=!3d18.5!4d-69.9"), { lat: 18.5, lng: -69.9 });
  assert.deepEqual(coordenadasDeEnlace("https://maps.google.com/?q=18.43,-68.97"), { lat: 18.43, lng: -68.97 });
  assert.equal(coordenadasDeEnlace("https://maps.app.goo.gl/abc123"), null);
  assert.equal(coordenadasDeEnlace("https://www.google.com/maps/@99.5,-200.1,17z"), null, "fuera de rango");
});

test("SIN enlace no hay mapa: solo la dirección escrita (regla del dueño)", () => {
  assert.equal(mapaDeLugar({ detalle: "Salón Los Almendros, Casa de Campo" }), null);
  assert.equal(mapaDeLugar({ detalle: "Salón Los Almendros", mapaUrl: "" }), null);
  assert.equal(mapaDeLugar({ detalle: "Salón Los Almendros", mapaUrl: "no es un enlace" }), null);
  assert.equal(mapaDeLugar({ detalle: "Salón", mapaUrl: "https://evil.com/maps/x" }), null);
});

test("CON enlace: el mapa incrustado es una URL de Google armada por nosotros, nunca el enlace pegado", () => {
  const corto = mapaDeLugar({ detalle: "Salón Los Almendros\nCasa de Campo, La Romana", mapaUrl: "https://maps.app.goo.gl/abc123" })!;
  assert.equal(corto.enlace, "https://maps.app.goo.gl/abc123");
  assert.equal(corto.incrustado, "https://www.google.com/maps?q=Sal%C3%B3n%20Los%20Almendros%2C%20Casa%20de%20Campo%2C%20La%20Romana&output=embed", "sin coordenadas: usa la dirección escrita");
  assert.match(corto.waze, /^https:\/\/waze\.com\/ul\?q=/);

  const largo = mapaDeLugar({ detalle: "Iglesia", mapaUrl: "https://www.google.com/maps/place/Iglesia/@18.4301,-68.9712,17z" })!;
  assert.equal(largo.incrustado, "https://www.google.com/maps?q=18.4301,-68.9712&output=embed", "con coordenadas: el punto exacto");
  assert.equal(largo.waze, "https://waze.com/ul?ll=18.4301,-68.9712&navigate=yes");
  for (const m of [corto, largo]) assert.ok(m.incrustado.startsWith("https://www.google.com/maps?q="));
});

test("el estado que ve el cliente mientras pega el enlace", () => {
  assert.equal(estadoDelEnlaceDeMapa(""), "vacio");
  assert.equal(estadoDelEnlaceDeMapa("   "), "vacio");
  assert.equal(estadoDelEnlaceDeMapa("https://maps.app.goo.gl/abc"), "valido");
  assert.equal(estadoDelEnlaceDeMapa("Los Almendros"), "invalido");
  assert.equal(estadoDelEnlaceDeMapa("https://instagram.com/x"), "invalido");
});

/* ---------------- El formulario, la invitación y el editor ---------------- */

import { readFileSync } from "node:fs";
import path from "node:path";
import { preguntasDelFormulario } from "@/config/formularios";
import { derivarDatosInvitacion } from "@/lib/invitacion";
import { ORDEN_TIPOS_EVENTO } from "@/lib/planes";

const fuente = (ruta: string) => readFileSync(path.join(path.resolve(import.meta.dirname, ".."), ruta), "utf8");

test("TODO evento pregunta el nombre y la dirección, y justo después el enlace de Google Maps con sus instrucciones", () => {
  let lugares = 0;
  for (const tipo of ORDEN_TIPOS_EVENTO) {
    const preguntas = preguntasDelFormulario(tipo, "luxury").map((x) => x.pregunta);
    preguntas.forEach((p, i) => {
      if (!p.id.startsWith("lugar_")) return;
      lugares++;
      const mapa = preguntas[i + 1];
      assert.equal(mapa?.id, `mapa_${p.id.slice(6)}`, `${tipo}: después de ${p.id} va su enlace`);
      assert.equal(mapa.formato, "enlace_mapa");
      assert.ok(!mapa.requerida, "el enlace es opcional");
      assert.match(p.subtitulo ?? "", /NOMBRE del lugar[\s\S]*DIRECCIÓN/, `${tipo}/${p.id}: pide nombre y dirección`);
      assert.match(mapa.subtitulo ?? "", /Compartir[\s\S]*Copiar enlace/);
      assert.match(mapa.subtitulo ?? "", /solo la dirección[\s\S]*sin mapa/, "avisa qué pasa si no lo pega");
    });
    const ids = preguntas.map((p) => p.id);
    assert.equal(new Set(ids).size, ids.length, `${tipo}: ids únicos`);
  }
  assert.ok(lugares >= 10, "se revisaron todos los lugares de todos los eventos");
});

test("la invitación solo lleva mapa si el cliente pegó un enlace válido (sin él, solo la dirección)", () => {
  const base = { fecha_boda: "2027-03-20", hora_ceremonia: "16:30", lugar_ceremonia: "Iglesia San Estanislao\nAltos de Chavón, La Romana", lugar_recepcion: "Salón Los Almendros\nCasa de Campo" };
  const hacer = (extra: Record<string, unknown>) => derivarDatosInvitacion("boda", { ...base, ...extra }, "18095550000", null).datos.lugares;

  const sin = hacer({});
  assert.equal(sin.length, 2);
  for (const l of sin) assert.equal("mapaUrl" in l, false, "sin enlace no existe mapaUrl");
  assert.equal(mapaDeLugar(sin[0]), null);

  const uno = hacer({ mapa_ceremonia: "Mira: https://maps.app.goo.gl/abc123" });
  assert.equal(uno[0].mapaUrl, "https://maps.app.goo.gl/abc123");
  assert.equal("mapaUrl" in uno[1], false, "la recepción no pegó enlace: sin mapa");
  assert.ok(mapaDeLugar(uno[0]));
  assert.equal(mapaDeLugar(uno[1]), null);

  const malo = hacer({ mapa_ceremonia: "https://evil.com/maps/x", mapa_recepcion: "javascript:alert(1)" });
  for (const l of malo) assert.equal("mapaUrl" in l, false, "un enlace que no es de Google Maps se descarta");

  // Cada tipo de evento conecta su pregunta con su lugar.
  const fiesta = derivarDatosInvitacion("cumpleanos", { nombre_festejado: "Ana", lugar_fiesta: "Terraza\nNaco", mapa_fiesta: "https://maps.app.goo.gl/zzz" }, "1809", null).datos.lugares;
  assert.equal(fiesta[0].mapaUrl, "https://maps.app.goo.gl/zzz");
  const comunion = derivarDatosInvitacion("comunion", { nombre_comulgante: "Sol", lugar_ceremonia: "Parroquia", mapa_ceremonia: "https://maps.app.goo.gl/m1", lugar_celebracion: "Salón", mapa_celebracion: "https://maps.app.goo.gl/m2" }, "1809", null).datos.lugares;
  assert.deepEqual(comunion.map((l) => l.mapaUrl), ["https://maps.app.goo.gl/m1", "https://maps.app.goo.gl/m2"]);
});

test("la invitación pública dibuja el mapa y los botones SOLO con mapaDeLugar, y el editor tiene dónde pegar el enlace", () => {
  const s = fuente("src/components/invitacion/base/Secciones.tsx");
  assert.match(s, /const mapa = mapaDeLugar\(lugar\);\s*if \(!mapa\) return null;/);
  assert.doesNotMatch(s, /<MapaIncrustado direccion=|<BotonesMapa direccion=/, "ya no hay mapa por dirección suelta");
  const p = fuente("src/components/invitacion/base/Piezas.tsx");
  assert.doesNotMatch(p, /maps\.google\.com\/\?q=|google\.com\/maps\?q=\$\{q\}/, "nada arma un mapa con la dirección sin enlace");
  assert.match(p, /src=\{mapa\.incrustado\}/);
  assert.match(fuente("src/components/panel/EditorInvitacion.tsx"), /id: "mapaUrl"/);
});
