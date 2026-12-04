-- =====================================================================
-- PORTAL DE LA AGENCIA — CUENTAS, ACCESO Y VISTAS ACOTADAS (Fase 6)
-- =====================================================================
-- Misma idea que el portal de clientes (20260814090000), con UNA diferencia
-- que importa: a la agencia NO se le da ninguna política sobre las tablas
-- base (pedidos, clientes, pagos, formularios…). Lo único que puede leer son
-- VISTAS con las columnas que decidió la tarjeta 0.5 («la agencia ve lo
-- mínimo útil»):
--
--   ve    nombre del cliente, tipo y fecha del evento, plan, estado, el enlace
--         de la invitación, su precio de venta, el costo de su cupo, y su libro
--         de cupos, paquetes y abonos;
--   NO ve respuestas del formulario, fotos, invitados, pagos del cliente a
--         Invifty, notas internas, teléfono o correo del cliente, ni nada de
--         otra agencia.
--
-- Así, aunque alguien le hablara directo a la API con el token de la agencia,
-- la base no tiene nada más que entregarle: las columnas prohibidas no están
-- en ningún objeto que pueda leer. Las vistas se ejecutan con los permisos de
-- su dueño y filtran por mi_agencia_id() (el usuario firmado), así que cada
-- agencia solo ve lo suyo y una agencia suspendida no ve NADA.
--
--   cuentas_agencia   una por agencia: nace 'pendiente' con un token de un
--                     solo uso que vence; la agencia elige SU contraseña.
--   miembros_agencia  quién entra a la cuenta (hoy el propietario; los
--                     colaboradores —tarjeta 6.11— entrarán aquí sin cambiar
--                     ninguna política).
--
-- La v1 es de SOLO LECTURA: toda acción (pedir más cupos) pasa por acciones de
-- servidor que validan. Repetible: correrla dos veces no daña nada.
-- =====================================================================

-- ---------- 1. CUENTAS Y MIEMBROS ----------

create table if not exists public.cuentas_agencia (
  id                uuid primary key default gen_random_uuid(),
  agencia_id        uuid not null unique references public.agencias(id) on delete cascade,
  -- Se llena al activar; si el usuario de auth se borrara, la cuenta queda
  -- desvinculada pero el historial comercial no desaparece.
  usuario_id        uuid unique references auth.users(id) on delete set null,
  email             text not null check (char_length(email) between 5 and 200),
  estado            text not null default 'pendiente'
                    check (estado in ('pendiente', 'activa', 'suspendida')),
  token_activacion  text unique,
  activacion_expira timestamptz,
  creado_por_email  text,
  creado_en         timestamptz not null default now(),
  actualizado_en    timestamptz not null default now()
);

drop trigger if exists cuentas_agencia_tocar on public.cuentas_agencia;
create trigger cuentas_agencia_tocar before update on public.cuentas_agencia
  for each row execute function public.tocar_actualizado_en();

create table if not exists public.miembros_agencia (
  id         uuid primary key default gen_random_uuid(),
  cuenta_id  uuid not null references public.cuentas_agencia(id) on delete cascade,
  usuario_id uuid not null references auth.users(id) on delete cascade,
  rol        text not null default 'propietario' check (rol in ('propietario', 'colaborador')),
  -- Permisos finos del colaborador (tarjeta 6.11); el propietario los ignora.
  permisos   jsonb not null default '{}'::jsonb,
  email      text,
  creado_en  timestamptz not null default now()
);

create unique index if not exists miembros_agencia_unicos_idx on public.miembros_agencia (cuenta_id, usuario_id);
create index if not exists miembros_agencia_usuario_idx on public.miembros_agencia (usuario_id);

-- ---------- 2. PERTENENCIA ----------

-- ¿De qué agencia es el usuario firmado? null si no es de ninguna, si su
-- cuenta no está activa o si la agencia está en pausa: todo cerrado, sin borrar nada.
create or replace function public.mi_agencia_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select c.agencia_id
  from public.cuentas_agencia c
  join public.miembros_agencia m on m.cuenta_id = c.id
  join public.agencias a on a.id = c.agencia_id
  where m.usuario_id = auth.uid()
    and c.estado = 'activa'
    and a.activa = true
  limit 1;
$$;

revoke all on function public.mi_agencia_id() from public, anon;
grant execute on function public.mi_agencia_id() to authenticated;

-- ---------- 3. RLS: SOLO sus dos filas de acceso ----------

alter table public.cuentas_agencia enable row level security;
alter table public.miembros_agencia enable row level security;

drop policy if exists "equipo acceso total cuentas_agencia" on public.cuentas_agencia;
create policy "equipo acceso total cuentas_agencia" on public.cuentas_agencia
  for all to authenticated using (public.es_del_equipo()) with check (public.es_del_equipo());

-- La agencia ve SU cuenta (aunque esté suspendida: para poder decírselo).
drop policy if exists "agencia ve su cuenta" on public.cuentas_agencia;
create policy "agencia ve su cuenta" on public.cuentas_agencia
  for select to authenticated
  using (exists (
    select 1 from public.miembros_agencia m
    where m.cuenta_id = cuentas_agencia.id and m.usuario_id = (select auth.uid())
  ));

