-- =====================================================================
-- ECONOMÍA DE LA AGENCIA: PAQUETES, LIBRO DE CUPOS Y ABONOS
-- =====================================================================
-- Modelo decidido (tarjeta 0.1, 2026-12-04): CUPOS PREPAGADOS por plan.
-- La agencia compra paquetes de invitaciones a precio mayorista; cada
-- invitación que vende consume un cupo de su plan.
--
--   agencia_paquetes     lo que compró (cantidad, plan, precio unitario).
--   agencia_movimientos  EL LIBRO. Cada cambio de cupos es una fila que SOLO
--                        se agrega: compra (+), consumo (−), devolución (+),
--                        cambio de plan, ajuste, cortesía. Saldo = suma de
--                        `delta` por plan. Nada se edita ni se borra: un error
--                        se corrige con un movimiento contrario, como el dinero.
--   agencia_pagos        los abonos de la agencia a Invifty (con anulación).
--   pedidos (+)          a cuánto lo vendió ella y cuánto costó su cupo.
--
-- Las reglas que importan viven en la BASE (no solo en la pantalla):
--   · el libro no admite UPDATE ni DELETE (trigger);
--   · el saldo de un plan nunca baja de cero, salvo crédito de la agencia o
--     una autorización explícita del equipo; y se comprueba bajo candado, así
--     que dos ventas a la vez no pueden gastar el mismo último cupo;
--   · un pedido consume UN cupo como máximo y solo puede devolver lo que
--     consumió (su neto en el libro está siempre entre −1 y 0);
--   · la clave de idempotencia impide aplicar dos veces el mismo movimiento.
--
-- Los cupos no caducan (decisión 0.4). Repetible: correrla dos veces no daña nada.
-- =====================================================================

-- ---------- 1. AGENCIAS: modelo y crédito ----------

alter table public.agencias
  add column if not exists modelo text not null default 'cupos'
    check (modelo in ('cupos', 'comision', 'mixto')),
  add column if not exists comision_pct numeric(5, 2)
    check (comision_pct is null or (comision_pct >= 0 and comision_pct <= 100)),
  add column if not exists credito_permitido boolean not null default false,
  -- Cuántos cupos puede deber (saldo negativo) si el crédito está permitido.
  add column if not exists limite_credito integer not null default 0
    check (limite_credito >= 0 and limite_credito <= 10000);

-- ---------- 2. PAQUETES ----------

create table if not exists public.agencia_paquetes (
  id                uuid primary key default gen_random_uuid(),
  agencia_id        uuid not null references public.agencias(id) on delete restrict,
  plan              text not null check (plan in ('esencial', 'popular', 'premium', 'luxury')),
  cantidad          integer not null check (cantidad > 0 and cantidad <= 10000),
  precio_unitario   numeric(12, 2) not null check (precio_unitario >= 0),
  total             numeric(12, 2) generated always as (round(cantidad * precio_unitario, 2)) stored,
  -- «activo» o «anulado». Lo que la agencia ya pagó vive en agencia_pagos
  -- (abonos): la deuda es compras − abonos, no una etiqueta por paquete.
  estado            text not null default 'activo' check (estado in ('activo', 'anulado')),
  vence_en          date,
  nota              text check (nota is null or char_length(nota) <= 300),
  clave_idempotencia text,
  anulado_en        timestamptz,
  anulado_por       uuid,
  motivo_anulacion  text check (motivo_anulacion is null or char_length(motivo_anulacion) <= 300),
  creado_por        uuid,
  creado_en         timestamptz not null default now(),
  constraint agencia_paquetes_anulacion check (estado = 'activo' or (anulado_en is not null and motivo_anulacion is not null))
);

create unique index if not exists agencia_paquetes_clave_idx
  on public.agencia_paquetes (clave_idempotencia) where clave_idempotencia is not null;
create index if not exists agencia_paquetes_agencia_idx on public.agencia_paquetes (agencia_id, creado_en);

-- ---------- 3. EL LIBRO DE MOVIMIENTOS ----------

