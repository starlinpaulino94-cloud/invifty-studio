-- =====================================================================
-- CLASIFICAR LO HISTÓRICO: CANAL DE LOS PEDIDOS QUE YA EXISTÍAN
-- =====================================================================
-- La migración 20261208090000 dejó todos los pedidos existentes en
-- `sin_clasificar`. Esta clasifica SOLO lo que se puede saber con certeza:
--
--   1. Pedido con `agencia_id`            → agencia (detalle: su código).
--   2. Pedido de un cliente que viene de un lead de la web
--      (leads.cliente_id)                  → el canal del lead (o «web»),
--      con su UTM, `lead_id` y la fecha del lead como primer contacto.
--   3. Cliente cuyo «¿Cómo nos conoció?» dice «referido»
--                                          → referido.
--
-- Lo demás queda `sin_clasificar` a propósito: «Instagram» o «Google»
-- escrito a mano no dice si fue un anuncio o una publicación normal, y
-- adivinar ensucia el reporte. Esos se corrigen en lote desde
-- /panel/canales/sin-clasificar.
--
-- REPETIBLE y SEGURA: solo toca pedidos `sin_clasificar` que nadie corrigió
-- a mano (canal_corregido_en is null). Correrla dos veces no cambia nada.
-- =====================================================================

-- Clasificar es llenar una columna nueva: NO es «un cambio al pedido». Sin esto, el disparador
-- `pedidos_tocar` pondría `actualizado_en` = hoy en cada pedido clasificado y borraría la fecha de
-- su última modificación real (lo detectó el ensayo de migración con datos, supabase/ci/ensayo-migracion.sh).
do $$ begin
  if exists (select 1 from pg_trigger where tgrelid = 'public.pedidos'::regclass and tgname = 'pedidos_tocar' and not tgisinternal) then
    alter table public.pedidos disable trigger pedidos_tocar;
  end if;
end $$;

-- 1. Agencia.
update public.pedidos p
   set canal = 'agencia',
       canal_detalle = a.codigo,
       primer_contacto_en = coalesce(p.primer_contacto_en, p.creado_en)
  from public.agencias a
 where p.agencia_id = a.id
   and p.canal = 'sin_clasificar'
   and p.canal_corregido_en is null;

-- 2. Lead de la web (el más antiguo de ese cliente).
with primer_lead as (
  select distinct on (l.cliente_id)
         l.cliente_id, l.id, l.canal, l.utm, l.creado_en
    from public.leads l
   where l.cliente_id is not null
   order by l.cliente_id, l.creado_en
)
update public.pedidos p
   set canal = case when pl.canal is null or pl.canal = 'sin_clasificar' then 'web' else pl.canal end,
       canal_detalle = coalesce(p.canal_detalle,
         case when pl.canal = 'anuncio'
              then nullif(concat_ws(' · ', pl.utm->>'source', pl.utm->>'campaign'), '') end),
       utm = case when p.utm = '{}'::jsonb then pl.utm else p.utm end,
       lead_id = coalesce(p.lead_id, pl.id),
       primer_contacto_en = coalesce(p.primer_contacto_en, pl.creado_en)
  from primer_lead pl
 where p.cliente_id = pl.cliente_id
   and p.canal = 'sin_clasificar'
   and p.canal_corregido_en is null;

-- 3. Referido, según lo que el equipo anotó en la ficha del cliente.
update public.pedidos p
   set canal = 'referido',
       primer_contacto_en = coalesce(p.primer_contacto_en, p.creado_en)
  from public.clientes c
 where p.cliente_id = c.id
   and p.canal = 'sin_clasificar'
   and p.canal_corregido_en is null
   and lower(coalesce(c.como_nos_conocio, '')) like 'referido%';

do $$ begin
  if exists (select 1 from pg_trigger where tgrelid = 'public.pedidos'::regclass and tgname = 'pedidos_tocar' and not tgisinternal) then
    alter table public.pedidos enable trigger pedidos_tocar;
  end if;
end $$;

-- =====================================================================
-- COMPROBACIÓN — cuántos pedidos quedaron en cada canal
-- =====================================================================

select canal, count(*) as pedidos,
       round(100.0 * count(*) / nullif(sum(count(*)) over (), 0), 1) as porcentaje
  from public.pedidos
 group by canal
 order by pedidos desc;
