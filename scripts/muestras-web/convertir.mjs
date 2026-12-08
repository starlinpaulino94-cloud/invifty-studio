// CONVERSOR DE MUESTRAS DE LA WEB → PLANTILLAS HTML DE STUDIO
// ===========================================================
// Cómo se generaron los archivos de src/config/plantillas-web/ (ver docs/muestras-de-la-web.md).
// Necesita la web corriendo (vite preview, puerto 4399) y playwright-core con Chromium.
// No forma parte de la aplicación ni del CI.

// Convierte una muestra de la web (React) en una plantilla HTML autocontenida para Studio.
// Uso: node convertir.mjs <slug> <carpeta-salida> [<nombre>]
import { chromium } from "playwright-core";
import { writeFileSync } from "node:fs";

const [slug, dir] = process.argv.slice(2);
const BASE = "http://localhost:4399";
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium", args: ["--no-sandbox"] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
await ctx.addInitScript(() => { try { localStorage.setItem("invifty_lang", "es"); } catch {} });
const p = await ctx.newPage();
await p.goto(`${BASE}/muestra/${slug}`, { waitUntil: "networkidle" });
const sobre = p.getByRole("button", { name: /abrir (la |tu )?invitaci[oó]n|toca (el sello )?para abrir/i }).first();
if (await sobre.count()) { await sobre.click({ force: true }); await p.waitForTimeout(4000); }

