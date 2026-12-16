const { chromium } = require("playwright");
const fs = require("fs");
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: "es" });
  const p = await ctx.newPage();
  await p.route(/^(?!file)/, r => r.abort());
  await p.goto("file:///tmp/invifty-ad/navidad/salida-demo/concierto-navideno.html"); await p.waitForTimeout(1500);
  await p.click("#abrir"); await p.waitForTimeout(3500);
  const y = await p.evaluate(() => document.querySelector("#confirmar").getBoundingClientRect().top + scrollY);
  await p.evaluate(y => scrollTo(0, y), y); await p.waitForTimeout(1500);
  const dir = "/tmp/invifty-ad/frames/verde-rsvp"; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const nombre = "Sofía Pérez";
  for (let f = 0; f < 72; f++) {
    if (f >= 10 && f < 38) { const n = Math.ceil(((f - 9) / 28) * nombre.length); await p.evaluate(v => { const i = document.querySelector("#nombre"); i.focus(); i.value = v; i.dispatchEvent(new Event("input", { bubbles: true })); }, nombre.slice(0, n)); }
    if (f === 45) await p.click("#a-si");
    await p.waitForTimeout(20);
    await p.screenshot({ path: `${dir}/f${String(f).padStart(4, "0")}.jpg`, type: "jpeg", quality: 92 });
  }
  console.log("ok"); await b.close();
})();
