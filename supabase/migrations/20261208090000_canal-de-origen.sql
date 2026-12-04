-- =====================================================================
-- CANAL DE ORIGEN: DE DÓNDE VIENE CADA CLIENTE
-- =====================================================================
-- Hasta ahora el origen de un cliente era texto libre («¿Cómo nos
-- conoció?») y, para el catálogo, `agencia_id`. Esta migración le da al
-- pedido un CANAL de verdad, para poder medir cada uno:
--
--   agencia · anuncio · web · referido · directo · sin_clasificar
--
-- Reglas (tablero de Trello, tarjeta «2 · Canales y reglas de atribución»):
--   · primer contacto gana: el canal es el del PRIMER enlace que abrió el
--     cliente y vale 30 días;
--   · `canal` ≠ `origen`: `origen` dice QUIÉN creó el pedido (equipo o
--     catálogo); `canal` dice DE DÓNDE vino el cliente;
--   · todo pedido que ya existe queda `sin_clasificar`: aquí no se inventa
--     nada. La clasificación de lo histórico es una migración aparte.
--
-- pedidos:
--   canal, canal_detalle (agencia / plataforma / quién refirió), utm,
--   lead_id (de qué lead de la web salió), primer_contacto_en, y la firma
--   de quien CORRIGIÓ el canal a mano (cuándo, quién, por qué).
-- leads:
--   agencia_id y canal, para que la web los envíe y el pedido los herede.
--
-- Repetible: correrla dos veces no daña nada.
-- =====================================================================

-- ---------- 1. PEDIDOS ----------

alter table public.pedidos
  add column if not exists canal text not null default 'sin_clasificar'
    check (canal in ('agencia', 'anuncio', 'web', 'referido', 'directo', 'sin_clasificar')),
  add column if not exists canal_detalle text
    check (canal_detalle is null or char_length(canal_detalle) <= 120),
  add column if not exists utm jsonb not null default '{}'::jsonb,
  add column if not exists lead_id uuid references public.leads(id) on delete set null,
  add column if not exists primer_contacto_en timestamptz,
  add column if not exists canal_corregido_en timestamptz,
  add column if not exists canal_corregido_por uuid,
  add column if not exists canal_corregido_motivo text
    check (canal_corregido_motivo is null or char_length(canal_corregido_motivo) <= 300);

create index if not exists pedidos_canal_idx on public.pedidos (canal, creado_en desc);
create index if not exists pedidos_agencia_fecha_idx
  on public.pedidos (agencia_id, creado_en desc) where agencia_id is not null;
create index if not exists pedidos_lead_idx on public.pedidos (lead_id) where lead_id is not null;

-- ---------- 2. LEADS ----------

alter table public.leads
  add column if not exists agencia_id uuid references public.agencias(id) on delete set null,
  add column if not exists canal text
    check (canal is null or canal in ('agencia', 'anuncio', 'web', 'referido', 'directo', 'sin_clasificar'));

-- =====================================================================
-- COMPROBACIÓN — las tres filas deben decir OK
-- =====================================================================

select 'pedidos: canal, detalle, utm, lead, primer contacto y corrección' as que,
       case when (select count(*) from information_schema.columns
                   where table_schema = 'public' and table_name = 'pedidos'
                     and column_name in ('canal', 'canal_detalle', 'utm', 'lead_id',
                                         'primer_contacto_en', 'canal_corregido_en',
                                         'canal_corregido_por', 'canal_corregido_motivo')) = 8
            then '✅ OK' else '❌ FALTA' end as estado
union all
select 'leads: agencia_id y canal',
       case when (select count(*) from information_schema.columns
                   where table_schema = 'public' and table_name = 'leads'
                     and column_name in ('agencia_id', 'canal')) = 2
            then '✅ OK' else '❌ FALTA' end
union all
select 'índice de canal en pedidos',
       case when exists (select 1 from pg_indexes where schemaname = 'public'
                          and indexname = 'pedidos_canal_idx')
            then '✅ OK' else '❌ FALTA' end;
