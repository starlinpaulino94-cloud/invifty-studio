import test from "node:test";
import assert from "node:assert/strict";

import { supabaseUrl, supabaseClaveSecreta, secretoCron } from "@/lib/entorno";
import { avisoDeDominio } from "@/lib/url";

/**
 * LAS VARIABLES DE ENTORNO
 * =========================
 * Dos promesas que valen la pena probar: que un despliegue al que le falta
 * una variable lo dice CON SU NOMBRE (y no "Invalid URL" tres capas más
 * adentro), y que las claves secretas revientan si alguien las pide desde
 * un navegador — porque ese error a gritos es lo único que separa un
 * descuido de import de una clave dentro del bundle público.
 */

/** Ejecuta con unas variables puestas y restaura las originales al salir. */
function conEntorno<T>(valores: Record<string, string | undefined>, fn: () => T): T {
  const previos: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(valores)) {
    previos[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    return fn();
  } finally {
    for (const [k, v] of Object.entries(previos)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

test("si falta una variable, el error la nombra", () => {
  conEntorno({ NEXT_PUBLIC_SUPABASE_URL: undefined }, () => {
    assert.throws(() => supabaseUrl(), /NEXT_PUBLIC_SUPABASE_URL/);
  });
});

test("una variable en blanco cuenta como faltante", () => {
  // Pasa al copiar .env.example sin completar: la variable existe, vacía.
  conEntorno({ NEXT_PUBLIC_SUPABASE_URL: "   " }, () => {
    assert.throws(() => supabaseUrl(), /NEXT_PUBLIC_SUPABASE_URL/);
  });
});

test("la clave secreta acepta los dos nombres y prefiere el nuevo", () => {
  conEntorno(
    { SUPABASE_SECRET_KEY: "clave-nueva", SUPABASE_SERVICE_ROLE_KEY: "clave-vieja" },
    () => assert.equal(supabaseClaveSecreta(), "clave-nueva")
  );
  conEntorno(
    { SUPABASE_SECRET_KEY: undefined, SUPABASE_SERVICE_ROLE_KEY: "clave-vieja" },
    () => assert.equal(supabaseClaveSecreta(), "clave-vieja")
  );
});

test("sin ninguna de las dos, el error nombra ambas", () => {
  conEntorno({ SUPABASE_SECRET_KEY: undefined, SUPABASE_SERVICE_ROLE_KEY: undefined }, () => {
    assert.throws(() => supabaseClaveSecreta(), /SUPABASE_SECRET_KEY.*SUPABASE_SERVICE_ROLE_KEY/);
  });
});

test("el error nunca enseña el valor de otra variable", () => {
  conEntorno(
    { SUPABASE_SECRET_KEY: undefined, SUPABASE_SERVICE_ROLE_KEY: undefined, NEXT_PUBLIC_SUPABASE_URL: "https://secreto-interno.supabase.co" },
    () => {
      try {
        supabaseClaveSecreta();
        assert.fail("debió reventar");
      } catch (e) {
        assert.ok(!(e as Error).message.includes("secreto-interno"), "el mensaje filtró un valor");
      }
    }
  );
});

test("pedir la clave secreta desde un navegador revienta a gritos", () => {
  // Si esto no reventara, el descuido de importar código administrativo en
  // un componente cliente pondría la clave dentro del bundle público.
  (globalThis as Record<string, unknown>).window = {};
  try {
    assert.throws(() => supabaseClaveSecreta(), /navegador/);
    assert.throws(() => secretoCron(), /navegador/);
  } finally {
    delete (globalThis as Record<string, unknown>).window;
  }
});

test("sin CRON_SECRET la respuesta es null, que quien llama convierte en puerta cerrada", () => {
  conEntorno({ CRON_SECRET: undefined }, () => assert.equal(secretoCron(), null));
  conEntorno({ CRON_SECRET: "abc" }, () => assert.equal(secretoCron(), "abc"));
});

/* ---------- El aviso de dominio ---------- */

test("el aviso de dominio salta cuando los enlaces salen por otro host", () => {
  const previa = process.env.NEXT_PUBLIC_APP_URL;
  try {
    // El error de dedo que pasó de verdad: .co sin la eme.
    process.env.NEXT_PUBLIC_APP_URL = "https://studio.invifty.co";
    const aviso = avisoDeDominio("studio.invifty.com");
    assert.ok(aviso, "debía avisar");
    assert.equal(aviso!.configurado, "studio.invifty.co");
    assert.equal(aviso!.real, "studio.invifty.com");

    // Cuando todo cuadra, silencio.
    process.env.NEXT_PUBLIC_APP_URL = "https://studio.invifty.com";
    assert.equal(avisoDeDominio("studio.invifty.com"), null);

    // Sin host que comparar o con una base impronunciable, tampoco grita.
    assert.equal(avisoDeDominio(null), null);
    process.env.NEXT_PUBLIC_APP_URL = "esto no es una url";
    assert.equal(avisoDeDominio("studio.invifty.com"), null);
  } finally {
    if (previa === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = previa;
  }
});

/* ---------- El entorno de pruebas ---------- */

import { esEntornoDePruebas, urlApuntaAProduccion } from "@/lib/entorno";

test("el entorno de pruebas se declara con NEXT_PUBLIC_ENTORNO=pruebas", () => {
  assert.equal(conEntorno({ NEXT_PUBLIC_ENTORNO: "pruebas" }, esEntornoDePruebas), true);
  assert.equal(conEntorno({ NEXT_PUBLIC_ENTORNO: " Pruebas " }, esEntornoDePruebas), true);
  assert.equal(conEntorno({ NEXT_PUBLIC_ENTORNO: "produccion" }, esEntornoDePruebas), false);
  assert.equal(conEntorno({ NEXT_PUBLIC_ENTORNO: undefined }, esEntornoDePruebas), false, "sin declarar es producción");
});

test("un entorno de pruebas que apunta al proyecto de producción se detecta", () => {
  assert.equal(urlApuntaAProduccion("https://abcdefgh.supabase.co", "pruebas", "abcdefgh"), true);
  assert.equal(urlApuntaAProduccion("https://ABCDEFGH.supabase.co", "pruebas", "abcdefgh"), true, "sin importar mayúsculas");
  assert.equal(urlApuntaAProduccion("https://zzzzpruebas.supabase.co", "pruebas", "abcdefgh"), false, "otro proyecto: bien");
  assert.equal(urlApuntaAProduccion("https://abcdefgh.supabase.co", "produccion", "abcdefgh"), false, "producción apuntando a producción es lo normal");
  assert.equal(urlApuntaAProduccion("https://abcdefgh.supabase.co", undefined, "abcdefgh"), false);
  assert.equal(urlApuntaAProduccion("https://abcdefgh.supabase.co", "pruebas", undefined), false, "sin saber cuál es producción no se puede comparar");
  assert.equal(urlApuntaAProduccion("https://abcdefgh.supabase.co", "pruebas", "  "), false);
});

test("supabaseUrl se niega a entregar la URL de producción a un entorno de pruebas, sin enseñar nada", () => {
  const entorno = {
    NEXT_PUBLIC_SUPABASE_URL: "https://abcdefgh.supabase.co",
    NEXT_PUBLIC_ENTORNO: "pruebas",
    SUPABASE_PROYECTO_PRODUCCION: "abcdefgh",
  };
  assert.throws(() => conEntorno(entorno, supabaseUrl), (e: Error) => {
    assert.match(e.message, /PRUEBAS/);
    assert.match(e.message, /PRODUCCIÓN/);
    assert.ok(!e.message.includes("abcdefgh"), "el error no repite el identificador del proyecto");
    return true;
  });
  // Con la URL del proyecto de pruebas, pasa.
  assert.equal(conEntorno({ ...entorno, NEXT_PUBLIC_SUPABASE_URL: "https://pruebasxyz.supabase.co" }, supabaseUrl), "https://pruebasxyz.supabase.co");
  // Y producción, sin declarar entorno, jamás se ve afectada.
  assert.equal(conEntorno({ ...entorno, NEXT_PUBLIC_ENTORNO: undefined }, supabaseUrl), "https://abcdefgh.supabase.co");
});

import { urlBase } from "@/lib/url";

test("en pruebas los enlaces salen por este despliegue, no por el dominio de producción que Vercel también inyecta", () => {
  const vercel = { NEXT_PUBLIC_APP_URL: undefined, VERCEL_PROJECT_PRODUCTION_URL: "studio.invifty.com", VERCEL_URL: "studio-git-rama-equipo.vercel.app" };
  assert.equal(conEntorno({ ...vercel, NEXT_PUBLIC_ENTORNO: "pruebas" }, urlBase), "https://studio-git-rama-equipo.vercel.app");
  // Producción, sin declarar entorno, sigue usando su dominio.
  assert.equal(conEntorno({ ...vercel, NEXT_PUBLIC_ENTORNO: undefined }, urlBase), "https://studio.invifty.com");
  // Si el propietario fija NEXT_PUBLIC_APP_URL, esa gana siempre.
  assert.equal(conEntorno({ ...vercel, NEXT_PUBLIC_ENTORNO: "pruebas", NEXT_PUBLIC_APP_URL: "https://pruebas.invifty.com/" }, urlBase), "https://pruebas.invifty.com");
});
