import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { CLIENTE_EDITA_TEXTOS } from "@/config/portal";
import { puedeEditarContenido } from "@/lib/edicion";
import path from "node:path";

const raiz = path.resolve(import.meta.dirname, "..");
const fuente = (ruta: string) => readFileSync(path.join(raiz, ruta), "utf8");

/* ---------------- La app instalable ---------------- */

interface Manifiesto { name: string; short_name: string; start_url: string; scope: string; display: string; icons: { src: string; sizes: string; type: string; purpose?: string }[]; theme_color: string; background_color: string; lang: string }

for (const [app, prefijo] of [["agencia", "/agencia/"], ["portal", "/portal/"]] as const) {
  test(`el manifiesto de ${app}: se instala (standalone), arranca dentro de su alcance y sus íconos existen`, () => {
    const m = JSON.parse(fuente(`public/${app}.webmanifest`)) as Manifiesto;
    assert.equal(m.display, "standalone");
    assert.equal(m.scope, prefijo);
    assert.ok(m.start_url.startsWith(prefijo), "el inicio cae dentro del alcance");
    assert.ok(m.name && m.short_name && m.short_name.length <= 12, "nombre corto para debajo del ícono");
    assert.equal(m.lang, "es");
    assert.match(m.theme_color, /^#[0-9a-f]{6}$/i);
    const tamanos = m.icons.map((i) => `${i.sizes}:${i.purpose ?? "any"}`);
    assert.ok(tamanos.includes("192x192:any") && tamanos.includes("512x512:any") && tamanos.includes("512x512:maskable"), "192, 512 y maskable");
    for (const i of m.icons) {
      assert.equal(i.type, "image/png");
      assert.ok(existsSync(path.join(raiz, "public", i.src)), `${i.src} existe`);
      const png = readFileSync(path.join(raiz, "public", i.src));
      assert.equal(png.readUInt32BE(16), Number(i.sizes.split("x")[0]), `${i.src} mide lo que dice`);
    }
    assert.ok(existsSync(path.join(raiz, `public/pwa/${app}-180.png`)), "ícono de iPhone");
  });

  test(`el layout de ${app} enlaza el manifiesto, el ícono de iPhone y registra el service worker con SU alcance`, () => {
    const l = fuente(`src/app/${app}/layout.tsx`);
    assert.match(l, new RegExp(`manifest: "/${app}\\.webmanifest"`));
    assert.match(l, new RegExp(`/pwa/${app}-180\\.png`));
    assert.match(l, /appleWebApp: \{ capable: true/);
    assert.match(l, /viewportFit: "cover"/);
    assert.match(l, new RegExp(`alcance="${prefijo}"`));
  });
}

test("el proxy deja públicos los archivos de la app (si no, el manifiesto redirige al login y no se puede instalar)", () => {
  const p = fuente("src/proxy.ts");
  assert.match(p, /esPortal = \(ruta === "\/portal" \|\| ruta\.startsWith\("\/portal\/"\)\)/);
  assert.match(p, /esAgencia = \(ruta === "\/agencia" \|\| ruta\.startsWith\("\/agencia\/"\)\)/);
  // Ningún prefijo «a pelo» que atrape /portal.webmanifest ni /agencia.webmanifest.
  assert.doesNotMatch(p, /ruta\.startsWith\("\/(portal|agencia)"\)(?! *&&)/);
});

test("el service worker solo sirve la pantalla «sin conexión»: no guarda páginas, datos ni respuestas", () => {
  const sw = fuente("public/sw.js");
  assert.match(sw, /mode !== "navigate"\) return;/, "lo que no es abrir una pantalla pasa directo");
  assert.equal((sw.match(/cache\.put|\.put\(/g) ?? []).length, 0, "nunca escribe respuestas en la caché");
  assert.equal((sw.match(/caches\.open/g) ?? []).length, 1);
  assert.match(sw, /\.add\(PAGINA\)/);
  assert.ok(existsSync(path.join(raiz, "public/sin-conexion.html")));
});

test("el botón de instalar: no se muestra si ya está instalada, y en iPhone explica Compartir → Añadir a pantalla de inicio", () => {
  const b = fuente("src/components/BotonInstalar.tsx");
  assert.match(b, /display-mode: standalone/);
  assert.match(b, /beforeinstallprompt/);
  assert.match(b, /Añadir a pantalla de inicio/);
  assert.match(b, /useSyncExternalStore/, "sin desajuste de hidratación");
  for (const f of ["src/components/agencia/Portal.tsx", "src/app/portal/(privado)/page.tsx", "src/app/portal/(privado)/pedidos/[id]/mas/page.tsx"]) {
    assert.match(fuente(f), /<BotonInstalar/, `${f} ofrece instalar`);
  }
});

/* ---------------- El portal del cliente ---------------- */

test("el portal del cliente: cada pantalla del evento se lee con la sesión del cliente y pasa por el mismo cargador que el enlace", () => {
  const cargador = fuente("src/lib/cargar-lista-portal.ts");
  assert.match(cargador, /crearClienteServidor/);
  assert.match(cargador, /\.eq\("id", pedidoId\)/);
  assert.match(cargador, /if \(!data\) return null;/, "si el RLS no reconoce el pedido, no hay token ni lista");
  assert.match(fuente("src/app/lista/[token]/page.tsx"), /cargarLista\(token\)/);
  for (const pantalla of ["invitados", "mesas", "puerta", "mas"]) {
    const s = fuente(`src/app/portal/(privado)/pedidos/[id]/${pantalla}/page.tsx`);
    assert.match(s, /cargarListaDelPortal\(id\)/, pantalla);
    assert.match(s, /notFound\(\)/, `${pantalla}: un pedido ajeno es 404`);
  }
});

test("el menú del evento: barra abajo en el celular y pestañas en PC, con Invitados, Mesas y Puerta", () => {
  const m = fuente("src/components/portal/MenuPedido.tsx");
  assert.match(m, /md:hidden fixed bottom-0/);
  assert.match(m, /env\(safe-area-inset-bottom\)/);
  for (const ruta of ['"invitados"', '"mesas"', '"puerta"', '"mas"']) assert.ok(m.includes(`ruta: ${ruta}`), ruta);
  assert.match(fuente("src/app/portal/(privado)/pedidos/[id]/layout.tsx"), /pb-24 md:pb-0/);
});

test("invitados: la API edita solo lo que viene, exige que la mesa y el invitado sean de ESA invitación y no deja un nombre repetido", () => {
  const a = fuente("src/app/api/lista/[token]/invitados/route.ts");
  const patch = a.slice(a.indexOf("export async function PATCH"), a.indexOf("export async function DELETE"));
  assert.match(patch, /validarCambiosDeInvitado/);
  assert.match(patch, /\.eq\("invitacion_id", invitacion\.id\)/);
  assert.match(patch, /\.from\("mesas"\)[\s\S]*\.eq\("invitacion_id", invitacion\.id\)/);
  assert.match(patch, /23505/);
  const m = fuente("src/app/api/lista/[token]/mesas/route.ts");
  assert.match(m, /invitadoId/);
  assert.match(m, /\.is\("hogar_id", null\)/, "un invitado con hogar se sienta con su hogar");
  assert.match(m, /siguienteNumeroDeMesa/);
});

test("los campos del portal del cliente miden 16 px en el celular", () => {
  const h = fuente("src/components/lista/Hoja.tsx");
  assert.match(h, /text-base sm:text-sm/);
  for (const f of ["src/components/lista/Mesas.tsx", "src/components/lista/ListaInvitados.tsx"]) assert.match(fuente(f), /campoOscuro|text-base sm:text-sm/);
});

test("la migración de invitados y mesas: repetible, con rollback, numera las mesas que ya había y no borra invitados al borrar una mesa", () => {
  const m = fuente("supabase/migrations/20261218090000_invitados-y-mesas.sql");
  assert.match(m, /add column if not exists numero/);
  assert.match(m, /mesa_id  uuid references public\.mesas\(id\) on delete set null/);
  assert.match(m, /create unique index if not exists mesas_numero_idx/);
  assert.ok(existsSync(path.join(raiz, "supabase/rollback/20261218090000_invitados-y-mesas.sql")));
  assert.match(fuente("supabase/schema.sql"), /invitados\.mesa_id|add column if not exists mesa_id  uuid references public\.mesas/);
  assert.match(fuente("docs/migraciones.md"), /20261218090000_invitados-y-mesas/);
});

test("decisión del dueño: el cliente NO edita nada de la invitación (solo su lista de invitados)", () => {
  assert.equal(CLIENTE_EDITA_TEXTOS, false);
  // Ni sin candado ni con él: con el interruptor apagado, el servidor lo rechaza.
  const r = puedeEditarContenido({ bloqueada_en: null });
  assert.equal(r.ok, false);
  assert.match(r.ok ? "" : r.motivo, /cuida el equipo/);
  // La acción que guarda textos pasa por esa misma comprobación.
  const a = fuente("src/lib/acciones-portal.ts");
  const cuerpo = a.slice(a.indexOf("export async function guardarContenidoInvitacion"));
  assert.match(cuerpo, /puedeEditarContenido\(invitacion\)/);
  // La pantalla de textos no existe y ningún enlace la ofrece.
  assert.match(fuente("src/app/portal/(privado)/pedidos/[id]/contenido/page.tsx"), /if \(!CLIENTE_EDITA_TEXTOS\) notFound\(\);/);
  assert.match(fuente("src/components/portal/DetallePedido.tsx"), /CLIENTE_EDITA_TEXTOS && puedeEditarTextos/);
  assert.match(fuente("src/app/portal/(privado)/pedidos/[id]/mas/page.tsx"), /CLIENTE_EDITA_TEXTOS \? \[/);
  // Con el interruptor encendido volvería la edición con su candado de siempre.
  assert.equal(puedeEditarContenido({ bloqueada_en: null }, true).ok, true);
  assert.equal(puedeEditarContenido({ bloqueada_en: "2026-08-20T00:00:00Z" }, true).ok, false);
});
