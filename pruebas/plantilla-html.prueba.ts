import test from "node:test";
import assert from "node:assert/strict";

import { tokenizar, decodificarEntidades } from "@/lib/html-tokens";
import {
  analizar, aplicarCampos, leerColor, valorDeCampo, sanearPlantillaHtml, idsDeMediosDePlantilla, VINCULOS,
  sugerirSeccionDelPlan,
  type PlantillaHtml, type Campo,
} from "@/lib/plantilla-html";
import { aplicarMarcadores } from "@/lib/codigo";
import type { DatosInvitacion } from "@/lib/tipos";

/**
 * PLANTILLAS EDITABLES A PARTIR DE UN HTML
 * =========================================
 * Lo importante: que convertir NO rompa el diseño. El HTML tiene que salir
 * igual salvo los valores detectados, y lo que no sea un valor (selectores,
 * scripts, variables, entidades raras) no se debe tocar jamás.
 */

const MUESTRA = `<!doctype html>
<html lang="es"><head><meta charset="utf-8">
<meta name="theme-color" content="#0b0b0f">
<link href="https://fonts.googleapis.com/css2?family=Playfair+Display&display=swap" rel="stylesheet">
<title>Mis XV de Mia</title>
<style>
:root{--oro:#D4AF37;--fondo:rgb(11,11,15)}
body{background:var(--fondo);color:#f5f5f0;font-family:'Playfair Display',Georgia,serif}
.hero{background:linear-gradient(rgba(0,0,0,.5),rgba(0,0,0,.5)),url({{PORTADA}})}
.btn{background:var(--oro);border:1px solid #d4af37;color:#000}
a:hover{color:#fade}
#fade{color:red}
@media (min-width:600px){ .x{ color:#ABC } }
@font-face{font-family:X;src:url(https://fonts.gstatic.com/a.woff2)}
</style></head><body>
<!-- <h1>no soy contenido #ff0000</h1> -->
<section id="portada" class="hero">
  <h1>Mia &amp; Co</h1>
  <p>Mis XV años</p>
  <img src="https://cdn.ejemplo.com/foto.jpg" alt="Foto de Mia">
</section>
<section>
  <h2>Cuándo y dónde</h2>
  <p>domingo, 20 de diciembre de 2026</p>
  <a class="btn" href="https://maps.google.com/?q=club" style="color:#ff00aa">Cómo llegar</a>
</section>
<footer>Con cariño &hellip; <span>&nbsp;</span></footer>
<script>var a = "<b>no</b> #123456"; var t = '<h1>nope</h1>';</script>
</body></html>`;

const datos = {
  titulo: "Mia & Co",
  subtitulo: "Mis XV años",
  fechaEvento: "2026-12-20",
  horaEvento: "19:30",
  lugares: [{ nombre: "Club Naco", detalle: "Av. Tiradentes 1" }],
} as unknown as DatosInvitacion;

const sinEspacios = (s: string) => s.replace(/\s+/g, "");

/* ---------- Tokenizador ---------- */

test("el tokenizador respeta posiciones y se salta comentarios, scripts y estilos", () => {
  const tokens = tokenizar(MUESTRA);
  for (const t of tokens) {
    if (t.tipo === "texto" || t.tipo === "estilo") assert.equal(MUESTRA.slice(t.ini, t.fin), t.texto);
  }
  const textos = tokens.filter((t) => t.tipo === "texto").map((t) => (t.tipo === "texto" ? t.texto.trim() : ""));
  assert.ok(textos.includes("Mia &amp; Co"));
  assert.ok(!textos.some((t) => t.includes("no soy contenido")), "un comentario no es contenido");
  assert.ok(!textos.some((t) => t.includes("nope")), "un script no es contenido");
  assert.equal(tokens.filter((t) => t.tipo === "estilo").length, 1);
});

