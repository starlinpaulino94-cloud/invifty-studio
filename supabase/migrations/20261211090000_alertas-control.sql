-- =====================================================================
-- ALERTAS DE CONTROL: AVISAR UNA VEZ POR CAUSA
-- =====================================================================
-- El repaso diario vigila cosas que no deben pasar desapercibidas: pedidos
-- sin canal, una agencia que se enfrió, un canal que gasta más y no trae
-- clientes. Si avisara todos los días mientras la causa siga ahí, el equipo
-- dejaría de leerlo. Esta tabla recuerda QUÉ causas están activas:
--
--   · una alerta se dispara cuando su causa PASA de inactiva a activa;
--   · mientras siga activa no se repite (aunque se haya marcado como vista);
--   · cuando la causa desaparece se anota como resuelta, y si REAPARECE,
--     vuelve a avisar.
--
-- También guarda, con clave `resumen:<lunes>`, qué semanas ya tuvieron su
-- resumen por correo (para que el repaso no lo mande dos veces).
-- Se escribe solo desde el servidor (clave secreta); el equipo la lee.
-- Repetible: correrla dos veces no daña nada.
-- =====================================================================

create table if not exists public.alertas_control (
  clave         text primary key check (char_length(clave) between 1 and 160),
  activa        boolean not null default true,
  disparada_en  timestamptz not null default now(),
  resuelta_en   timestamptz,
  detalle       text check (detalle is null or char_length(detalle) <= 600)
);

create index if not exists alertas_control_activas_idx on public.alertas_control (activa, disparada_en desc);

alter table public.alertas_control enable row level security;

drop policy if exists "equipo lee alertas_control" on public.alertas_control;
create policy "equipo lee alertas_control" on public.alertas_control
  for select to authenticated using (public.es_del_equipo());

-- =====================================================================
-- COMPROBACIÓN — la fila debe decir OK
-- =====================================================================

select 'tabla alertas_control' as que,
       case when to_regclass('public.alertas_control') is not null then '✅ OK' else '❌ FALTA' end as estado;
