import test from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";

import { errorDeServidor, guardarError } from "@/lib/errores-servidor";
import { construirAviso } from "@/lib/avisos";

/**
 * GUARDAR UN ERROR Y DECIDIR SI HAY QUE AVISAR
 * =============================================
 * Con una base simulada: se comprueba qué se manda a guardar (sin datos de
 * nadie), cuándo sale el correo y que el monitor jamás lanza.
 */

interface FilaRegistrada {
  id: string; veces: number; avisado_en: string | null; avisado_veces: number; reabierto: boolean; es_nuevo: boolean;
}

/** Una cadena que acepta cualquier método y se resuelve con `resultado`. */
function cadena(resultado: unknown): unknown {
  const p: unknown = new Proxy(function () {}, {
    get: (_o, k) => (k === "then" ? (res: (v: unknown) => unknown) => res(resultado) : () => p),
    apply: () => p,
  });
  return p;
}

function baseSimulada(opciones: { fila?: FilaRegistrada | null; errorRpc?: boolean; avisosEnLaHora?: number; reclama?: boolean }) {
  const llamadas: { rpc: Record<string, unknown>[]; correos: Record<string, unknown>[][] } = { rpc: [], correos: [] };
  const base = {
    rpc: async (_fn: string, args: Record<string, unknown>) => {
      llamadas.rpc.push(args);
      if (opciones.errorRpc) return { data: null, error: { message: "no existe la función" } };
      return { data: opciones.fila === null ? [] : [opciones.fila], error: null };
    },
    from: (tabla: string) => ({
      select: () => cadena({ count: opciones.avisosEnLaHora ?? 0, data: [], error: null }),
      update: () => cadena({ data: opciones.reclama === false ? [] : [{ id: "e1" }], error: null }),
      insert: (filas: Record<string, unknown>[]) => {
        if (tabla === "avisos") llamadas.correos.push(filas);
        return cadena({ error: null });
      },
    }),
  };
  return { base: base as unknown as SupabaseClient, llamadas };
}

const NUEVA: FilaRegistrada = { id: "e1", veces: 1, avisado_en: null, avisado_veces: 0, reabierto: false, es_nuevo: true };
const ERROR = { origen: "servidor" as const, ambito: "rsvp", mensaje: "Error: falló" };

function conCorreoConfigurado<T>(f: () => Promise<T>): Promise<T> {
  const antes = { k: process.env.RESEND_API_KEY, d: process.env.NOTIFICACIONES_EMAIL, u: process.env.NEXT_PUBLIC_APP_URL };
  process.env.RESEND_API_KEY = "re_prueba"; process.env.NOTIFICACIONES_EMAIL = "equipo@ejemplo.test"; process.env.NEXT_PUBLIC_APP_URL = "https://studio.ejemplo.test";
  return f().finally(() => {
    for (const [k, v] of [["RESEND_API_KEY", antes.k], ["NOTIFICACIONES_EMAIL", antes.d], ["NEXT_PUBLIC_APP_URL", antes.u]] as const) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  });
}

test("un error nuevo se guarda y avisa por correo al equipo", async () => {
  await conCorreoConfigurado(async () => {
    const { base, llamadas } = baseSimulada({ fila: NUEVA });
    await guardarError(ERROR, base);
    assert.equal(llamadas.rpc.length, 1);
    assert.equal(llamadas.correos.length, 1);
    const [correo] = llamadas.correos[0]!;
    assert.equal(correo!.destinatario, "equipo@ejemplo.test");
    assert.equal(correo!.tipo, "error_nuevo");
  });
});

test("lo que se manda a guardar va limpio: sin correos, teléfonos ni tokens, y con la ruta genérica", async () => {
  const { base, llamadas } = baseSimulada({ fila: NUEVA });
  await guardarError(
    {
      origen: "navegador", ambito: "navegador",
      ruta: "https://studio.invifty.com/f/aB3dE5gH7jK9mN1pQ3sT5vW7?x=1",
      mensaje: "Falló para maria@correo.com al llamar 18095550101",
      detalle: "at https://studio.invifty.com/_next/static/chunks/app-abc.js?v=2:1:2",
      navegador: "iOS Safari",
    },
    base
  );
  const guardado = llamadas.rpc[0]!;
  assert.equal(guardado.p_ruta, "/f/[id]");
  const texto = JSON.stringify(guardado);
  assert.ok(!texto.includes("maria@correo.com") && !texto.includes("18095550101") && !texto.includes("aB3dE5gH7jK9mN1pQ3sT5vW7"), texto);
  assert.equal(guardado.p_origen, "navegador");
});