create table if not exists public.agencia_movimientos (
  id            uuid primary key default gen_random_uuid(),
  agencia_id    uuid not null references public.agencias(id) on delete restrict,
  plan          text not null check (plan in ('esencial', 'popular', 'premium', 'luxury')),
  delta         integer not null check (delta <> 0 and delta between -10000 and 10000),
  motivo        text not null check (motivo in
                  ('compra', 'consumo', 'devolucion', 'cambio_plan', 'ajuste', 'cortesia', 'anulacion_paquete')),
  nota          text check (nota is null or char_length(nota) <= 300),
  -- Referencias SIN clave foránea a propósito: una clave con «on delete set null»
  -- haría un UPDATE al borrar un pedido, y el libro no admite UPDATE.
  pedido_id     uuid,
  paquete_id    uuid,
  -- El equipo autorizó dejar el saldo en negativo (aprobar un pedido sin cupo).
  autorizado    boolean not null default false,
  clave_idempotencia text not null,
  creado_por    uuid,
  creado_en     timestamptz not null default now()
);

create unique index if not exists agencia_movimientos_clave_idx
  on public.agencia_movimientos (clave_idempotencia);
create index if not exists agencia_movimientos_saldo_idx
  on public.agencia_movimientos (agencia_id, plan);
create index if not exists agencia_movimientos_pedido_idx
  on public.agencia_movimientos (pedido_id) where pedido_id is not null;

-- El guardián del libro.
create or replace function public.agencia_movimientos_proteger()
returns trigger
language plpgsql
as $$
declare
  v_saldo integer;
  v_pedido integer;
  v_credito boolean;
  v_limite integer;
begin
  if tg_op in ('UPDATE', 'DELETE') then
    raise exception 'El libro de cupos solo se agrega: corrige con un movimiento contrario (se intentó %).', tg_op
      using errcode = 'P0001';
  end if;

  -- Un candado por agencia y plan: dos movimientos a la vez se atienden de uno en uno.
  perform pg_advisory_xact_lock(hashtextextended(new.agencia_id::text || ':' || new.plan, 0));

  select coalesce(sum(delta), 0) into v_saldo
    from public.agencia_movimientos where agencia_id = new.agencia_id and plan = new.plan;

  if v_saldo + new.delta < 0 then
    select credito_permitido, limite_credito into v_credito, v_limite
      from public.agencias where id = new.agencia_id;
    if not (new.autorizado or (coalesce(v_credito, false) and v_saldo + new.delta >= -coalesce(v_limite, 0))) then
      raise exception 'Saldo de cupos insuficiente: la agencia tiene % del plan % y el movimiento pide %.', v_saldo, new.plan, -new.delta
        using errcode = 'P0001';
    end if;
  end if;

  -- Un pedido consume un cupo como máximo y solo devuelve lo que consumió.
  if new.pedido_id is not null then
    select coalesce(sum(delta), 0) into v_pedido
      from public.agencia_movimientos where pedido_id = new.pedido_id;
    if v_pedido + new.delta < -1 or v_pedido + new.delta > 0 then
      raise exception 'Un pedido consume un cupo como máximo y solo puede devolver el que consumió (neto actual %, movimiento %).', v_pedido, new.delta
        using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists agencia_movimientos_guardian on public.agencia_movimientos;
create trigger agencia_movimientos_guardian
  before insert or update or delete on public.agencia_movimientos
  for each row execute function public.agencia_movimientos_proteger();

create or replace function public.agencia_movimientos_sin_truncate()
returns trigger language plpgsql as $$
begin
  raise exception 'El libro de cupos no se vacía.' using errcode = 'P0001';
end;
$$;

drop trigger if exists agencia_movimientos_no_truncate on public.agencia_movimientos;
create trigger agencia_movimientos_no_truncate
  before truncate on public.agencia_movimientos
  for each statement execute function public.agencia_movimientos_sin_truncate();

-- ---------- 4. ABONOS DE LA AGENCIA ----------