const claseDelMenu = () => p.evaluate(() => document.querySelector("nav[aria-label]")?.className ?? "");
await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(500);
const claseOculta = await claseDelMenu();
await p.evaluate(() => window.scrollTo(0, 1600)); await p.waitForTimeout(900);
const claseVisible = await claseDelMenu();
await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(900);
// 2. Marca en el DOM lo que el guion de la plantilla necesita.
const datos = await p.evaluate(() => {
  const raiz = document.getElementById("root");
  // menú
  const botones = [...raiz.querySelectorAll("nav[aria-label] button")];
  const destinos = [...raiz.querySelectorAll("section[data-seccion]")].filter((s) => !["portada", "cuenta_regresiva", "mensaje_final"].includes(s.getAttribute("data-seccion"))).map((s) => s.id).filter(Boolean);
  botones.forEach((bt, i) => { if (destinos[i]) bt.setAttribute("data-ir", destinos[i]); });
  // cuenta regresiva: los 4 números junto a Días / Horas / Minutos / Segundos
  const etiquetas = ["días", "horas", "minutos", "segundos", "min", "seg"];
  const unidades = {};
  raiz.querySelectorAll("span").forEach((s) => {
    const t = s.textContent.trim().toLowerCase();
    const prev = s.previousElementSibling;
    if (etiquetas.includes(t) && prev && /^\d+$/.test(prev.textContent.trim())) {
      const k = t.startsWith("d") ? "d" : t.startsWith("h") ? "h" : t.startsWith("m") ? "m" : "s";
      prev.setAttribute("data-cuenta", k); unidades[k] = true;
    }
  });
  // enlace al calendario de Google (da la fecha del evento)
  const g = [...raiz.querySelectorAll("a[href*='calendar.google.com']")][0]?.getAttribute("href") ?? null;
  // botones «Copiar»: el texto a copiar es el número de cuenta de su tarjeta
  let copiar = 0;
  raiz.querySelectorAll("button").forEach((bt) => {
    if (/^(copiar|copy)/i.test(bt.textContent.trim())) {
      let n = bt.parentElement;
      for (let k = 0; k < 4 && n; k++, n = n.parentElement) {
        const m = (n.textContent || "").match(/\d[\d\- ]{7,}\d/);
        if (m) { bt.setAttribute("data-copiar", m[0].trim()); copiar++; break; }
      }
    }
  });
  // barra de arriba de la web («Volver a Invifty», ES/EN): no es parte de la invitación
  const volver = [...raiz.querySelectorAll("button")].find((x) => /volver a invifty/i.test(x.textContent));
  let quitada = false;
  if (volver) {
    let n = volver; while (n && n !== raiz && !["fixed", "sticky"].includes(getComputedStyle(n).position)) n = n.parentElement;
    if (n && n !== raiz) {
      n.remove(); quitada = true;
      // el menú de secciones estaba debajo de esa barra: sube al borde de arriba
      raiz.querySelectorAll("nav[aria-label].fixed").forEach((nv) => { nv.classList.remove("top-10"); nv.classList.add("top-0"); });
    }
  }
  // Confirmación de asistencia: el formulario habla con Studio (data-invifty-rsvp, ver lib/codigo.ts)
  let rsvp = 0;
  const form = raiz.querySelector("#rsvp form, [data-seccion=rsvp] form");
  if (form) {
    form.setAttribute("data-invifty-rsvp", "");
    form.querySelectorAll("input, select, textarea").forEach((el) => {
      const lab = ((el.id && form.querySelector(`label[for="${el.id}"]`)?.textContent) || el.parentElement?.querySelector("label")?.textContent || el.placeholder || "").toLowerCase();
      if (/nombre|name/.test(lab) && !el.name) { el.name = "nombre"; el.required = true; rsvp++; }
      else if (/asist|attend|vendr|will you/.test(lab) && el.tagName === "SELECT") {
        el.name = "asiste";
        [...el.options].forEach((o, i) => { o.value = i === 0 ? "si" : "no"; });
        rsvp++;
      } else if (/pases|invitados|personas|guests|cantidad|number/.test(lab) && el.tagName === "SELECT") { el.name = "cantidad"; rsvp++; }
      else if (/alerg|restric|nota|mensaje|message|note|allerg/.test(lab) && !el.name) { el.name = "nota"; rsvp++; }
    });
    const enviar = form.querySelector("button[type=submit]");
    if (enviar) {
      enviar.innerHTML = enviar.innerHTML.replace(/>[^<]*$/, ">Confirmar asistencia");
      const aviso = document.createElement("p");
      aviso.setAttribute("data-invifty-mensaje", ""); aviso.setAttribute("role", "status");
      aviso.className = "text-center text-sm mt-4 font-sans-clean";
      enviar.after(aviso);
    }
  }
  raiz.querySelectorAll("button").forEach((bt) => { if (/m[uú]sica de fondo|background music/i.test(bt.textContent)) bt.remove(); });
  // Flotantes de la web (música, «cotizar este diseño», barras…): todo lo fijo salvo el menú de secciones
  let flotantes = 0;
  [...raiz.querySelectorAll("*")].forEach((el) => {
    if (!el.isConnected || el.closest("nav[aria-label]")) return;
    if (getComputedStyle(el).position === "fixed") { el.remove(); flotantes++; }
  });
  // el pie «Invifty ·» y cualquier widget de la web se revisan a mano después
  const css = [...document.styleSheets].map((s) => { try { return [...s.cssRules].map((r) => r.cssText).join("\n"); } catch { return ""; } }).join("\n");
  const fuentes = [...document.querySelectorAll("link[rel=stylesheet][href*='fonts.googleapis']")].map((l) => l.href);
  return { html: raiz.innerHTML, css, fuentes, unidades, g, copiar, quitada, rsvp, flotantes, bodyClass: document.body.className, bodyStyle: document.body.getAttribute("style") || "", titulo: document.title };
});

