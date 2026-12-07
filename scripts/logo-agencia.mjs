// Prepara el logo de una agencia para sus demos.
//   node scripts/logo-agencia.mjs <imagen> <slug>
// Toma un logo (idealmente negro sobre fondo blanco), vuelve transparente lo
// blanco, recorta los bordes vacíos y lo deja a 360 px de ancho en
//   public/agencias/<slug>.png          (el archivo)
//   src/config/logos-agencias/<slug>.ts (el mismo PNG como data URI, para que
//                                         la demo lo lleve dentro y no dependa de rutas)
import sharp from "sharp";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const [origen, slug] = process.argv.slice(2);
if (!origen || !/^[a-z0-9-]+$/.test(slug ?? "")) {
  console.error("Uso: node scripts/logo-agencia.mjs <imagen> <slug-en-minusculas>");
  process.exit(1);
}

const { data, info } = await sharp(origen).flatten({ background: "#fff" }).greyscale().raw().toBuffer({ resolveWithObject: true });
const { width: w, height: h } = info;
const rgba = Buffer.alloc(w * h * 4);
let x0 = w, y0 = h, x1 = 0, y1 = 0;
for (let i = 0; i < w * h; i++) {
  const a = 255 - data[i]; // lo oscuro es tinta; lo blanco, transparente
  rgba[i * 4 + 3] = a < 8 ? 0 : a;
  if (a >= 40) {
    const x = i % w, y = (i / w) | 0;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
}
const pad = 4;
const left = Math.max(0, x0 - pad), top = Math.max(0, y0 - pad);
const box = { left, top, width: Math.min(w, x1 + pad) - left + 1, height: Math.min(h, y1 + pad) - top + 1 };
const png = await sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).extract(box).resize({ width: 360 }).png({ compressionLevel: 9 }).toBuffer();

mkdirSync("public/agencias", { recursive: true });
mkdirSync("src/config/logos-agencias", { recursive: true });
writeFileSync(`public/agencias/${slug}.png`, png);
const nombre = "LOGO_" + slug.toUpperCase().replace(/-/g, "_");
writeFileSync(
  `src/config/logos-agencias/${slug}.ts`,
  `// Generado por scripts/logo-agencia.mjs — no editar a mano.\nexport const ${nombre} =\n  "data:image/png;base64,${png.toString("base64")}";\n`
);
console.log(`Listo: public/agencias/${slug}.png y src/config/logos-agencias/${slug}.ts (${nombre}), ${png.length} bytes`);