test("los atributos se leen con su posición, con y sin comillas", () => {
  const html = `<a href="https://x.com/a?b=1&c=2" class=boton data-x='y'>t</a>`;
  const abre = tokenizar(html).find((t) => t.tipo === "abre");
  assert.ok(abre && abre.tipo === "abre");
  const href = abre.atributos.find((a) => a.nombre === "href")!;
  assert.equal(html.slice(href.ini, href.fin), "https://x.com/a?b=1&c=2");
  assert.equal(abre.atributos.find((a) => a.nombre === "class")!.valor, "boton");
  assert.equal(abre.atributos.find((a) => a.nombre === "data-x")!.valor, "y");
});

test("un '>' dentro de un atributo con comillas no cierra la etiqueta", () => {
  const html = `<div title="a > b">Hola</div>`;
  const textos = tokenizar(html).filter((t) => t.tipo === "texto");
  assert.equal(textos.length, 1);
  assert.equal(textos[0].tipo === "texto" && textos[0].texto, "Hola");
});

test("entidades: se decodifican las conocidas y se rechaza la desconocida", () => {
  assert.equal(decodificarEntidades("Mia &amp; Co &hellip; &#233; &#x41;"), "Mia & Co … é A");
  assert.equal(decodificarEntidades("Tom & Jerry"), "Tom & Jerry");
  assert.equal(decodificarEntidades("&inventada;"), null);
});

/* ---------- Colores ---------- */

test("leerColor entiende hex, rgb y hsl, y rechaza lo que no es literal", () => {
  assert.deepEqual(leerColor("#D4AF37"), { hex: "#d4af37", alfa: 1 });
  assert.deepEqual(leerColor("#fa0"), { hex: "#ffaa00", alfa: 1 });
  assert.equal(leerColor("rgb(11, 11, 15)")?.hex, "#0b0b0f");
  assert.equal(leerColor("rgba(0,0,0,.5)")?.alfa, 0.5);
  assert.equal(leerColor("rgb(212 175 55 / 50%)")?.alfa, 0.5);
  assert.equal(leerColor("hsl(0, 100%, 50%)")?.hex, "#ff0000");
  assert.equal(leerColor("var(--x)"), null);
  assert.equal(leerColor("rgba(var(--c), .5)"), null);
  assert.equal(leerColor("red"), null);
});