test("un error que ya conocíamos no manda otro correo", async () => {
  await conCorreoConfigurado(async () => {
    const hace2h = new Date(Date.now() - 2 * 3_600_000).toISOString();
    const { base, llamadas } = baseSimulada({ fila: { id: "e1", veces: 4, avisado_en: hace2h, avisado_veces: 1, reabierto: false, es_nuevo: false } });
    await guardarError(ERROR, base);
    assert.equal(llamadas.correos.length, 0);
  });
});

test("un error que se creía resuelto y vuelve, avisa otra vez", async () => {
  await conCorreoConfigurado(async () => {
    const { base, llamadas } = baseSimulada({ fila: { id: "e1", veces: 3, avisado_en: null, avisado_veces: 0, reabierto: true, es_nuevo: false } });
    await guardarError(ERROR, base);
    assert.equal(llamadas.correos.length, 1);
  });
});

test("un error en cascada no inunda el correo: tope por hora", async () => {
  await conCorreoConfigurado(async () => {
    const { base, llamadas } = baseSimulada({ fila: NUEVA, avisosEnLaHora: 5 });
    await guardarError(ERROR, base);
    assert.equal(llamadas.rpc.length, 1, "se guarda igual");
    assert.equal(llamadas.correos.length, 0, "pero no se manda el sexto correo de la hora");
  });
});

test("si otra instancia ya se quedó con el aviso, este no lo duplica", async () => {
  await conCorreoConfigurado(async () => {
    const { base, llamadas } = baseSimulada({ fila: NUEVA, reclama: false });
    await guardarError(ERROR, base);
    assert.equal(llamadas.correos.length, 0);
  });
});

test("un error descartado por el tope del navegador no avisa ni falla", async () => {
  await conCorreoConfigurado(async () => {
    const { base, llamadas } = baseSimulada({ fila: null });
    await guardarError(ERROR, base);
    assert.equal(llamadas.correos.length, 0);
  });
});

test("sin la migración, o con la base caída, el monitor calla: jamás lanza", async () => {
  const { base } = baseSimulada({ errorRpc: true });
  await assert.doesNotReject(guardarError(ERROR, base));
  const rota = { rpc: () => { throw new Error("la base se cayó"); } } as unknown as SupabaseClient;
  await assert.doesNotReject(guardarError(ERROR, rota));
  await assert.doesNotReject(guardarError({ ...ERROR, mensaje: "" }, base));
});

test("un error del servidor guarda el contexto aparte para que «mismo fallo, otro pedido» se agrupe", () => {
  const a = errorDeServidor("rsvp", new Error("fila duplicada"), { slug: "boda-a", codigo: "23505" });
  const b = errorDeServidor("rsvp", new Error("fila duplicada"), { slug: "boda-b", codigo: "23505" });
  assert.equal(a.mensaje, b.mensaje, "el mensaje no lleva el contexto");
  assert.match(a.detalle ?? "", /slug=boda-a codigo=23505/);
  assert.equal(a.origen, "servidor");
});

test("el correo de aviso dice qué falló y a dónde ir, sin datos de clientes", () => {
  const { asunto, cuerpo_html } = construirAviso("error_nuevo", {
    nombre: "rsvp", detalle: "Error: falló — ya van 12 veces", rutaPanel: "/panel/errores", urlBase: "https://studio.ejemplo.test",
  });
  assert.match(asunto, /rsvp/);
  assert.match(cuerpo_html, /ya van 12 veces/);
  assert.match(cuerpo_html, /https:\/\/studio\.ejemplo\.test\/panel\/errores/);
  const hostil = construirAviso("error_nuevo", { nombre: "<script>x</script>", detalle: "<img onerror=1>", rutaPanel: "/panel/errores", urlBase: "https://s.test" });
  assert.ok(!hostil.cuerpo_html.includes("<script>x</script>") && !hostil.cuerpo_html.includes("<img onerror"), "el HTML se escapa");
});
