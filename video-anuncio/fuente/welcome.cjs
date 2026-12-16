const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: "es" });
  const p = await ctx.newPage();
  await p.route(/^(?!file|https:\/\/fonts\.)/, r => r.abort());
  await p.goto("file:///tmp/invifty-ad/tpl/boda-oliva.muestra.html").catch(() => {});
  await p.waitForTimeout(3500);
  await p.screenshot({ path: "/tmp/invifty-ad/frames/oliva-welcome.jpg", type: "jpeg", quality: 92 });
  await b.close();
})();
