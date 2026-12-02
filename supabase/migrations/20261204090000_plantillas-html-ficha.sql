-- =====================================================================
-- FICHA DE LAS PLANTILLAS HTML Y SU PUBLICACIÓN EN EL CATÁLOGO
-- =====================================================================
--  · tipos_evento — para qué tipos de evento sirve el diseño (boda,
--    xv_anos, baby_shower…). Decide en qué parte del catálogo público sale.
--  · demo_publica — el equipo la aprobó para enseñarla al cliente en
--    /modelos. Es una decisión humana a propósito: la plantilla nace de la
--    invitación de un cliente real y puede traer sus textos; solo se publica
--    cuando alguien confirma que no hay datos de nadie.
--
-- Repetible: correrla dos veces no daña nada.
-- =====================================================================

alter table public.plantillas_html
  add column if not exists tipos_evento text[] not null default '{}',
  add column if not exists demo_publica boolean not null default false;

select 'plantillas_html.tipos_evento' as que,
       case when exists (select 1 from information_schema.columns
                         where table_schema = 'public' and table_name = 'plantillas_html'
                           and column_name = 'tipos_evento')
            then '✅ OK' else '❌ FALTA' end as estado
union all
select 'plantillas_html.demo_publica',
       case when exists (select 1 from information_schema.columns
                         where table_schema = 'public' and table_name = 'plantillas_html'
                           and column_name = 'demo_publica')
            then '✅ OK' else '❌ FALTA' end;
