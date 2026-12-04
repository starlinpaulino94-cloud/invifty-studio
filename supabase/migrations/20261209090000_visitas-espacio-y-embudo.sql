-- =====================================================================
-- VISITAS DEL ESPACIO DE PLANTILLAS, EMBUDO POR CANAL Y SU PURGA
-- =====================================================================
-- Para saber cuántas personas ven el espacio de plantillas, cuántas ven una
-- plantilla y cuántas eligen, POR CANAL Y POR AGENCIA. Es el principio del
-- embudo; el final (pedidos, pagos, entregas) ya vive en `pedidos` y `pagos`.
--
-- 1. `visitas_espacio` — un evento por dispositivo, día, tipo y plantilla.
--    PRIVACIDAD: ni IP, ni cookie de seguimiento, ni teléfono. Solo una
--    huella (hash que cambia cada día, con sal secreta del servidor): no se
--    puede seguir a nadie de un día para otro.
--    Se escribe solo desde el servidor (clave secreta); el equipo la lee.
--
-- 2. `embudo_canales(desde, hasta)` — el embudo por canal y agencia en un
--    periodo: visitas → vieron plantilla → eligieron (tabla de visitas) y
--    pedidos → pagados → formulario completado → entregados (pedidos/pagos).
--    Corre con los permisos de quien la llama: solo el equipo ve algo.
--
-- 3. `visitas_espacio_resumen` + `purgar_visitas_espacio()` — las visitas
--    crudas se guardan 13 meses; antes de borrarlas se resumen por día,
--    canal y agencia, y el resumen se queda.
--
-- Repetible: correrla dos veces no daña nada.
-- =====================================================================

-- ---------- 1. VISITAS ----------

create table if not exists public.visitas_espacio (
  id          uuid primary key default gen_random_uuid(),
  evento      text not null check (evento in ('vista_espacio', 'vista_plantilla', 'eleccion')),
  canal       text not null default 'directo'
                check (canal in ('agencia', 'anuncio', 'web', 'referido', 'directo', 'sin_clasificar')),
  agencia_id  uuid references public.agencias(id) on delete set null,
  utm         jsonb not null default '{}'::jsonb,
  plantilla   text check (plantilla is null or char_length(plantilla) <= 60),
  tipo_evento text check (tipo_evento is null or char_length(tipo_evento) <= 40),
  -- Hash diario del dispositivo (sin IP ni datos personales).
  huella      text not null check (char_length(huella) between 16 and 64),
  dia         date not null,
  creado_en   timestamptz not null default now()
);

-- Una fila por dispositivo, día, tipo de evento y plantilla: por mucho que
-- alguien recargue, la tabla no se infla.
create unique index if not exists visitas_espacio_unicas_idx
  on public.visitas_espacio (evento, huella, dia, (coalesce(plantilla, '')));
create index if not exists visitas_espacio_canal_idx on public.visitas_espacio (canal, creado_en desc);
create index if not exists visitas_espacio_agencia_idx
  on public.visitas_espacio (agencia_id, creado_en desc) where agencia_id is not null;

alter table public.visitas_espacio enable row level security;

drop policy if exists "equipo lee visitas del espacio" on public.visitas_espacio;
create policy "equipo lee visitas del espacio" on public.visitas_espacio
  for select to authenticated using (public.es_del_equipo());
-- Sin política de escritura: solo el servidor (clave secreta) inserta.

-- ---------- 2. EL EMBUDO ----------

