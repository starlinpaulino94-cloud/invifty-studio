const { chromium } = require("playwright");
const fs = require("fs");
const [a, b] = [Number(process.argv[2]), Number(process.argv[3])];
(async () => {
  fs.mkdirSync("/tmp/invifty-ad/out3", { recursive: true });
  const br = await chromium.launch();
  const p = await (await br.newContext({ viewport: { width: 1080, height: 1920 } })).newPage();
  await p.goto("file:///tmp/invifty-ad/anuncio3/index.html"); await p.evaluate(() => window.ready);
  for (let i = a; i < b; i++) {
    await p.evaluate(async (t) => { await render(t); }, i / 30);
    await p.screenshot({ path: `/tmp/invifty-ad/out3/f${String(i).padStart(4, "0")}.jpg`, type: "jpeg", quality: 95 });
  }
  await br.close(); console.log("done", a, b);
})();
