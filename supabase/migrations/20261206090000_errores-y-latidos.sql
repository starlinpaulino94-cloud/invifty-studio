-- =====================================================================
-- MONITOREO DE ERRORES Y LATIDO DEL REPASO DIARIO
-- =====================================================================
-- 1. `errores_app`: los errores del servidor y del NAVEGADOR, agrupados. Dos
--    errores iguales no son dos filas: son una fila con `veces` más alto.
--    Así el equipo ve «este fallo ya pasó 214 veces» en vez de 214 líneas, y
--    el correo de aviso sale solo la primera vez. Del error se guarda QUÉ se
--    rompió y DÓNDE (ruta genérica, sin tokens), nunca quién lo usaba.
--
-- 2. `latidos`: la última vez que corrió una tarea programada (el repaso
--    diario de vencimientos). Si deja de latir, el panel y /api/salud lo
--    dicen: hoy nadie se entera de que el cron se paró.
--
-- Solo el servidor (clave secreta) escribe; solo el equipo lee.
-- Repetible: correrla dos veces no daña nada.
-- =====================================================================

-- ---------- 1. Errores agrupados ----------

create table if not exists public.errores_app (
  id            uuid primary key default gen_random_uuid(),
  huella        text not null unique,   -- agrupa los iguales (lib/errores.ts)
  origen        text not null check (origen in ('servidor', 'navegador')),
  ambito        text not null,          -- rsvp, cron, avisos… o «navegador»
  ruta          text not null default '',   -- genérica: /f/[id], /i/[id]
  mensaje       text not null,
  detalle       text,                   -- pila o contexto técnico, sin datos personales
  navegador     text,                   -- «iOS Safari», «Android Chrome»
  veces         integer not null default 1,
  primera_vez   timestamptz not null default now(),
  ultima_vez    timestamptz not null default now(),
  avisado_en    timestamptz,            -- último correo mandado por este error
  avisado_veces integer not null default 0,   -- cuántas veces llevaba entonces
  resuelto_en   timestamptz,
  resuelto_por  text
);

create index if not exists errores_app_abiertos_idx
  on public.errores_app (ultima_vez desc) where resuelto_en is null;
create index if not exists errores_app_recientes_idx
  on public.errores_app (primera_vez desc);

alter table public.errores_app enable row level security;

drop policy if exists "equipo acceso total errores" on public.errores_app;
create policy "equipo acceso total errores" on public.errores_app
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());

/**
 * Registra una ocurrencia, EN UNA SOLA operación atómica: dos instancias
 * que ven el mismo error a la vez suman 2, no 1.
 *  · Si ya existía, suma una vez y actualiza `ultima_vez`.
 *  · Si estaba «resuelto» y vuelve a ocurrir, se REABRE (es una regresión).
 *  · Un error NUEVO del navegador se descarta si ya hubo muchos nuevos en
 *    la última hora: es una ruta pública y un script no puede llenar la
 *    tabla inventando mensajes. Los que ya existen siguen contando.
 * Devuelve la fila resultante, o ninguna fila si se descartó.
 */
create or replace function public.registrar_error_app(
  p_huella text,
  p_origen text,
  p_ambito text,
  p_ruta text,
  p_mensaje text,
  p_detalle text,
  p_navegador text
)
returns table (
  id uuid, veces integer, avisado_en timestamptz, avisado_veces integer,
  reabierto boolean, es_nuevo boolean
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_fila public.errores_app%rowtype;
  v_existia boolean;
  v_estaba_resuelto boolean := false;
begin
  select exists (select 1 from public.errores_app e where e.huella = p_huella) into v_existia;

  if not v_existia and p_origen = 'navegador'
     and (select count(*) from public.errores_app e
           where e.origen = 'navegador' and e.primera_vez > now() - interval '1 hour') >= 60 then
    return;
  end if;

  if v_existia then
    select (e.resuelto_en is not null) into v_estaba_resuelto
      from public.errores_app e where e.huella = p_huella;
  end if;

  insert into public.errores_app as e (huella, origen, ambito, ruta, mensaje, detalle, navegador)
  values (p_huella, p_origen, p_ambito, p_ruta, p_mensaje, p_detalle, p_navegador)
  on conflict (huella) do update
    set veces = e.veces + 1,
        ultima_vez = now(),
        detalle = coalesce(e.detalle, excluded.detalle),
        -- Vuelve a ocurrir lo que se dio por resuelto: se reabre y se vuelve a avisar.
        resuelto_en = null,
        resuelto_por = null,
        avisado_en = case when e.resuelto_en is not null then null else e.avisado_en end,
        avisado_veces = case when e.resuelto_en is not null then 0 else e.avisado_veces end
  returning e.* into v_fila;

  return query select v_fila.id, v_fila.veces, v_fila.avisado_en, v_fila.avisado_veces,
                      v_estaba_resuelto, not v_existia;
end $$;

-- Nadie desde el navegador: solo el servidor con la clave secreta.
revoke all on function public.registrar_error_app(text, text, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.registrar_error_app(text, text, text, text, text, text, text)
  to service_role;

-- ---------- 2. Latidos de las tareas programadas ----------

create table if not exists public.latidos (
  nombre text primary key,          -- «vencimientos»
  ultimo timestamptz not null default now()
);

alter table public.latidos enable row level security;

drop policy if exists "equipo lee latidos" on public.latidos;
create policy "equipo lee latidos" on public.latidos
  for select to authenticated using (public.es_del_equipo());
-- Se escribe solo desde el servidor (clave secreta).

-- ---------- COMPROBACIÓN ----------

select 'errores_app' as que,
       case when exists (select 1 from information_schema.columns
                         where table_schema = 'public' and table_name = 'errores_app'
                           and column_name = 'huella')
            then '✅ OK' else '❌ FALTA' end as estado
union all
select 'registrar_error_app()',
       case when exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                         where n.nspname = 'public' and p.proname = 'registrar_error_app')
            then '✅ OK' else '❌ FALTA' end
union all
select 'latidos',
       case when exists (select 1 from information_schema.tables
                         where table_schema = 'public' and table_name = 'latidos')
            then '✅ OK' else '❌ FALTA' end;
