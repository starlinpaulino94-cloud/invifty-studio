const { chromium } = require("playwright");
const fs = require("fs");
const OUT = "/tmp/invifty-ad/frames/";
const ease = t => t * t * (3 - 2 * t);
const nuevo = async (b, slug) => {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: "es" });
  const p = await ctx.newPage();
  await p.route(/^(?!file|https:\/\/fonts\.)/, r => r.abort());
  await p.goto(`file:///tmp/invifty-ad/tpl/${slug}.muestra.html`).catch(() => {});
  return p;
};
(async () => {
  const b = await chromium.launch();
  // A) boda verde oliva: tocar "Abrir invitación" y ver la portada con la foto (tiempo real, remuestreado a 30 fps)
  let p = await nuevo(b, "boda-oliva"); await p.waitForTimeout(3500);
  const reg = []; const t0 = Date.now(); let clicked = false;
  while (Date.now() - t0 < 2800) {
    const t = Date.now() - t0;
    if (!clicked && t > 330) { clicked = true; p.evaluate(() => document.querySelector("#open-btn").click()); }
    const buf = await p.screenshot({ type: "jpeg", quality: 88 });
    reg.push({ t: Date.now() - t0, buf });
  }
  const dirA = OUT + "oliva-abrir"; fs.rmSync(dirA, { recursive: true, force: true }); fs.mkdirSync(dirA, { recursive: true });
  const nA = Math.floor(2.7 * 30);
  for (let f = 0; f < nA; f++) { const ms = f * 1000 / 30; let k = 0; while (k + 1 < reg.length && reg[k + 1].t <= ms) k++; fs.writeFileSync(`${dirA}/f${String(f).padStart(4, "0")}.jpg`, reg[k].buf); }
  console.log("oliva-abrir: capturas", reg.length, "(", (reg.length / 2.8).toFixed(1), "fps reales ) → frames", nA);
  await p.context().close();
  // B) XV rosa: abrir el sobre y desplazar hasta el calendario (scroll determinista)
  p = await nuevo(b, "xv-rosa"); await p.waitForTimeout(5000);
  await p.evaluate(() => document.querySelector("#env-btn").click()); await p.waitForTimeout(4500);
  const ys = await p.evaluate(() => ({ cd: document.querySelector("#cd").getBoundingClientRect().top + scrollY - 60, cal: document.querySelector("#cal").getBoundingClientRect().top + scrollY - 60 }));
  const dirB = OUT + "xv-calendario"; fs.rmSync(dirB, { recursive: true, force: true }); fs.mkdirSync(dirB, { recursive: true });
  await p.evaluate(y => scrollTo(0, y), ys.cd); await p.waitForTimeout(900);
  const nB = 60;
  for (let f = 0; f < nB; f++) {
    const y = ys.cd + (ys.cal - ys.cd) * ease(Math.min(1, Math.max(0, (f - 6) / (nB - 14))));
    await p.evaluate(y => scrollTo(0, y), y); await p.waitForTimeout(25);
    await p.screenshot({ path: `${dirB}/f${String(f).padStart(4, "0")}.jpg`, type: "jpeg", quality: 90 });
  }
  console.log("xv-calendario ok", JSON.stringify(ys));
  await b.close();
})();
