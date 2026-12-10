import { respuestasDemo } from "@/config/modelos";
import { derivarDatosInvitacion } from "@/lib/invitacion";
import { snapshotDeContrato } from "@/lib/capacidades";
import { ORDEN_TIPOS_EVENTO, TIPOS_EVENTO, CATALOGO, PLANES } from "@/lib/planes";
import type { EstadoPedido, Plan, TipoEvento } from "@/lib/tipos";

/**
 * LOS DATOS DE PRUEBA DEL ENTORNO DE PRUEBAS
 * ===========================================
 * Un entorno de pruebas vacío no sirve para probar nada: hace falta un
 * cliente, un pedido, un formulario por llenar, una invitación por revisar.
 * Esto genera el SQL que los crea, y SIEMPRE son datos inventados: nunca una
 * copia de producción, porque esa base tiene los nombres y los teléfonos de
 * clientes de verdad y un entorno de pruebas no es el sitio para ellos.
 *
 * Sale de las mismas respuestas de ejemplo del catálogo público (/modelos) y
 * pasa por el mismo `derivarDatosInvitacion` que usa el sistema de verdad: si
 * un formulario o una invitación cambian, estos datos se regeneran con
 * `npm run datos-de-prueba`, y una prueba falla si se olvida hacerlo.
 *
 * El SQL generado:
 *  · se NIEGA a correr si la base ya tiene algún cliente que no sea de
 *    prueba (los teléfonos de prueba empiezan por 180955501): pegarlo por
 *    error en producción no hace nada;
 *  · es repetible (ids fijos, `on conflict do nothing`);
 *  · pone las fechas relativas a HOY, para que los eventos siempre estén por
 *    delante y los contadores se vean vivos.
 */

/** Los teléfonos de prueba (1809 555 01xx) son de la numeración reservada para ficción. */
export const PREFIJO_TELEFONO_PRUEBA = "180955501";

/** Fechas centinela: el SQL las reemplaza por «hoy + N días». */
const CENTINELA_EVENTO = "2099-12-31";
const CENTINELA_LIMITE = "2099-12-01";
const DIAS_AL_EVENTO = 150;
const DIAS_AL_LIMITE = 120;

interface Caso {
  tipo: TipoEvento;
  plan: Plan;
  estado: EstadoPedido;
  nombre: string;
}

/** Un caso por tipo de evento, con planes y estados variados para ver todo el tablero. */
const CASOS: Caso[] = [
  { tipo: "boda", plan: "premium", estado: "activa", nombre: "Cliente de Prueba Boda" },
  { tipo: "aniversario", plan: "popular", estado: "entregada", nombre: "Cliente de Prueba Aniversario" },
  { tipo: "xv_anos", plan: "premium", estado: "revision_cliente", nombre: "Cliente de Prueba XV" },
  { tipo: "cumpleanos", plan: "popular", estado: "en_diseno", nombre: "Cliente de Prueba Cumpleaños" },
  { tipo: "baby_shower", plan: "esencial", estado: "formulario_completado", nombre: "Cliente de Prueba Baby Shower" },
  { tipo: "bautizo", plan: "popular", estado: "formulario_enviado", nombre: "Cliente de Prueba Bautizo" },
  { tipo: "comunion", plan: "esencial", estado: "nuevo", nombre: "Cliente de Prueba Comunión" },
  { tipo: "graduacion", plan: "premium", estado: "formulario_completado", nombre: "Cliente de Prueba Graduación" },
  { tipo: "empresarial", plan: "luxury", estado: "en_diseno", nombre: "Cliente de Prueba Empresa" },
  { tipo: "otro", plan: "esencial", estado: "vencida", nombre: "Cliente de Prueba Otro" },
];

const CON_INVITACION: EstadoPedido[] = ["en_diseno", "revision_cliente", "entregada", "activa", "vencida"];
const PUBLICADAS: EstadoPedido[] = ["entregada", "activa", "vencida"];
const CON_FORMULARIO_COMPLETO: EstadoPedido[] = ["formulario_completado", "en_diseno", "revision_cliente", "entregada", "activa", "vencida"];

/** Un UUID fijo y legible: el mismo cada vez, para que el SQL sea repetible. */
function uuid(clase: "a" | "b" | "c" | "d" | "f", n: number): string {
  return `${clase.repeat(8)}-0000-4000-8000-${String(n).padStart(12, "0")}`;
}

