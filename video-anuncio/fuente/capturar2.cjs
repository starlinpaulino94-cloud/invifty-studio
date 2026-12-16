const { chromium } = require("playwright");
const fs = require("fs");
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: "es" });
  const p = await ctx.newPage();
  await p.route(/^(?!file|https:\/\/fonts\.)/, r => r.abort());
  await p.goto("file:///tmp/invifty-ad/tpl/boda-oliva.muestra.html").catch(() => {});
  await p.waitForTimeout(3500);
  const dir = "/tmp/invifty-ad/frames/oliva-abrir"; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  // click y luego congelar todas las animaciones/transiciones y avanzarlas a mano
  await p.evaluate(() => document.querySelector("#open-btn").click());
  await p.waitForTimeout(30);
  const info = await p.evaluate(() => { const a = document.getAnimations(); a.forEach(x => x.pause()); return a.length + " anims; t0=" + a.map(x=>x.currentTime|0).slice(0,5); });
  console.log(info);
  const N = 84; // 2.8 s
  for (let f = 0; f < N; f++) {
    const ms = f * 1000 / 30;
    await p.evaluate(ms0 => { document.getAnimations().forEach(x => { try { if (x.__t0 === undefined) x.__t0 = x.currentTime || 0; x.currentTime = x.__t0 + ms0; } catch (e) {} }); }, ms);
    await p.screenshot({ path: `${dir}/f${String(f).padStart(4, "0")}.jpg`, type: "jpeg", quality: 90 });
  }
  await b.close();
})();
