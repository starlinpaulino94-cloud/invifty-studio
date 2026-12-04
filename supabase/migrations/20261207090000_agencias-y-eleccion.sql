-- =====================================================================
-- AGENCIAS, ELECCIÓN DE PLANTILLA Y NOVEDADES DEL PANEL
-- =====================================================================
-- 1. `agencias` — quienes comparten el espacio de plantillas con sus
--    clientes. Cada una tiene un CÓDIGO que viaja en el enlace
--    (/modelos?ag=<codigo>), y así cada pedido sabe de dónde vino.
--
-- 2. `pedidos` gana tres columnas:
--      agencia_id        — la agencia por cuyo enlace llegó el cliente.
--      origen            — 'equipo' (lo creó el equipo en el panel) o
--                          'catalogo' (el cliente eligió una plantilla solo).
--      plantilla_elegida — qué plantilla escogió (id de una del sistema o
--                          id de una plantilla HTML aprobada).
--      clave_eleccion    — evita que un doble clic cree dos pedidos.
--
-- 3. `novedades` — el timbre del panel. Cada cosa que pasa y merece
--    atención (un cliente eligió, llenó el formulario, reportó un pago…)
--    queda aquí, tenga o no tenga el correo de avisos configurado: el
--    correo es un canal más, no el único registro.
--
-- Repetible: correrla dos veces no daña nada.
-- =====================================================================

-- ---------- 1. AGENCIAS ----------

create table if not exists public.agencias (
  id         uuid primary key default gen_random_uuid(),
  nombre     text not null check (char_length(nombre) between 2 and 80),
  -- Va en el enlace: minúsculas, números y guiones. Única.
  codigo     text not null unique check (codigo ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  contacto   text check (contacto is null or char_length(contacto) <= 120),
  notas      text check (notas is null or char_length(notas) <= 500),
  activa     boolean not null default true,
  creado_en  timestamptz not null default now()
);

alter table public.agencias enable row level security;

drop policy if exists "equipo acceso total agencias" on public.agencias;
create policy "equipo acceso total agencias" on public.agencias
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());

-- ---------- 2. PEDIDOS: ORIGEN Y ELECCIÓN ----------

alter table public.pedidos
  add column if not exists agencia_id uuid references public.agencias(id) on delete set null,
  add column if not exists origen text not null default 'equipo',
  add column if not exists plantilla_elegida text,
  add column if not exists clave_eleccion text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'pedidos_origen_check' and conrelid = 'public.pedidos'::regclass
  ) then
    alter table public.pedidos
      add constraint pedidos_origen_check check (origen in ('equipo', 'catalogo'));
  end if;
end $$;

create index if not exists pedidos_agencia_idx on public.pedidos (agencia_id) where agencia_id is not null;
create unique index if not exists pedidos_clave_eleccion_idx
  on public.pedidos (clave_eleccion) where clave_eleccion is not null;

-- ---------- 3. NOVEDADES ----------

create table if not exists public.novedades (
  id          uuid primary key default gen_random_uuid(),
  tipo        text not null,                 -- plantilla_elegida / formulario_completado / …
  titulo      text not null,
  detalle     text,
  -- Ruta del panel a la que lleva (/panel/pedidos/<id>).
  ruta        text,
  creado_en   timestamptz not null default now(),
  -- Quién la marcó como vista y cuándo; null = pendiente de ver.
  vista_en    timestamptz,
  vista_por   uuid
);

create index if not exists novedades_pendientes_idx on public.novedades (creado_en desc) where vista_en is null;
create index if not exists novedades_recientes_idx on public.novedades (creado_en desc);

alter table public.novedades enable row level security;

-- El equipo las lee y las marca como vistas; se crean solo desde el
-- servidor (clave secreta), igual que los avisos.
drop policy if exists "equipo lee novedades" on public.novedades;
create policy "equipo lee novedades" on public.novedades
  for select to authenticated using (public.es_del_equipo());

drop policy if exists "equipo marca novedades" on public.novedades;
create policy "equipo marca novedades" on public.novedades
  for update to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());

-- =====================================================================
-- COMPROBACIÓN — las cuatro filas deben decir OK
-- =====================================================================

select 'tabla agencias' as que,
       case when to_regclass('public.agencias') is not null then '✅ OK' else '❌ FALTA' end as estado
union all
select 'tabla novedades',
       case when to_regclass('public.novedades') is not null then '✅ OK' else '❌ FALTA' end
union all
select 'pedidos.agencia_id / origen / plantilla_elegida / clave_eleccion',
       case when (select count(*) from information_schema.columns
                   where table_schema = 'public' and table_name = 'pedidos'
                     and column_name in ('agencia_id', 'origen', 'plantilla_elegida', 'clave_eleccion')) = 4
            then '✅ OK' else '❌ FALTA' end
union all
select 'índice único de clave_eleccion',
       case when exists (select 1 from pg_indexes where schemaname = 'public'
                          and indexname = 'pedidos_clave_eleccion_idx')
            then '✅ OK' else '❌ FALTA' end;
