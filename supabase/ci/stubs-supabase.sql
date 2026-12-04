-- =====================================================================
-- LO MÍNIMO DE SUPABASE, PARA PROBAR EL ESQUEMA EN UN POSTGRES CUALQUIERA
-- =====================================================================
-- El esquema de Studio usa piezas que Supabase ya trae (los roles anon,
-- authenticated y service_role; el esquema `auth` con `auth.users` y
-- `auth.uid()`; el esquema `storage`). En un PostgreSQL normal no existen.
-- Este archivo las imita, solo lo necesario, para que el CI pueda aplicar
-- `schema.sql` y todas las migraciones en una base limpia y comprobar que
-- encajan. NO se usa nunca en Supabase: ahí ya existen.
-- =====================================================================

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;

create schema if not exists auth;
create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  encrypted_password text,
  created_at timestamptz default now()
);
create table if not exists auth.identities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  provider text default 'email'
);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;

create schema if not exists storage;
create table if not exists storage.buckets (
  id text primary key, name text, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]
);
create table if not exists storage.objects (
  id uuid default gen_random_uuid(), bucket_id text, name text, owner uuid
);
alter table storage.objects enable row level security;

-- Supabase da por defecto permisos amplios a anon, authenticated y service_role sobre
-- todo lo que se crea en `public` (el RLS es lo que decide qué filas se ven). Se imita
-- aquí para que las pruebas de seguridad se parezcan a la realidad: sin esto, un
-- «permission denied» escondería una política mal escrita.
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