/** Un literal de texto SQL: comillas dobladas, y nada más. */
function lit(valor: string): string {
  return `'${valor.replace(/'/g, "''")}'`;
}

function json(valor: unknown): string {
  return lit(JSON.stringify(valor));
}

/**
 * Un JSON con las fechas centinela reemplazadas, EN SQL, por hoy + N días.
 * Se hace en el SQL (y no aquí) para que cada vez que se corra los eventos
 * queden por delante.
 */
function jsonConFechas(valor: unknown): string {
  return (
    `replace(replace(${json(valor)}, '${CENTINELA_EVENTO}', (current_date + ${DIAS_AL_EVENTO})::text), ` +
    `'${CENTINELA_LIMITE}', (current_date + ${DIAS_AL_LIMITE})::text)::jsonb`
  );
}

function slugDe(tipo: TipoEvento): string {
  return `prueba-${tipo.replace(/_/g, "-")}`;
}

export function sqlDatosDePrueba(): string {
  // Las respuestas de ejemplo se calculan de modo que el evento caiga en el centinela.
  const hoyFicticio = new Date(Date.parse(`${CENTINELA_EVENTO}T12:00:00Z`) - DIAS_AL_EVENTO * 86_400_000);
  const congelado = new Date("2026-12-01T12:00:00Z");

  const partes: string[] = [];
  partes.push(`-- =====================================================================
-- DATOS DE PRUEBA PARA EL ENTORNO DE PRUEBAS (staging)
-- =====================================================================
-- GENERADO por \`npm run datos-de-prueba\` (scripts/generar-datos-de-prueba.mts).
-- No lo edites a mano: cámbialo en src/lib/datos-de-prueba.ts y regenéralo.
--
-- Son clientes, pedidos, formularios e invitaciones INVENTADOS, uno por cada
-- tipo de evento, con planes y estados variados, para que el panel, los
-- formularios y las invitaciones se puedan probar sin tocar nada real.
--
-- Pégalo en el SQL Editor del proyecto de PRUEBAS. Es repetible. Y se NIEGA a
-- correr si la base ya tiene algún cliente que no sea de prueba: si lo pegas
-- por error en producción, no hace nada.
-- =====================================================================

do $$
begin
  if exists (select 1 from public.clientes where telefono not like '${PREFIJO_TELEFONO_PRUEBA}%') then
    raise exception 'Esta base ya tiene clientes que NO son de prueba. Los datos de prueba solo van en una base de PRUEBAS, nunca en producción.';
  end if;
end $$;
`);

  CASOS.forEach((c, i) => {
    const n = i + 1;
    const clienteId = uuid("c", n);
    const pedidoId = uuid("d", n);
    const formularioId = uuid("f", n);
    const invitacionId = uuid("a", n);
    const telefono = `${PREFIJO_TELEFONO_PRUEBA}${String(10 + i).padStart(2, "0")}`;
    const slug = slugDe(c.tipo);
    const nombreTipo = TIPOS_EVENTO[c.tipo];

    const respuestas = respuestasDemo(c.tipo, hoyFicticio);
    const contrato = JSON.parse(JSON.stringify(snapshotDeContrato(c.plan, congelado)));
    const entregado = PUBLICADAS.includes(c.estado);
    const completo = CON_FORMULARIO_COMPLETO.includes(c.estado);

    partes.push(`-- ${n}. ${nombreTipo} · plan ${CATALOGO[c.plan].nombre} · pedido «${c.estado}»`);
    partes.push(
      `insert into public.clientes (id, nombre, telefono, email, como_nos_conocio) values (` +
        `'${clienteId}', ${lit(c.nombre)}, '${telefono}', ${lit(`prueba${n}@ejemplo.test`)}, 'Datos de prueba') on conflict (id) do nothing;`
    );
    partes.push(
      `insert into public.pedidos (id, cliente_id, tipo_evento, plan, estado, precio, fecha_evento, capacidades_contratadas, notas` +
        `${entregado ? ", url_entregada, fecha_entrega, fecha_vencimiento" : ""}) values (` +
        `'${pedidoId}', '${clienteId}', '${c.tipo}', '${c.plan}', '${c.estado}', ${PLANES[c.plan].precioDOP}, ` +
        `current_date + ${DIAS_AL_EVENTO}, ${json(contrato)}::jsonb, 'Pedido de prueba: no es un cliente real.'` +
        (entregado
          ? `, ${lit(`https://studio.ejemplo.test/i/${slug}`)}, current_date - 10, ` +
            (c.estado === "vencida" ? "current_date - 2" : "current_date + 150")
          : "") +
        `) on conflict (id) do nothing;`
    );
    partes.push(
      `insert into public.formularios (id, pedido_id, token, estado, respuestas, fecha_completado) values (` +
        `'${formularioId}', '${pedidoId}', ${lit(`prueba-formulario-${c.tipo.replace(/_/g, "-")}`)}, ` +
        `'${completo ? "completado" : "pendiente"}', ` +
        `${completo ? jsonConFechas(respuestas) : "'{}'::jsonb"}, ${completo ? "now() - interval '1 day'" : "null"}) on conflict (id) do nothing;`
    );

    if (CON_INVITACION.includes(c.estado)) {
      const { datos, plantilla } = derivarDatosInvitacion(c.tipo, respuestas, `${PREFIJO_TELEFONO_PRUEBA}${String(10 + i).padStart(2, "0")}`, null, {
        plan: c.plan,
        capacidades_contratadas: contrato,
        cortesias: [],
      });
      const publicada = PUBLICADAS.includes(c.estado);
      partes.push(
        `insert into public.invitaciones (id, pedido_id, slug, plantilla, datos, estado, token_lista${publicada ? ", publicada_en" : ""}) values (` +
          `'${invitacionId}', '${pedidoId}', ${lit(slug)}, ${lit(plantilla)}, ${jsonConFechas(datos)}, ` +
          `'${publicada ? "publicada" : "borrador"}', ${lit(`prueba-lista-${c.tipo.replace(/_/g, "-")}`)}` +
          `${publicada ? ", now() - interval '10 days'" : ""}) on conflict (id) do nothing;`
      );
    }
    partes.push("");
  });

  // Hogares de la boda, para probar la lista de invitados, las mesas y la puerta.
  partes.push("-- Hogares de la boda de prueba");
  [["Familia Pérez", 4], ["Familia Rodríguez", 2], ["Amigos de la universidad", 6]].forEach(([nombre, cupo], i) => {
    partes.push(
      `insert into public.hogares (id, invitacion_id, nombre, cupo, token) values (` +
        `'${uuid("b", i + 1)}', '${uuid("a", 1)}', ${lit(String(nombre))}, ${cupo}, ${lit(`prueba-hogar-${i + 1}`)}) on conflict (id) do nothing;`
    );
  });

  partes.push(`
-- ---------- COMPROBACIÓN ----------
select 'clientes de prueba' as que, count(*)::text || ' de 10' as hay,
       case when count(*) = 10 then '✅ OK' else '❌ revisa' end as estado
  from public.clientes where telefono like '${PREFIJO_TELEFONO_PRUEBA}%'
union all
select 'pedidos de prueba', count(*)::text || ' de 10', case when count(*) = 10 then '✅ OK' else '❌ revisa' end
  from public.pedidos where notas like 'Pedido de prueba%'
union all
select 'invitaciones de prueba', count(*)::text || ' de ${CASOS.filter((c) => CON_INVITACION.includes(c.estado)).length}', case when count(*) = ${CASOS.filter((c) => CON_INVITACION.includes(c.estado)).length} then '✅ OK' else '❌ revisa' end
  from public.invitaciones where slug like 'prueba-%';
`);
  return partes.join("\n");
}

/** Los enlaces de prueba, para la documentación y para quien prueba. */
export function enlacesDePrueba(): { tipo: string; plan: string; estado: string; formulario: string; invitacion: string | null }[] {
  return CASOS.map((c) => ({
    tipo: TIPOS_EVENTO[c.tipo],
    plan: CATALOGO[c.plan].nombre,
    estado: c.estado,
    formulario: `/f/prueba-formulario-${c.tipo.replace(/_/g, "-")}`,
    invitacion: CON_INVITACION.includes(c.estado) ? `/i/${slugDe(c.tipo)}` : null,
  }));
}

export { ORDEN_TIPOS_EVENTO };