test("los colores se agrupan por valor y se sustituyen en todas partes", () => {
  const { html, campos } = analizar(MUESTRA);
  const dorado = campos.find((c) => c.tipo === "color" && c.defecto === "#d4af37")!;
  assert.ok(dorado, "#D4AF37 y #d4af37 son el mismo color");
  assert.equal(dorado.usos, 2);
  assert.ok(!/#d4af37/i.test(html), "ya no queda el dorado escrito");
  // theme-color, rgb() de una variable, color inline y de @media
  for (const hex of ["#0b0b0f", "#f5f5f0", "#ff00aa", "#aabbcc"]) {
    assert.ok(campos.some((c) => c.defecto === hex), hex);
  }
});

test("el color con transparencia conserva su alfa al cambiarlo", () => {
  const { html, campos } = analizar(MUESTRA);
  const negro = campos.find((c) => c.defecto === "#000000")!;
  assert.match(html, new RegExp(`\\{\\{${negro.id}_A50\\}\\}`));
  const salida = aplicarCampos(html, { campos, valores: { [negro.id]: "#112233" } });
  assert.match(salida, /rgba\(17,34,51,0\.5\)/);
});

test("un selector que parece color, una url() y var() no se tocan", () => {
  const { html } = analizar(MUESTRA);
  // «#fade» como VALOR es un color (hex de 4 cifras) y se detecta…
  assert.match(html, /a:hover\{color:\{\{C_\d+_A\d+\}\}\}/);
  // …pero como SELECTOR (un id) no se toca jamás.
  assert.match(html, /#fade\{color:red\}/);
  assert.match(html, /background:var\(--fondo\)/);
  assert.match(html, /url\(https:\/\/fonts\.gstatic\.com\/a\.woff2\)/, "una tipografía no es imagen");
  assert.match(html, /#123456/, "lo que hay dentro de un script no se toca");
});

test("los marcadores de siempre dentro de CSS no rompen la detección", () => {
  const { html, campos } = analizar(MUESTRA);
  // el degradado está en la misma declaración que url({{PORTADA}})
  assert.ok(campos.some((c) => c.tipo === "color" && c.defecto === "#000000"));
  assert.match(html, /url\(\{\{I_\d+\}\}\)/, "{{PORTADA}} es una imagen cambiable");
  const imagen = campos.find((c) => c.tipo === "imagen" && c.defecto === "{{PORTADA}}");
  assert.ok(imagen);
});

/* ---------- Textos ---------- */

test("los textos del cuerpo son campos y lo demás no", () => {
  const { html, campos } = analizar(MUESTRA);
  const textos = campos.filter((c) => c.tipo === "texto").map((c) => c.defecto);
  assert.ok(textos.includes("Mia & Co"), "la entidad se decodifica en el valor por defecto");
  assert.ok(textos.includes("Cuándo y dónde"));
  assert.ok(textos.includes("Cómo llegar"));
  assert.ok(!textos.includes("Mis XV de Mia"), "el <title> no se ve en la invitación");
  assert.ok(!textos.some((t) => t.includes("nope")));
  assert.ok(html.includes("<span>&nbsp;</span>"), "un texto que solo es &nbsp; se queda");
});

test("un texto con una entidad desconocida se deja como está", () => {
  const { html, campos } = analizar(`<p>Hola &inventada; mundo</p><p>Adiós</p>`);
  assert.match(html, /<p>Hola &inventada; mundo<\/p>/);
  assert.deepEqual(campos.filter((c) => c.tipo === "texto").map((c) => c.defecto), ["Adiós"]);
});

test("el texto se atá a los datos del pedido cuando coincide exactamente", () => {
  const { campos } = analizar(MUESTRA, { datos });
  const nombres = campos.find((c) => c.defecto === "Mia & Co")!;
  assert.equal(nombres.vinculo, "titulo");
  assert.equal(campos.find((c) => c.defecto === "Mis XV años")!.vinculo, "subtitulo");
  assert.equal(campos.find((c) => c.defecto === "domingo, 20 de diciembre de 2026")!.vinculo, "fecha");
  assert.equal(campos.find((c) => c.defecto === "Cuándo y dónde")!.vinculo, undefined);
  assert.equal(campos.find((c) => c.defecto === "Cómo llegar")!.vinculo, undefined);
});

test("un texto atado sigue a los datos; uno suelto, a su valor", () => {
  const { html, campos } = analizar(MUESTRA, { datos });
  const plantilla: PlantillaHtml = { campos, valores: { [campos.find((c) => c.defecto === "Cuándo y dónde")!.id]: "Fecha y lugar" } };
  const otros = { ...datos, titulo: "Ana & Luis", fechaEvento: "2027-02-14" } as DatosInvitacion;
  const salida = aplicarCampos(html, plantilla, otros);
  assert.match(salida, /<h1>Ana &amp; Luis<\/h1>/);
  assert.match(salida, /domingo, 14 de febrero de 2027/);
  assert.match(salida, /<h2>Fecha y lugar<\/h2>/);
});

test("el valor de un texto se escapa: no se puede colar HTML", () => {
  const { html, campos } = analizar(`<h1>Hola</h1>`);
  const salida = aplicarCampos(html, { campos, valores: { T_1: `<img src=x onerror=alert(1)> & "ok"\nlínea` } });
  assert.equal(salida, `<h1>&lt;img src=x onerror=alert(1)&gt; &amp; "ok"<br>línea</h1>`);
});

test("los vínculos cubren los datos que se piden en una invitación", () => {
  const ids = VINCULOS.map((v) => v.id);
  for (const necesario of ["titulo", "fecha", "hora", "lugar1_nombre", "lugar1_detalle", "dresscode", "hashtag"]) {
    assert.ok(ids.includes(necesario), necesario);
  }
  const campo: Campo = { id: "T_1", tipo: "texto", etiqueta: "x", grupo: "x", defecto: "viejo", vinculo: "hora" };
  assert.equal(valorDeCampo(campo, {}, datos), "7:30 p. m.");
});

/* ---------- Imágenes, enlaces, tipografías, secciones ---------- */

test("las imágenes y los enlaces son campos; un valor peligroso vuelve al original", () => {
  const { html, campos } = analizar(MUESTRA);
  const imagen = campos.find((c) => c.tipo === "imagen" && c.defecto === "https://cdn.ejemplo.com/foto.jpg")!;
  assert.match(imagen.etiqueta, /Foto de Mia/);
  const enlace = campos.find((c) => c.tipo === "enlace")!;
  assert.match(enlace.etiqueta, /Cómo llegar/);

  const malo = aplicarCampos(html, {
    campos,
    valores: { [imagen.id]: "javascript:alert(1)", [enlace.id]: "javascript:alert(1)" },
  });
  assert.ok(!malo.includes("javascript:"));
  assert.ok(malo.includes("https://cdn.ejemplo.com/foto.jpg"));

  const bueno = aplicarCampos(html, {
    campos,
    valores: { [imagen.id]: "{{FOTO_2}}", [enlace.id]: "https://wa.me/18095551234?text=a&b=c" },
  });
  assert.ok(bueno.includes('src="{{FOTO_2}}"'), "un marcador de foto se deja para el siguiente paso");
  assert.ok(bueno.includes("https://wa.me/18095551234?text=a&amp;b=c"));
});

test("las tipografías: se detectan, se cambian y se carga la nueva", () => {
  const { html, campos } = analizar(MUESTRA);
  const fuente = campos.find((c) => c.tipo === "fuente")!;
  assert.equal(fuente.defecto, "Playfair Display");
  assert.match(html, /font-family:\{\{F_1\}\},Georgia,serif/, "el resto de la pila se conserva");

  assert.match(aplicarCampos(html, { campos, valores: {} }), /font-family:'Playfair Display',Georgia/);

  const cambiada = aplicarCampos(html, { campos, valores: { [fuente.id]: "Cinzel" } });
  assert.match(cambiada, /font-family:'Cinzel',Georgia,serif/);
  assert.match(cambiada, /<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com\/css2\?family=Cinzel[^"]*display=swap">/);

  const invalida = aplicarCampos(html, { campos, valores: { [fuente.id]: "x'};alert(1);//" } });
  assert.match(invalida, /font-family:'Playfair Display'/);
  assert.ok(!invalida.includes("alert"));
});

test("las secciones se pueden ocultar y la regla que lo asegura se añade sola", () => {
  const { html, campos } = analizar(MUESTRA);
  const secciones = campos.filter((c) => c.tipo === "seccion");
  assert.equal(secciones.length, 2);

  const visible = aplicarCampos(html, { campos, valores: {} });
  assert.ok(!visible.includes("hidden"));

  const oculta = aplicarCampos(html, { campos, valores: { [secciones[1].id]: "0" } });
  assert.match(oculta, /<section hidden>/);
  assert.ok(oculta.includes("[hidden]{display:none!important}"));
});

test("con una sola sección no se ofrece ocultarla", () => {
  const { campos } = analizar(`<section><p>Hola</p></section>`);
  assert.equal(campos.filter((c) => c.tipo === "seccion").length, 0);
});

/* ---------- Reversibilidad y convivencia con lo existente ---------- */

test("sin cambios, el resultado es el mismo diseño: nada se pierde", () => {
  const { html, campos } = analizar(MUESTRA);
  const restaurado = aplicarCampos(html, { campos, valores: {} });
  assert.ok(!/\{\{[CTILFS]_\d+/.test(restaurado), "no queda ningún marcador de campo");

  // Mismos textos visibles y mismo orden
  const visible = (s: string) =>
    tokenizar(s).flatMap((t) => (t.tipo === "texto" ? [t.texto.replace(/\s+/g, " ").trim()] : [])).filter(Boolean);
  const normal = (xs: string[]) => xs.map((x) => decodificarEntidades(x) ?? x);
  assert.deepEqual(normal(visible(restaurado)), normal(visible(MUESTRA)));

  // Misma estructura de etiquetas
  const etiquetas = (s: string) => tokenizar(s).flatMap((t) => (t.tipo === "abre" ? [t.nombre] : []));
  assert.deepEqual(etiquetas(restaurado), etiquetas(MUESTRA));
  // Mismos colores, salvo la forma de escribirlos
  assert.ok(sinEspacios(restaurado).includes("--fondo:#0b0b0f"));
});

test("convertir dos veces no cambia nada: ya no queda nada por detectar", () => {
  const una = analizar(MUESTRA);
  const dos = analizar(una.html);
  assert.equal(dos.html, una.html);
  assert.equal(dos.campos.length, 0);
});

test("los marcadores de siempre ({{FOTO_1}}, {{TITULO}}) conviven con los campos", () => {
  const html = `<h1>{{TITULO}}</h1><img src="{{FOTO_1}}"><p>Texto</p>`;
  const { html: conCampos, campos } = analizar(html);
  assert.ok(conCampos.includes("{{TITULO}}"), "un marcador de texto de siempre no es un campo");
  // La foto es una imagen cambiable: su valor por defecto es el marcador.
  assert.equal(campos.find((c) => c.tipo === "imagen")?.defecto, "{{FOTO_1}}");
  const final = aplicarMarcadores(aplicarCampos(conCampos, { campos, valores: { T_1: "Hola" } }), {
    fotos: [{ nombre: "a", url: "https://x/1.jpg" } as never],
    titulo: "Mia",
  });
  assert.equal(final, `<h1>Mia</h1><img src="https://x/1.jpg"><p>Hola</p>`);
});

test("un marcador de campo que no existe se deja tal cual", () => {
  assert.equal(aplicarCampos("<p>{{T_9}}</p>", { campos: [{ id: "T_1", tipo: "texto", etiqueta: "", grupo: "", defecto: "x" }], valores: {} }), "<p>{{T_9}}</p>");
});

test("sin plantilla, el HTML pasa intacto", () => {
  assert.equal(aplicarCampos("<p>{{T_1}}</p>", undefined), "<p>{{T_1}}</p>");
  assert.equal(aplicarCampos("<p>{{T_1}}</p>", { campos: [], valores: {} }), "<p>{{T_1}}</p>");
});

test("un HTML enorme con muchos colores se recorta sin romperse", () => {
  const css = Array.from({ length: 40 }, (_, i) => `.c${i}{color:#${(0x100000 + i * 997).toString(16).padStart(6, "0")}}`).join("");
  const { campos, resumen } = analizar(`<style>${css}</style><p>x</p>`);
  assert.equal(campos.filter((c) => c.tipo === "color").length, 16);
  assert.equal(resumen.recortado, true);
});

test("rinde en tiempo razonable con un HTML de 2 MB", () => {
  const bloque = `<section><h2>Título</h2><p>Un párrafo de ejemplo con texto.</p><div style="color:#aabbcc">x</div></section>\n`;
  const html = bloque.repeat(Math.ceil((2 * 1024 * 1024) / bloque.length));
  const t0 = Date.now();
  const r = analizar(html);
  assert.ok(Date.now() - t0 < 5000, `tardó ${Date.now() - t0} ms`);
  assert.ok(r.campos.length > 0);
});

/* ---------- Lo que llega del navegador ---------- */

test("el saneador deja pasar una plantilla válida tal cual", () => {
  const { campos } = analizar(MUESTRA, { datos });
  const limpia = sanearPlantillaHtml({ campos, valores: { [campos[0].id]: "#123456" } });
  assert.deepEqual(limpia?.campos, campos);
  assert.deepEqual(limpia?.valores, { [campos[0].id]: "#123456" });
});

test("el saneador descarta lo que no tiene forma de plantilla", () => {
  assert.equal(sanearPlantillaHtml(null), undefined);
  assert.equal(sanearPlantillaHtml("hola"), undefined);
  assert.equal(sanearPlantillaHtml({ campos: "no" }), undefined);
  assert.equal(sanearPlantillaHtml({ campos: [] }), undefined);
});

test("el saneador quita campos mal formados, repetidos o con tipo mentiroso", () => {
  const limpia = sanearPlantillaHtml({
    campos: [
      { id: "T_1", tipo: "texto", etiqueta: "ok", grupo: "g", defecto: "x", vinculo: "titulo" },
      { id: "T_1", tipo: "texto", etiqueta: "repetido", grupo: "g", defecto: "y" },
      { id: "C_2", tipo: "texto", etiqueta: "dice ser texto pero es C", grupo: "g", defecto: "z" },
      { id: "<script>", tipo: "texto", etiqueta: "", grupo: "", defecto: "" },
      { id: "X_1", tipo: "raro", etiqueta: "", grupo: "", defecto: "" },
      { id: "T_3", tipo: "texto", etiqueta: "vínculo inventado", grupo: "g", defecto: "w", vinculo: "../../etc" },
      null, 5,
    ],
    valores: { T_1: "hola", T_99: "no existe", T_3: 7 },
  });
  assert.deepEqual(limpia?.campos.map((c) => c.id), ["T_1", "T_3"]);
  assert.equal(limpia?.campos[0].vinculo, "titulo");
  assert.equal(limpia?.campos[1].vinculo, undefined);
  assert.deepEqual(limpia?.valores, { T_1: "hola" });
});

test("el saneador acota el tamaño de lo que guarda", () => {
  const muchos = Array.from({ length: 2000 }, (_, i) => ({ id: `T_${i + 1}`, tipo: "texto", etiqueta: "e", grupo: "g", defecto: "d" }));
  assert.equal(sanearPlantillaHtml({ campos: muchos })?.campos.length, 800);
  const largo = sanearPlantillaHtml({ campos: [{ id: "T_1", tipo: "texto", etiqueta: "e".repeat(999), grupo: "g", defecto: "d".repeat(50_000) }], valores: { T_1: "v".repeat(50_000) } });
  assert.equal(largo?.campos[0].etiqueta.length, 120);
  assert.equal(largo?.campos[0].defecto.length, 10_000);
  assert.equal(largo?.valores.T_1.length, 10_000);
});

test("una plantilla sabe qué archivos alojados necesita: los del HTML, los originales y los elegidos", () => {
  const A = "A".repeat(16);
  const B = "B".repeat(16);
  const C = "C".repeat(16);
  const ids = idsDeMediosDePlantilla(`<img src="{{MEDIO_${A}}}"><img src="{{I_1}}">`, {
    campos: [{ id: "I_1", tipo: "imagen", etiqueta: "x", grupo: "x", defecto: `{{MEDIO_${B}}}` }],
    valores: { I_1: `{{MEDIO_${C}}}` },
  });
  assert.deepEqual([...ids].sort(), [A, B, C]);
});

/* ---------- El plan manda también en el HTML ---------- */

const CON_PLAN = `<body>
<section id="portada"><h1>Mia</h1></section>
<section id="confirmacion"><h2>¿Nos acompañas?</h2><p>Confirma tu asistencia.</p></section>
<section><h2>Programa del día</h2><p>3:00 PM Ceremonia</p></section>
<section><h2>Lluvia de Regalos</h2><p>Cuenta de ejemplo</p></section>
<div data-seccion="galeria"><p>Fotos</p></div>
</body>`;

test("a cada parte del diseño se le sugiere la sección del plan que parece ser", () => {
  assert.equal(sugerirSeccionDelPlan("¿Nos acompañas?"), "rsvp");
  assert.equal(sugerirSeccionDelPlan(undefined, "Confirmación"), "rsvp");
  assert.equal(sugerirSeccionDelPlan("Programa del día"), "cronograma");
  assert.equal(sugerirSeccionDelPlan("Lluvia de Regalos"), "regalos");
  assert.equal(sugerirSeccionDelPlan("Galería de recuerdos"), "galeria");
  assert.equal(sugerirSeccionDelPlan("Nuestra historia"), "historia");
  assert.equal(sugerirSeccionDelPlan("Avisos importantes"), "notas");
  assert.equal(sugerirSeccionDelPlan("Cuándo y dónde"), undefined, "lo base va en todos los planes");
  assert.equal(sugerirSeccionDelPlan("Dress code"), undefined);
  assert.equal(sugerirSeccionDelPlan(undefined, ""), undefined);
});

test("al convertir, cada sección queda ligada a la del plan que parece ser", () => {
  const { campos } = analizar(CON_PLAN);
  const secciones = campos.filter((c) => c.tipo === "seccion");
  const ligadas = Object.fromEntries(secciones.map((c) => [c.etiqueta, c.seccion]));
  assert.equal(ligadas["¿Nos acompañas?"] ?? ligadas["confirmacion"], "rsvp");
  assert.equal(secciones.find((c) => c.etiqueta.includes("Programa"))?.seccion, "cronograma");
  assert.equal(secciones.find((c) => c.etiqueta.includes("Regalos"))?.seccion, "regalos");
  assert.equal(secciones.find((c) => c.etiqueta === "Galería de fotos")?.seccion, "galeria", "data-seccion declarada a mano");
  assert.equal(secciones.find((c) => c.etiqueta.includes("Mia") || c.etiqueta === "portada")?.seccion, undefined, "la portada va en todos los planes");
});

test("el plan oculta las partes ligadas a lo que el pedido no tiene", () => {
  const { html, campos } = analizar(CON_PLAN);
  const pl = { campos, valores: {} };
  const popular = new Set(["rsvp", "galeria", "historia", "padrinos", "notas", "musica", "sobre", "rsvp_preguntas"]);
  const salida = aplicarCampos(html, pl, undefined, { seccionDisponible: (id) => popular.has(id) });

  // Programa y regalos son de Premium: con Popular se ocultan. Lo demás se ve.
  assert.ok(salida.includes("<section hidden><h2>Programa del día"), "el programa queda oculto en Popular");
  assert.ok(salida.includes("<section hidden><h2>Lluvia de Regalos"), "los regalos quedan ocultos en Popular");
  assert.ok(salida.includes('<section id="confirmacion"><h2>¿Nos acompañas?'), "la confirmación se ve en Popular");
  assert.ok(salida.includes('<div data-seccion="galeria"><p>Fotos'), "la galería se ve en Popular");
  assert.ok(salida.includes('<section id="portada">'), "la portada va en todos los planes");
  assert.ok(salida.includes("[hidden]{display:none!important}"));
});

test("con una cortesía (la sección disponible) la parte se ve", () => {
  const { html, campos } = analizar(CON_PLAN);
  const todo = aplicarCampos(html, { campos, valores: {} }, undefined, { seccionDisponible: () => true });
  assert.ok(!/<[a-z]+ hidden/.test(todo));
});

test("sin información del plan no se oculta nada (las vistas sin pedido)", () => {
  const { html, campos } = analizar(CON_PLAN);
  assert.ok(!/<[a-z]+ hidden/.test(aplicarCampos(html, { campos, valores: {} })));
});

test("lo que el equipo apagó a mano sigue apagado aunque el plan lo incluya", () => {
  const { html, campos } = analizar(CON_PLAN);
  const rsvp = campos.find((c) => c.seccion === "rsvp")!;
  const salida = aplicarCampos(html, { campos, valores: { [rsvp.id]: "0" } }, undefined, { seccionDisponible: () => true });
  assert.ok(salida.includes('<section hidden id="confirmacion">'), "apagada a mano, sigue apagada");
});

test("una sola parte ligada a una sección del plan se ofrece, aunque sea la única", () => {
  const { campos } = analizar(`<section id="rsvp"><h2>Confirma</h2></section>`);
  assert.equal(campos.filter((c) => c.tipo === "seccion").length, 1);
  assert.equal(campos[0].seccion, "rsvp");
});

test("el saneador conserva solo secciones del plan que existen y se pueden ligar", () => {
  const limpia = sanearPlantillaHtml({
    campos: [
      { id: "S_1", tipo: "seccion", etiqueta: "a", grupo: "g", defecto: "1", seccion: "regalos" },
      { id: "S_2", tipo: "seccion", etiqueta: "b", grupo: "g", defecto: "1", seccion: "portada" },     // fija: no se liga
      { id: "S_3", tipo: "seccion", etiqueta: "c", grupo: "g", defecto: "1", seccion: "inventada" },
      { id: "T_1", tipo: "texto", etiqueta: "d", grupo: "g", defecto: "x", seccion: "regalos" },        // no es sección
    ],
  });
  assert.equal(limpia?.campos.find((c) => c.id === "S_1")?.seccion, "regalos");
  assert.equal(limpia?.campos.find((c) => c.id === "S_2")?.seccion, undefined);
  assert.equal(limpia?.campos.find((c) => c.id === "S_3")?.seccion, undefined);
  assert.equal(limpia?.campos.find((c) => c.id === "T_1")?.seccion, undefined);
});

/* ---------- Código pegado de nuevo encima de una plantilla ya convertida ---------- */

import { marcadoresDeCampos, valoresConservables } from "@/lib/plantilla-html";

const HTML_ANFITRION = `<!DOCTYPE html><html><head><title>Concierto</title></head><body>
<h1>Gran concierto</h1>
<figure><div class="marco"><img id="fotoAnfi" src="{{PORTADA}}" alt="Nuestro anfitrión" width="600" height="600"><div class="vacio">Foto del anfitrión</div></div></figure>
</body></html>`;

test("marcadoresDeCampos: un código convertido los trae; el original pegado de nuevo, ninguno", () => {
  const a = analizar(HTML_ANFITRION);
  const pl = { campos: a.campos, valores: {} };
  assert.ok(a.campos.length >= 2);
  const convertido = marcadoresDeCampos(a.html, pl);
  assert.equal(convertido.presentes, convertido.total);
  // El mismo HTML sin marcadores (se pegó el original encima): los campos quedan huérfanos.
  const huerfano = marcadoresDeCampos(HTML_ANFITRION, pl);
  assert.deepEqual(huerfano, { total: a.campos.length, presentes: 0 });
  assert.deepEqual(marcadoresDeCampos("", undefined), { total: 0, presentes: 0 });
});

test("sin marcadores, cambiar una foto no cambia nada; tras volver a convertir sí", () => {
  const a = analizar(HTML_ANFITRION);
  const foto = a.campos.find((c) => c.tipo === "imagen")!;
  const pl = { campos: a.campos, valores: { [foto.id]: "{{MEDIO_0123456789ABCDEF}}" } };
  // Estado roto: código original + campos de antes → la foto nueva no llega.
  assert.ok(!aplicarCampos(HTML_ANFITRION, pl).includes("MEDIO_0123456789ABCDEF"));
  // Volver a convertir: se analiza el código actual y se conserva lo que sigue siendo el mismo campo.
  const nuevo = analizar(HTML_ANFITRION);
  const conservados = valoresConservables(pl, nuevo.campos);
  assert.equal(conservados[foto.id], "{{MEDIO_0123456789ABCDEF}}");
  const arreglada = { campos: nuevo.campos, valores: conservados };
  assert.ok(aplicarCampos(nuevo.html, arreglada).includes('src="{{MEDIO_0123456789ABCDEF}}"'));
});

test("valoresConservables: no arrastra valores de un campo que ya es otro", () => {
  const a = analizar(HTML_ANFITRION);
  const foto = a.campos.find((c) => c.tipo === "imagen")!;
  const anterior = { campos: [{ ...foto, etiqueta: "Otra cosa" }], valores: { [foto.id]: "{{MEDIO_0123456789ABCDEF}}" } };
  assert.deepEqual(valoresConservables(anterior, a.campos), {});
  assert.deepEqual(valoresConservables(undefined, a.campos), {});
});