// 3. Imágenes de la web (rutas /assets/…) → base64, para que Studio las aloje al guardar.
let html = datos.html;
html = html.split(BASE + "/assets/").join("/assets/");
const locales = [...new Set([...html.matchAll(/(\/assets\/[^"'\s)]+)/g)].map((m) => m[1]))];
for (const ruta of locales) {
  const r = await ctx.request.get(BASE + ruta);
  const tipo = r.headers()["content-type"] ?? "image/webp";
  html = html.split(ruta).join(`data:${tipo};base64,${(await r.body()).toString("base64")}`);
}
const css = datos.css.replace(/url\((['"]?)\/assets\/[^)]+\)/g, "none");
await b.close();

// 4. El .ics como enlace `data:` (el botón de la web usa un Blob de React).
let gc = null;
if (datos.g) {
  const u = new URL(datos.g); const [ini, fin] = (u.searchParams.get("dates") || "/").split("/");
  gc = { text: u.searchParams.get("text") || "", details: u.searchParams.get("details") || "", location: u.searchParams.get("location") || "", ini, fin };
}

// 5. Fecha para la cuenta regresiva.
const fechaIso = gc?.ini ? `${gc.ini.slice(0, 4)}-${gc.ini.slice(4, 6)}-${gc.ini.slice(6, 8)}T${gc.ini.slice(9, 11)}:${gc.ini.slice(11, 13)}:00Z` : "";

const guion = `
(function () {
  var MENU = ${JSON.stringify({ oculta: claseOculta, visible: claseVisible })};
  var FECHA = ${JSON.stringify(fechaIso)};
  var ICS = ${JSON.stringify(gc)};
  function $$(s) { return Array.prototype.slice.call(document.querySelectorAll(s)); }
  // Menú: lleva a su sección
  $$("[data-ir]").forEach(function (b) { b.addEventListener("click", function () {
    var t = document.getElementById(b.getAttribute("data-ir")); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" });
  }); });
  // El menú de secciones aparece al pasar la portada
  var nav = document.querySelector("nav[aria-label]");
  if (nav && MENU.visible && MENU.oculta !== MENU.visible) {
    var vigilar = function () { nav.className = window.scrollY > window.innerHeight * 0.6 ? MENU.visible : MENU.oculta; };
    window.addEventListener("scroll", vigilar, { passive: true }); vigilar();
  }
  // Cuenta regresiva: si la fecha de la muestra ya pasó, se corre de año en año para que nunca marque ceros
  function objetivo() { var t = new Date(FECHA).getTime(); var a = 365 * 864e5; while (t < Date.now()) t += a; return t; }
  function pintar() {
    var f = objetivo() - Date.now(); if (f < 0) f = 0;
    var v = { d: Math.floor(f / 864e5), h: Math.floor(f % 864e5 / 36e5), m: Math.floor(f % 36e5 / 6e4), s: Math.floor(f % 6e4 / 1e3) };
    $$("[data-cuenta]").forEach(function (e) { var x = v[e.getAttribute("data-cuenta")]; e.textContent = (e.getAttribute("data-cuenta") === "d" ? x : (x < 10 ? "0" + x : x)); });
  }
  if (FECHA) { pintar(); setInterval(pintar, 1000); }
  // Copiar cuenta
  $$("[data-copiar]").forEach(function (b) { b.addEventListener("click", function () {
    var t = b.getAttribute("data-copiar"); var ok = function () { var o = b.textContent; b.textContent = "¡Copiado!"; setTimeout(function () { b.textContent = o; }, 1500); };
    if (navigator.clipboard) navigator.clipboard.writeText(t).then(ok, ok); else ok();
  }); });
  // Archivo de calendario (.ics) para Apple / Outlook
  $$("button").forEach(function (b) {
    if (!ICS || !/apple|outlook|\\.ics/i.test(b.textContent)) return;
    b.addEventListener("click", function () {
      var esc = function (s) { return String(s).replace(/\\\\/g, "\\\\\\\\").replace(/;/g, "\\\\;").replace(/,/g, "\\\\,").replace(/\\n/g, "\\\\n"); };
      var ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Invifty//Plantilla//ES", "BEGIN:VEVENT", "UID:plantilla@invifty.com", "DTSTAMP:" + ICS.ini, "DTSTART:" + ICS.ini, "DTEND:" + ICS.fin, "SUMMARY:" + esc(ICS.text), "DESCRIPTION:" + esc(ICS.details), "LOCATION:" + esc(ICS.location), "END:VEVENT", "END:VCALENDAR"].join("\\r\\n");
      var a = document.createElement("a"); a.href = "data:text/calendar;charset=utf-8," + encodeURIComponent(ics); a.download = "evento.ics"; document.body.appendChild(a); a.click(); a.remove();
    });
  });
})();`;

const salida = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${datos.titulo.replace(/</g, "&lt;")}</title>
${datos.fuentes.map((f) => `<link rel="stylesheet" href="${f}" />`).join("\n")}
<style>${css}</style>
</head>
<body class="${datos.bodyClass}" style="${datos.bodyStyle}">
${html}
<script>${guion}</script>
</body>
</html>
`;
writeFileSync(`${dir}/${slug}.html`, salida);
console.log(JSON.stringify({ slug, bytes: salida.length, unidades: datos.unidades, fecha: fechaIso, copiar: datos.copiar, rsvp: datos.rsvp, flotantes: datos.flotantes, barraQuitada: datos.quitada, locales: locales.length, fuentes: datos.fuentes.length }));
