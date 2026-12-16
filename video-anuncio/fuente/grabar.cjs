const { chromium } = require("playwright");
const fs = require("fs");
const MU = "/home/user/invifty-studio/public/muestra/";
const sets = {
  "boda-camila-y-lucas": ["boda-"], "cumple-valeria-15": ["quince-"], "neon-party-marcos-40": ["empresa-"],
  "baby-shower-mateo": ["baby-"], "quince-celestial-amara": ["quince-"],
};
const FPS = 30, SECS = 5, N = FPS * SECS;
const ease = (t) => t * t * (3 - 2 * t);
(async () => {
  const browser = await chromium.launch();
  for (const [slug, pre] of Object.entries(sets)) {
    const imgs = fs.readdirSync(MU).filter((f) => f.startsWith(pre[0])); let i = 0;
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: "es" });
    const page = await ctx.newPage();
    await page.route(/unsplash\.com/, (r) => r.fulfill({ path: MU + imgs[i++ % imgs.length], contentType: "image/webp" }));
    await page.route(/google\.com|waze\.com|wa\.me/, (r) => r.abort());
    await page.goto("file:///tmp/invifty-ad/html/" + slug + ".html", { waitUntil: "load" }).catch(() => {});
    await page.waitForTimeout(1200);
    const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    const dist = Math.min(total, 3200);
    const dir = `../frames/${slug}`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    for (let f = 0; f < N; f++) {
      const y = f < 20 ? 0 : dist * ease((f - 20) / (N - 20));
      await page.evaluate((y) => window.scrollTo(0, y), y);
      await page.waitForTimeout(16);
      await page.screenshot({ path: `${dir}/f${String(f).padStart(4, "0")}.jpg`, type: "jpeg", quality: 92 });
    }
    console.log("ok", slug, Math.round(dist));
    await ctx.close();
  }
  await browser.close();
})();