create or replace function public.embudo_canales(p_desde timestamptz, p_hasta timestamptz)
returns table (
  canal       text,
  agencia_id  uuid,
  visitas     bigint,
  plantillas  bigint,
  elecciones  bigint,
  pedidos     bigint,
  pagados     bigint,
  formularios bigint,
  entregados  bigint
)
language sql
stable
security invoker
set search_path = public
as $$
  with visitantes as (
    select v.canal, v.agencia_id, v.huella, v.dia,
           bool_or(v.evento = 'vista_plantilla') as vio_plantilla,
           bool_or(v.evento = 'eleccion')        as eligio
      from public.visitas_espacio v
     where v.creado_en >= p_desde and v.creado_en < p_hasta
     group by v.canal, v.agencia_id, v.huella, v.dia
  ),
  rastreadas as (
    select vi.canal, vi.agencia_id,
           count(*)                               as visitas,
           count(*) filter (where vi.vio_plantilla) as plantillas,
           count(*) filter (where vi.eligio)        as elecciones
      from visitantes vi
     group by vi.canal, vi.agencia_id
  ),
  ventas as (
    select p.canal, p.agencia_id,
           count(*) as pedidos,
           -- «Pagó»: tiene dinero neto en caja, o ya se entregó (se entregó = se cobró o se acordó).
           count(*) filter (where coalesce(c.neto, 0) > 0
                              or p.estado in ('entregada', 'activa', 'vencida')) as pagados,
           count(*) filter (where p.estado in ('formulario_completado', 'en_diseno', 'revision_cliente',
                                               'entregada', 'activa', 'vencida')) as formularios,
           count(*) filter (where p.estado in ('entregada', 'activa', 'vencida')) as entregados
      from public.pedidos p
      left join lateral (
        select sum(case when g.tipo = 'reembolso' then -g.monto else g.monto end) as neto
          from public.pagos g
         where g.pedido_id = p.id and g.anulado_en is null
      ) c on true
     where p.creado_en >= p_desde and p.creado_en < p_hasta
       and p.estado <> 'cancelado'
     group by p.canal, p.agencia_id
  )
  select coalesce(r.canal, v.canal),
         coalesce(r.agencia_id, v.agencia_id),
         coalesce(r.visitas, 0), coalesce(r.plantillas, 0), coalesce(r.elecciones, 0),
         coalesce(v.pedidos, 0), coalesce(v.pagados, 0), coalesce(v.formularios, 0), coalesce(v.entregados, 0)
    from rastreadas r
    full join ventas v
      on r.canal = v.canal and r.agencia_id is not distinct from v.agencia_id;
$$;

revoke all on function public.embudo_canales(timestamptz, timestamptz) from public, anon;
grant execute on function public.embudo_canales(timestamptz, timestamptz) to authenticated, service_role;

-- ---------- 3. RETENCIÓN: RESUMEN Y PURGA ----------

create table if not exists public.visitas_espacio_resumen (
  dia         date not null,
  canal       text not null,
  agencia_id  uuid references public.agencias(id) on delete set null,
  evento      text not null,
  total       integer not null check (total >= 0)
);

create unique index if not exists visitas_espacio_resumen_unica_idx
  on public.visitas_espacio_resumen (dia, canal, (coalesce(agencia_id, '00000000-0000-0000-0000-000000000000'::uuid)), evento);

alter table public.visitas_espacio_resumen enable row level security;

drop policy if exists "equipo lee resumen de visitas" on public.visitas_espacio_resumen;
create policy "equipo lee resumen de visitas" on public.visitas_espacio_resumen
  for select to authenticated using (public.es_del_equipo());

-- Resume y borra las visitas crudas más viejas que p_meses (13 por defecto).
-- Todo en una sola sentencia: lo que se borra es EXACTAMENTE lo que se resume.
-- Solo toca `visitas_espacio`: jamás pedidos ni pagos.
create or replace function public.purgar_visitas_espacio(p_meses integer default 13)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_corte   timestamptz := now() - make_interval(months => greatest(p_meses, 1));
  v_borradas integer;
begin
  with borradas as (
    delete from public.visitas_espacio
     where creado_en < v_corte
    returning dia, canal, agencia_id, evento
  ),
  resumen as (
    select dia, canal, agencia_id, evento, count(*)::integer as n
      from borradas group by 1, 2, 3, 4
  ),
  guardadas as (
    insert into public.visitas_espacio_resumen (dia, canal, agencia_id, evento, total)
    select dia, canal, agencia_id, evento, n from resumen
    on conflict (dia, canal, (coalesce(agencia_id, '00000000-0000-0000-0000-000000000000'::uuid)), evento)
    do update set total = public.visitas_espacio_resumen.total + excluded.total
    returning 1
  )
  select count(*)::integer into v_borradas from borradas;
  return coalesce(v_borradas, 0);
end;
$$;

revoke all on function public.purgar_visitas_espacio(integer) from public, anon, authenticated;
grant execute on function public.purgar_visitas_espacio(integer) to service_role;

-- =====================================================================
-- COMPROBACIÓN — las cuatro filas deben decir OK
-- =====================================================================

select 'tabla visitas_espacio' as que,
       case when to_regclass('public.visitas_espacio') is not null then '✅ OK' else '❌ FALTA' end as estado
union all
select 'tabla visitas_espacio_resumen',
       case when to_regclass('public.visitas_espacio_resumen') is not null then '✅ OK' else '❌ FALTA' end
union all
select 'función embudo_canales',
       case when to_regprocedure('public.embudo_canales(timestamptz, timestamptz)') is not null then '✅ OK' else '❌ FALTA' end
union all
select 'función purgar_visitas_espacio',
       case when to_regprocedure('public.purgar_visitas_espacio(integer)') is not null then '✅ OK' else '❌ FALTA' end;