drop policy if exists "equipo acceso total miembros_agencia" on public.miembros_agencia;
create policy "equipo acceso total miembros_agencia" on public.miembros_agencia
  for all to authenticated using (public.es_del_equipo()) with check (public.es_del_equipo());

drop policy if exists "miembro de agencia ve su fila" on public.miembros_agencia;
create policy "miembro de agencia ve su fila" on public.miembros_agencia
  for select to authenticated using (usuario_id = (select auth.uid()));

-- ---------- 4. LAS VISTAS ACOTADAS (lo único que la agencia lee) ----------
-- security_barrier: el filtro por agencia se aplica ANTES que cualquier otra
-- condición que la persona agregue a su consulta (no se puede «colar» una
-- función para espiar filas de otra agencia).

create or replace view public.v_mi_agencia with (security_barrier = true) as
  select a.id, a.nombre, a.codigo, a.modelo, a.comision_pct, a.credito_permitido, a.limite_credito
  from public.agencias a
  where a.id = public.mi_agencia_id();

create or replace view public.v_pedidos_agencia with (security_barrier = true) as
  select p.id, c.nombre as cliente_nombre, p.tipo_evento, p.fecha_evento, p.plan, p.estado, p.creado_en,
         p.precio_venta_agencia, p.costo_cupo, p.cupo_plan,
         i.slug as invitacion_slug, i.estado as invitacion_estado, i.publicada_en
  from public.pedidos p
  join public.clientes c on c.id = p.cliente_id
  left join lateral (
    select ii.slug, ii.estado, ii.publicada_en
    from public.invitaciones ii where ii.pedido_id = p.id order by ii.creado_en desc limit 1
  ) i on true
  where p.agencia_id = public.mi_agencia_id();

-- El libro de la agencia SIN las notas (a veces llevan el motivo interno de una autorización).
create or replace view public.v_cupos_agencia with (security_barrier = true) as
  select m.id, m.plan, m.delta, m.motivo, m.pedido_id, c.nombre as cliente_nombre, m.creado_en
  from public.agencia_movimientos m
  left join public.pedidos p on p.id = m.pedido_id
  left join public.clientes c on c.id = p.cliente_id
  where m.agencia_id = public.mi_agencia_id();

create or replace view public.v_paquetes_agencia with (security_barrier = true) as
  select k.id, k.plan, k.cantidad, k.precio_unitario, k.total, k.estado, k.creado_en
  from public.agencia_paquetes k
  where k.agencia_id = public.mi_agencia_id();

create or replace view public.v_abonos_agencia with (security_barrier = true) as
  select a.id, a.monto, a.metodo, a.referencia, a.fecha_efectiva, a.creado_en, (a.anulado_en is not null) as anulado
  from public.agencia_pagos a
  where a.agencia_id = public.mi_agencia_id();

-- La línea de tiempo de cada pedido: solo QUÉ estado y CUÁNDO (sin el motivo ni quién lo cambió).
create or replace view public.v_historial_agencia with (security_barrier = true) as
  select h.entidad_id as pedido_id, h.estado_nuevo, h.creado_en
  from public.historial_estados h
  join public.pedidos p on p.id = h.entidad_id
  where h.entidad = 'pedido' and p.agencia_id = public.mi_agencia_id();

-- Supabase da permisos amplios por defecto a lo que se crea en public: se
-- cierra todo y se abre SOLO la lectura a las personas con sesión.
revoke all on public.v_mi_agencia, public.v_pedidos_agencia, public.v_cupos_agencia,
              public.v_paquetes_agencia, public.v_abonos_agencia, public.v_historial_agencia from public, anon, authenticated;
grant select on public.v_mi_agencia, public.v_pedidos_agencia, public.v_cupos_agencia,
                public.v_paquetes_agencia, public.v_abonos_agencia, public.v_historial_agencia to authenticated;

-- =====================================================================
-- COMPROBACIÓN — todas las filas deben decir OK
-- =====================================================================

select 'tablas del portal de agencia' as que,
       case when to_regclass('public.cuentas_agencia') is not null
             and to_regclass('public.miembros_agencia') is not null then '✅ OK' else '❌ FALTA' end as estado
union all
select 'función mi_agencia_id',
       case when exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                         where n.nspname = 'public' and p.proname = 'mi_agencia_id')
            then '✅ OK' else '❌ FALTA' end
union all
select 'las 6 vistas acotadas',
       case when (select count(*) from pg_views where schemaname = 'public'
                   and viewname in ('v_mi_agencia', 'v_pedidos_agencia', 'v_cupos_agencia', 'v_paquetes_agencia', 'v_abonos_agencia', 'v_historial_agencia')) = 6
            then '✅ OK' else '❌ FALTA' end
union all
select 'las vistas están cerradas a anon',
       case when not exists (select 1 from information_schema.role_table_grants
                              where table_schema = 'public' and table_name like 'v\_%agencia' and grantee in ('anon', 'public'))
            then '✅ OK' else '❌ ABIERTA' end;
