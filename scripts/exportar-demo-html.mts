/**
 * EXPORTA EL HTML DE UNA DEMO para pegarlo en el panel
 * =====================================================
 * Las demos "lujo" y "navidad" son invitaciones de código propio. Para
 * publicar una como invitación REAL (por ejemplo, para que el equipo suba la
 * foto del anfitrión con su permiso), se pega su HTML en el editor de
 * «Código propio» del panel:
 *
 *   npm run demo:html -- concierto-navideno
 *
 * Deja el archivo en salida-demo/<slug>.html (esa carpeta no se commitea).
 * Los marcadores {{PORTADA}} / {{FOTO_n}} se quedan tal cual: la plataforma
 * los sustituye por las fotos que se suban al pedido.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { demoDeAgencia } from "../src/config/demos-agencias.ts";
import { htmlDeDemo } from "../src/lib/demo-html.ts";

const slug = process.argv[2] ?? "";
const demo = demoDeAgencia(slug);
const html = demo ? htmlDeDemo(demo) : null;
if (!demo || !html) {
  console.error(`No hay una demo de código propio con el nombre «${slug}».`);
  process.exit(1);
}
mkdirSync("salida-demo", { recursive: true });
const destino = `salida-demo/${slug}.html`;
writeFileSync(destino, html);
console.log(`✅ ${destino} (${Math.round(html.length / 1024)} KB)`);
