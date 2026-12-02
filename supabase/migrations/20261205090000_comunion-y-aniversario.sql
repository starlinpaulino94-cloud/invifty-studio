-- =====================================================================
-- DOS TIPOS DE EVENTO NUEVOS: PRIMERA COMUNIÓN Y ANIVERSARIO
-- =====================================================================
-- Cada tipo de evento tiene su propio formulario. Se suman la primera
-- comunión y el aniversario a los ocho que ya había. Hay que ampliar la
-- lista que acepta `pedidos.tipo_evento`: sin esto, crear un pedido de
-- comunión o de aniversario falla en la base.
--
-- Repetible: correrla dos veces no daña nada. Los pedidos que ya existen
-- no se tocan.
-- =====================================================================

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
    'boda', 'xv_anos', 'cumpleanos', 'baby_shower', 'bautizo', 'comunion',
    'aniversario', 'graduacion', 'empresarial', 'otro'
  ));

-- ---------- COMPROBACIÓN ----------

select 'tipos de evento (10)' as que,
       case when (select pg_get_constraintdef(oid) from pg_constraint
                   where conname = 'pedidos_tipo_evento_check'
                     and conrelid = 'public.pedidos'::regclass) like '%comunion%'
             and (select pg_get_constraintdef(oid) from pg_constraint
                   where conname = 'pedidos_tipo_evento_check'
                     and conrelid = 'public.pedidos'::regclass) like '%aniversario%'
            then '✅ OK' else '❌ FALTA' end as estado;
