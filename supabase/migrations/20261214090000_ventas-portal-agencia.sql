-- =====================================================================
-- VENTAS DESDE EL PORTAL DE LA AGENCIA (Fase 7)
-- =====================================================================
-- La v1 del portal era de solo lectura. Aquí la agencia empieza a ACTUAR, pero
-- sin darle nunca escritura directa en la base: toda acción pasa por una acción
-- de servidor que primero comprueba quién es (mi_agencia_id()) y valida. Por eso
-- esta migración no agrega ninguna política de escritura para agencias.
--
--   pedidos.origen            ahora admite 'portal_agencia' (venta registrada por la agencia).
--   solicitudes_cupos         «Solicitar más cupos»: la agencia pide, el equipo aprueba
--                             (se convierte en paquete) o rechaza con motivo. Una solicitud
--                             pendiente por agencia y plan.
--   precios_venta_historial   cada cambio del precio al que vendió la agencia: quién, cuándo,
--                             de cuánto a cuánto. Solo se agrega.
--   cuentas_agencia.avisos    qué correos quiere recibir la agencia (los apaga una a una).
--   v_solicitudes_agencia     lo que la agencia ve de sus solicitudes (con el motivo de un rechazo).
--
-- Repetible: correrla dos veces no daña nada.
-- =====================================================================

-- ---------- 1. ORIGEN DEL PEDIDO ----------

alter table public.pedidos drop constraint if exists pedidos_origen_check;
alter table public.pedidos
  add constraint pedidos_origen_check check (origen in ('equipo', 'catalogo', 'portal_agencia'));

-- ---------- 2. SOLICITUDES DE CUPOS ----------

create table if not exists public.solicitudes_cupos (
  id              uuid primary key default gen_random_uuid(),
  agencia_id      uuid not null references public.agencias(id) on delete restrict,
  plan            text not null check (plan in ('esencial', 'popular', 'premium', 'luxury')),
  cantidad        integer not null check (cantidad > 0 and cantidad <= 10000),
  nota            text check (nota is null or char_length(nota) <= 200),
  estado          text not null default 'pendiente' check (estado in ('pendiente', 'aprobada', 'rechazada')),
  motivo_rechazo  text check (motivo_rechazo is null or char_length(motivo_rechazo) <= 300),
  -- El paquete que se creó al aprobarla (sin clave foránea: el libro de cupos no se toca por aquí).
  paquete_id      uuid,
  creado_por      uuid,
  creado_en       timestamptz not null default now(),
  resuelta_en     timestamptz,
  resuelta_por    uuid,
  constraint solicitudes_cupos_rechazo check (estado <> 'rechazada' or (motivo_rechazo is not null and resuelta_en is not null)),
  constraint solicitudes_cupos_resuelta check (estado = 'pendiente' or resuelta_en is not null)
);

-- Una sola solicitud pendiente por agencia y plan: el botón no sirve para llenar la bandeja del equipo.
create unique index if not exists solicitudes_cupos_pendiente_idx
  on public.solicitudes_cupos (agencia_id, plan) where estado = 'pendiente';
create index if not exists solicitudes_cupos_agencia_idx on public.solicitudes_cupos (agencia_id, creado_en desc);

alter table public.solicitudes_cupos enable row level security;
drop policy if exists "equipo acceso total solicitudes_cupos" on public.solicitudes_cupos;
create policy "equipo acceso total solicitudes_cupos" on public.solicitudes_cupos
  for all to authenticated using (public.es_del_equipo()) with check (public.es_del_equipo());

-- ---------- 3. HISTORIAL DEL PRECIO DE VENTA ----------

create table if not exists public.precios_venta_historial (
  id                 uuid primary key default gen_random_uuid(),
  pedido_id          uuid not null references public.pedidos(id) on delete cascade,
  agencia_id         uuid references public.agencias(id) on delete set null,
  precio_anterior    numeric(12, 2),
  precio_nuevo       numeric(12, 2),
  origen             text not null check (origen in ('agencia', 'equipo')),
  cambiado_por       uuid,
  cambiado_por_email text,
  creado_en          timestamptz not null default now()
);

create index if not exists precios_venta_historial_pedido_idx on public.precios_venta_historial (pedido_id, creado_en);

alter table public.precios_venta_historial enable row level security;
drop policy if exists "equipo lee precios_venta_historial" on public.precios_venta_historial;
create policy "equipo lee precios_venta_historial" on public.precios_venta_historial
  for select to authenticated using (public.es_del_equipo());
drop policy if exists "equipo agrega precios_venta_historial" on public.precios_venta_historial;
create policy "equipo agrega precios_venta_historial" on public.precios_venta_historial
  for insert to authenticated with check (public.es_del_equipo());

-- Un historial que se puede reescribir no es un historial.
create or replace function public.precios_venta_historial_proteger()
returns trigger language plpgsql as $$
begin
  raise exception 'El historial de precios de venta solo se agrega.' using errcode = 'P0001';
end;
$$;
drop trigger if exists precios_venta_historial_guardian on public.precios_venta_historial;
create trigger precios_venta_historial_guardian
  before update or delete on public.precios_venta_historial
  for each row execute function public.precios_venta_historial_proteger();

-- ---------- 4. PREFERENCIAS DE AVISOS DE LA AGENCIA ----------

alter table public.cuentas_agencia
  add column if not exists avisos jsonb not null default '{}'::jsonb;

-- ---------- 5. LA VISTA DE SOLICITUDES ----------

create or replace view public.v_solicitudes_agencia with (security_barrier = true) as
  select s.id, s.plan, s.cantidad, s.estado, s.motivo_rechazo, s.creado_en, s.resuelta_en
  from public.solicitudes_cupos s
  where s.agencia_id = public.mi_agencia_id();

revoke all on public.v_solicitudes_agencia from public, anon, authenticated;
grant select on public.v_solicitudes_agencia to authenticated;

-- =====================================================================
-- COMPROBACIÓN — todas las filas deben decir OK
-- =====================================================================

select 'pedidos.origen admite portal_agencia' as que,
       case when exists (select 1 from pg_constraint where conname = 'pedidos_origen_check'
                          and pg_get_constraintdef(oid) like '%portal_agencia%') then '✅ OK' else '❌ FALTA' end as estado
union all
select 'tablas de solicitudes e historial de precios',
       case when to_regclass('public.solicitudes_cupos') is not null
             and to_regclass('public.precios_venta_historial') is not null then '✅ OK' else '❌ FALTA' end
union all
select 'cuentas_agencia.avisos',
       case when exists (select 1 from information_schema.columns where table_schema = 'public'
                          and table_name = 'cuentas_agencia' and column_name = 'avisos') then '✅ OK' else '❌ FALTA' end
union all
select 'vista v_solicitudes_agencia cerrada a anon',
       case when to_regclass('public.v_solicitudes_agencia') is not null
             and not exists (select 1 from information_schema.role_table_grants
                              where table_schema = 'public' and table_name = 'v_solicitudes_agencia' and grantee in ('anon', 'public'))
            then '✅ OK' else '❌ FALTA' end;