create table if not exists public.agencia_pagos (
  id                uuid primary key default gen_random_uuid(),
  agencia_id        uuid not null references public.agencias(id) on delete restrict,
  monto             numeric(12, 2) not null check (monto > 0),
  metodo            text check (metodo is null or char_length(metodo) <= 40),
  referencia        text check (referencia is null or char_length(referencia) <= 80),
  -- Cuándo ENTRÓ el dinero (no cuándo se anotó).
  fecha_efectiva    date,
  nota              text check (nota is null or char_length(nota) <= 300),
  clave_idempotencia text,
  anulado_en        timestamptz,
  anulado_por       uuid,
  motivo_anulacion  text check (motivo_anulacion is null or char_length(motivo_anulacion) <= 300),
  creado_por        uuid,
  creado_en         timestamptz not null default now(),
  constraint agencia_pagos_anulacion check (anulado_en is null or motivo_anulacion is not null)
);

create unique index if not exists agencia_pagos_clave_idx
  on public.agencia_pagos (clave_idempotencia) where clave_idempotencia is not null;
create index if not exists agencia_pagos_agencia_idx on public.agencia_pagos (agencia_id, creado_en);

-- ---------- 5. PEDIDOS: PRECIO DE VENTA Y COSTO DEL CUPO ----------

alter table public.pedidos
  -- Lo que ELLA cobró a su cliente: dato que la agencia declara; no afecta lo que Invifty cobra.
  add column if not exists precio_venta_agencia numeric(12, 2)
    check (precio_venta_agencia is null or precio_venta_agencia >= 0),
  -- El precio mayorista del cupo que consumió, congelado en ese momento.
  add column if not exists costo_cupo numeric(12, 2) check (costo_cupo is null or costo_cupo >= 0),
  -- De qué plan es el cupo que tiene consumido (null = no tiene ninguno).
  add column if not exists cupo_plan text check (cupo_plan is null or cupo_plan in ('esencial', 'popular', 'premium', 'luxury'));

-- ---------- 6. SEGURIDAD ----------

alter table public.agencia_paquetes enable row level security;
alter table public.agencia_movimientos enable row level security;
alter table public.agencia_pagos enable row level security;

drop policy if exists "equipo acceso total agencia_paquetes" on public.agencia_paquetes;
create policy "equipo acceso total agencia_paquetes" on public.agencia_paquetes
  for all to authenticated using (public.es_del_equipo()) with check (public.es_del_equipo());

drop policy if exists "equipo acceso total agencia_pagos" on public.agencia_pagos;
create policy "equipo acceso total agencia_pagos" on public.agencia_pagos
  for all to authenticated using (public.es_del_equipo()) with check (public.es_del_equipo());

-- El libro: el equipo lee y agrega. No hay política de UPDATE ni DELETE (y el trigger las bloquea igual).
drop policy if exists "equipo lee agencia_movimientos" on public.agencia_movimientos;
create policy "equipo lee agencia_movimientos" on public.agencia_movimientos
  for select to authenticated using (public.es_del_equipo());
drop policy if exists "equipo agrega agencia_movimientos" on public.agencia_movimientos;
create policy "equipo agrega agencia_movimientos" on public.agencia_movimientos
  for insert to authenticated with check (public.es_del_equipo());

-- =====================================================================
-- COMPROBACIÓN — todas las filas deben decir OK
-- =====================================================================

select 'tablas del libro de cupos' as que,
       case when to_regclass('public.agencia_paquetes') is not null
             and to_regclass('public.agencia_movimientos') is not null
             and to_regclass('public.agencia_pagos') is not null then '✅ OK' else '❌ FALTA' end as estado
union all
select 'agencias: modelo y crédito',
       case when (select count(*) from information_schema.columns
                   where table_schema = 'public' and table_name = 'agencias'
                     and column_name in ('modelo', 'comision_pct', 'credito_permitido', 'limite_credito')) = 4
            then '✅ OK' else '❌ FALTA' end
union all
select 'pedidos: precio de venta, costo y plan del cupo',
       case when (select count(*) from information_schema.columns
                   where table_schema = 'public' and table_name = 'pedidos'
                     and column_name in ('precio_venta_agencia', 'costo_cupo', 'cupo_plan')) = 3
            then '✅ OK' else '❌ FALTA' end
union all
select 'el libro está protegido (trigger)',
       case when exists (select 1 from pg_trigger where tgname = 'agencia_movimientos_guardian' and not tgisinternal)
            then '✅ OK' else '❌ FALTA' end;
