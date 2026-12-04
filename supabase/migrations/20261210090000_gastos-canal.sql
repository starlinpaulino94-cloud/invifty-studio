-- =====================================================================
-- GASTOS POR CANAL: LO QUE CUESTA TRAER CLIENTES
-- =====================================================================
-- Para saber cuánto DEJA cada canal hay que saber cuánto CUESTA: el gasto
-- de anuncios, y otros costos propios del canal. Sin esto, «ganancia por
-- canal» sería solo «ingresos por canal».
--
-- Reglas (tarjeta 0.3 del tablero):
--   · el gasto en dólares guarda la tasa de cambio usada (la del mes, a mano)
--     y su valor en pesos queda calculado: nadie lo recalcula con otra tasa;
--   · como el dinero, un gasto no se borra: se ANULA con motivo y firma;
--   · el monto es siempre positivo y el periodo no puede estar invertido;
--   · importar el mismo CSV dos veces no duplica gasto (huella única).
--
-- Se escribe desde el servidor con permiso del equipo; el equipo lo lee.
-- Repetible: correrla dos veces no daña nada.
-- =====================================================================

create table if not exists public.gastos_canal (
  id            uuid primary key default gen_random_uuid(),
  canal         text not null
                  check (canal in ('agencia', 'anuncio', 'web', 'referido', 'directo')),
  agencia_id    uuid references public.agencias(id) on delete set null,
  plataforma    text check (plataforma is null or char_length(plataforma) <= 40),
  campana       text check (campana is null or char_length(campana) <= 120),
  desde         date not null,
  hasta         date not null,
  monto         numeric(12, 2) not null check (monto > 0),
  moneda        text not null default 'DOP' check (moneda in ('DOP', 'USD')),
  -- Pesos por dólar con que se convirtió. Obligatoria si el gasto es en USD.
  tasa_cambio   numeric(10, 4) check (tasa_cambio is null or tasa_cambio > 0),
  -- El gasto en pesos, ya convertido: lo que usan los reportes.
  monto_dop     numeric(12, 2) generated always as (
                  case when moneda = 'USD' then round(monto * tasa_cambio, 2) else monto end
                ) stored,
  nota          text check (nota is null or char_length(nota) <= 300),
  -- 'manual' o 'csv'. Las filas importadas llevan huella para no duplicarse.
  fuente        text not null default 'manual' check (fuente in ('manual', 'csv')),
  huella_importacion text,
  clave_idempotencia text,
  anulado_en    timestamptz,
  anulado_por   uuid,
  motivo_anulacion text check (motivo_anulacion is null or char_length(motivo_anulacion) <= 300),
  creado_por    uuid,
  creado_en     timestamptz not null default now(),
  constraint gastos_canal_periodo check (hasta >= desde),
  constraint gastos_canal_usd_con_tasa check (moneda = 'DOP' or tasa_cambio is not null),
  constraint gastos_canal_anulacion check (anulado_en is null or motivo_anulacion is not null)
);

create unique index if not exists gastos_canal_huella_idx
  on public.gastos_canal (huella_importacion) where huella_importacion is not null;
create unique index if not exists gastos_canal_idempotencia_idx
  on public.gastos_canal (clave_idempotencia) where clave_idempotencia is not null;
create index if not exists gastos_canal_periodo_idx on public.gastos_canal (desde, hasta);
create index if not exists gastos_canal_canal_idx on public.gastos_canal (canal, desde);

alter table public.gastos_canal enable row level security;

drop policy if exists "equipo acceso total gastos_canal" on public.gastos_canal;
create policy "equipo acceso total gastos_canal" on public.gastos_canal
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());

-- =====================================================================
-- COMPROBACIÓN — las dos filas deben decir OK
-- =====================================================================

select 'tabla gastos_canal' as que,
       case when to_regclass('public.gastos_canal') is not null then '✅ OK' else '❌ FALTA' end as estado
union all
select 'índice único de importación',
       case when exists (select 1 from pg_indexes where schemaname = 'public'
                          and indexname = 'gastos_canal_huella_idx')
            then '✅ OK' else '❌ FALTA' end;
