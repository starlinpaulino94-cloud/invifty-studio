const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: "es" });
  const p = await ctx.newPage();
  await p.route(/^(?!file)/, r => r.abort());
  await p.goto("file:///tmp/invifty-ad/navidad/salida-demo/concierto-navideno.html"); await p.waitForTimeout(1500);
  await p.click("#abrir").catch(async()=>{ await p.click("#bola"); }); await p.waitForTimeout(3500);
  const h = await p.evaluate(() => document.documentElement.scrollHeight); console.log("alto tras abrir", h);
  for (const id of ["#confirmar", "#donde"]) {
    const t = await p.evaluate(id => document.querySelector(id)?.innerText, id); console.log("=====", id, "\n", t);
  }
  const ys = await p.evaluate(() => ({ conf: document.querySelector("#confirmar").getBoundingClientRect().top + scrollY, cuenta: document.querySelector("#t-cuenta").getBoundingClientRect().top + scrollY }));
  console.log(ys);
  await p.evaluate(y => scrollTo(0, y), ys.conf); await p.waitForTimeout(1200); await p.screenshot({ path: "/tmp/invifty-ad/navidad/rsvp.png" });
  await b.close();
})();
