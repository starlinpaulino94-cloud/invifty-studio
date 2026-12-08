-- =====================================================================
-- ACCESO SENCILLO DEL ANFITRIÓN (usuario + PIN de 4 o 6 dígitos)
-- =====================================================================
-- En su formulario el cliente elige cómo recibir las confirmaciones de sus
-- invitados: por WhatsApp (solo su número) o en el panel de Invifty, donde
-- entra con un usuario y un PIN fácil. Esta tabla guarda ese acceso.
--
--   accesos_anfitrion   un acceso por pedido: usuario único, teléfono de contacto,
--                       el PIN solo como hash (nunca el PIN) y el control de intentos.
--   intentar_acceso_anfitrion(usuario)  cuenta el intento ANTES de comparar el PIN
--                       (atómico: cien intentos en paralelo no se saltan el tope) y
--                       bloquea tras 5 fallos seguidos, con esperas cada vez más largas
--                       (15 min, 30, 60… hasta 24 h).
--   acceso_anfitrion_correcto(usuario)  borra los intentos al entrar bien.
--
-- Solo el servidor (service_role) toca la tabla y las funciones: la tabla tiene RLS
-- sin políticas (el navegador no ve ni el hash) y a las funciones se les quita el
-- permiso a todos menos a service_role. El equipo la ve a través del panel (servidor).
-- Repetible: correrla dos veces no daña nada.
-- =====================================================================

create table if not exists public.accesos_anfitrion (
  id                 uuid primary key default gen_random_uuid(),
  pedido_id          uuid not null unique references public.pedidos(id) on delete cascade,
  usuario            text not null unique check (usuario ~ '^[a-z0-9._-]{3,24}$'),
  telefono           text not null check (telefono ~ '^[0-9]{10,15}$'),
  -- scrypt$<sal>$<hash>: nunca el PIN. Ver src/lib/acceso-anfitrion-servidor.ts.
  pin_hash           text not null,
  pin_largo          smallint not null check (pin_largo in (4, 6)),
  intentos_fallidos  integer not null default 0 check (intentos_fallidos >= 0),
  bloqueos_seguidos  integer not null default 0 check (bloqueos_seguidos >= 0),
  bloqueado_hasta    timestamptz,
  ultimo_acceso_en   timestamptz,
  creado_en          timestamptz not null default now(),
  actualizado_en     timestamptz not null default now()
);

alter table public.accesos_anfitrion enable row level security;
-- Sin políticas a propósito: ni el equipo ni nadie lo lee desde el navegador.
revoke all on public.accesos_anfitrion from anon, authenticated;

-- Cuenta un intento y dice si se puede comparar el PIN. Sin fila → no devuelve nada.
create or replace function public.intentar_acceso_anfitrion(p_usuario text)
returns table (pedido_id uuid, pin_hash text, permitido boolean, espera_min integer)
language plpgsql security definer set search_path = public as $$
declare
  a public.accesos_anfitrion%rowtype;
  n integer;
  minutos integer;
begin
  select * into a from public.accesos_anfitrion where usuario = p_usuario for update;
  if not found then return; end if;

  -- Bloqueado y todavía falta: no se compara nada.
  if a.bloqueado_hasta is not null and a.bloqueado_hasta > now() then
    return query select a.pedido_id, null::text, false,
      greatest(1, ceil(extract(epoch from (a.bloqueado_hasta - now())) / 60.0)::integer);
    return;
  end if;

  -- Este intento cuenta como fallido hasta que se demuestre lo contrario.
  -- Si el bloqueo anterior ya venció, la cuenta vuelve a empezar (pero los bloqueos seguidos siguen).
  n := case when a.bloqueado_hasta is not null then 1 else a.intentos_fallidos + 1 end;

  if n >= 5 then
    minutos := least(15 * power(2, least(a.bloqueos_seguidos, 7))::integer, 24 * 60);
    update public.accesos_anfitrion
       set intentos_fallidos = n,
           bloqueos_seguidos = a.bloqueos_seguidos + 1,
           bloqueado_hasta = now() + make_interval(mins => minutos),
           actualizado_en = now()
     where id = a.id;
  else
    update public.accesos_anfitrion
       set intentos_fallidos = n, bloqueado_hasta = null, actualizado_en = now()
     where id = a.id;
  end if;

  return query select a.pedido_id, a.pin_hash, true, 0;
end $$;

-- Entró bien: se borran los intentos y los bloqueos.
create or replace function public.acceso_anfitrion_correcto(p_usuario text) returns void
language sql security definer set search_path = public as $$
  update public.accesos_anfitrion
     set intentos_fallidos = 0, bloqueos_seguidos = 0, bloqueado_hasta = null,
         ultimo_acceso_en = now(), actualizado_en = now()
   where usuario = p_usuario;
$$;

-- El equipo desbloquea a quien se quedó sin intentos (desde el panel, que ya exige permiso).
create or replace function public.desbloquear_acceso_anfitrion(p_pedido uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare filas integer;
begin
  update public.accesos_anfitrion
     set intentos_fallidos = 0, bloqueos_seguidos = 0, bloqueado_hasta = null, actualizado_en = now()
   where pedido_id = p_pedido;
  get diagnostics filas = row_count;
  return filas > 0;
end $$;

revoke all on function public.intentar_acceso_anfitrion(text) from public, anon, authenticated;
revoke all on function public.acceso_anfitrion_correcto(text) from public, anon, authenticated;
revoke all on function public.desbloquear_acceso_anfitrion(uuid) from public, anon, authenticated;
grant execute on function public.intentar_acceso_anfitrion(text) to service_role;
grant execute on function public.acceso_anfitrion_correcto(text) to service_role;
grant execute on function public.desbloquear_acceso_anfitrion(uuid) to service_role;
