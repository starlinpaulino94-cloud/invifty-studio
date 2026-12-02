import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { PREFIJO_TELEFONO_PRUEBA, enlacesDePrueba, sqlDatosDePrueba } from "@/lib/datos-de-prueba";
import { ORDEN_TIPOS_EVENTO } from "@/lib/planes";

/**
 * LOS DATOS DE PRUEBA
 * ====================
 * El entorno de pruebas se llena con datos INVENTADOS, nunca con una copia de
 * producción. Aquí se prueba que el SQL no se quede viejo respecto al código,
 * que no lleve nada que parezca un cliente real, y que se niegue a correr
 * donde los hay.
 */

const sql = sqlDatosDePrueba();

test("el archivo commiteado es exactamente lo que genera el código: si cambia un formulario o una invitación, regenera con «npm run datos-de-prueba»", () => {
  const commiteado = readFileSync(new URL("../supabase/datos-de-prueba.sql", import.meta.url), "utf8");
  assert.equal(commiteado, sql);
});

test("hay un caso por cada tipo de evento: si se añade uno nuevo, esta prueba recuerda sembrarlo", () => {
  const sembrados = enlacesDePrueba().map((e) => e.tipo);
  assert.equal(new Set(sembrados).size, ORDEN_TIPOS_EVENTO.length);
  for (const tipo of ORDEN_TIPOS_EVENTO) {
    assert.ok(sql.includes(`'${tipo}'`), `falta el tipo «${tipo}» en los datos de prueba`);
  }
});

test("se niega a correr si la base ya tiene clientes que no son de prueba, y lo hace ANTES de insertar nada", () => {
  const candado = sql.indexOf("raise exception");
  const primerInsert = sql.indexOf("insert into");
  assert.ok(candado > 0 && candado < primerInsert, "el candado debe ir antes de cualquier insert");
  assert.match(sql, new RegExp(`telefono not like '${PREFIJO_TELEFONO_PRUEBA}%'`));
});

test("todos los teléfonos y correos son de mentira", () => {
  const telefonos = [...sql.matchAll(/'(\d{10,12})'/g)].map((m) => m[1]!);
  assert.ok(telefonos.length >= 10);
  for (const t of telefonos) assert.ok(t.startsWith(PREFIJO_TELEFONO_PRUEBA), `${t} no es un teléfono de prueba`);
  for (const correo of sql.match(/[\w.+-]+@[\w.-]+\.\w+/g) ?? []) assert.match(correo, /@ejemplo\.test$/, correo);
});

test("es repetible: cada insert lleva su «on conflict do nothing» y los ids son fijos", () => {
  const inserts = sql.match(/^insert into /gm)?.length ?? 0;
  const conflictos = sql.match(/on conflict \(id\) do nothing;/g)?.length ?? 0;
  assert.ok(inserts >= 10);
  assert.equal(conflictos, inserts, "un insert sin on conflict rompería la segunda corrida");
  assert.equal(sqlDatosDePrueba(), sql, "generarlo dos veces da lo mismo");
  assert.ok(!/gen_random_uuid|random\(\)/.test(sql), "nada aleatorio");
});

test("las fechas son relativas a hoy: ningún evento queda en el pasado", () => {
  assert.ok(!sql.includes("2099-12-31") || sql.includes("(current_date + 150)::text"), "las fechas centinela se reemplazan");
  assert.ok(sql.includes("current_date + 150"));
});

test("los enlaces de prueba apuntan a los tokens que el SQL crea", () => {
  for (const e of enlacesDePrueba()) {
    assert.ok(sql.includes(e.formulario.replace("/f/", "")), e.formulario);
    if (e.invitacion) assert.ok(sql.includes(e.invitacion.replace("/i/", "")), e.invitacion);
  }
  assert.ok(enlacesDePrueba().some((e) => e.invitacion === null), "hay pedidos sin invitación (formulario por llenar)");
  assert.ok(enlacesDePrueba().some((e) => e.invitacion !== null), "y con invitación");
});
