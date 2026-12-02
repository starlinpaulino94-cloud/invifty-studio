-- =====================================================================
-- TIPOS DE EVENTO NUEVOS Y CORTESÍAS
-- =====================================================================
-- 1. Cada tipo de evento tiene su propio formulario. Se suman XV años,
--    baby shower, bautizo y graduación a boda, cumpleaños, empresarial y
--    otro. Hay que ampliar la lista que acepta `pedidos.tipo_evento`: sin
--    esto, crear un pedido de XV años falla en la base.
--
-- 2. Cortesías: una sección que el plan del cliente NO incluye y se le
--    habilitó aparte, regalada o cobrada. Vive en `pedidos.cortesias`
--    (lista JSON: sección, origen, monto, nota, quién y cuándo) y NO toca
--    el contrato congelado (`capacidades_contratadas`): cambiar lo que se
--    vendió sigue siendo cambiar de plan.
--
-- Repetible: correrla dos veces no daña nada.
-- =====================================================================

-- ---------- 1. Tipos de evento ----------
-- El nombre de la restricción depende de cómo se creó la tabla: se busca
-- la que mira `tipo_evento` y se reemplaza, en vez de adivinarla.

do $$
declare
  c record;
begin
  for c in
    select conname
      from pg_constraint
     where conrelid = 'public.pedidos'::regclass
       and contype = 'c'
       and pg_get_constraintdef(oid) like '%tipo_evento%'
  loop
    execute format('alter table public.pedidos drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.pedidos
  add constraint pedidos_tipo_evento_check
  check (tipo_evento in (
    'boda', 'xv_anos', 'cumpleanos', 'baby_shower', 'bautizo', 'graduacion',
    'empresarial', 'otro'
  ));

-- ---------- 2. Cortesías ----------

alter table public.pedidos
  add column if not exists cortesias jsonb not null default '[]'::jsonb;

-- ---------- COMPROBACIÓN ----------

select 'tipos de evento (8)' as que,
       case when (select pg_get_constraintdef(oid) from pg_constraint
                   where conname = 'pedidos_tipo_evento_check'
                     and conrelid = 'public.pedidos'::regclass) like '%xv_anos%'
             and (select pg_get_constraintdef(oid) from pg_constraint
                   where conname = 'pedidos_tipo_evento_check'
                     and conrelid = 'public.pedidos'::regclass) like '%graduacion%'
            then '✅ OK' else '❌ FALTA' end as estado
union all
select 'pedidos.cortesias',
       case when exists (select 1 from information_schema.columns
                         where table_schema = 'public' and table_name = 'pedidos'
                           and column_name = 'cortesias')
            then '✅ OK' else '❌ FALTA' end;
