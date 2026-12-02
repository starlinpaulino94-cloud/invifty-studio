-- =====================================================================
-- BIBLIOTECA DE PLANTILLAS HTML
-- =====================================================================
-- Una invitación de código propio convertida en plantilla editable
-- (colores, textos, imágenes… ver src/lib/plantilla-html.ts) se puede
-- guardar aquí y usar para otros pedidos.
--
--  · codigo_html — el HTML CON los marcadores de campo ({{C_1}}, {{T_2}}…).
--  · campos      — la definición de cada campo (tipo, etiqueta, valor original).
--  · valores     — los valores que tenía al guardarla (lo cambiado).
--
-- Los archivos que la plantilla lleva alojados ({{MEDIO_…}}) viven en el
-- bucket fotos-pedidos, en plantillas/<id>/, NO en la carpeta de un pedido:
-- si se borra el pedido de origen, la plantilla sigue entera.
--
-- Es de la operación de Invifty: solo el equipo la ve. Ni el cliente del
-- portal ni nadie sin sesión (sin política = sin acceso).
--
-- Repetible: correrla dos veces no daña nada.
-- =====================================================================

create table if not exists public.plantillas_html (
  id               uuid primary key default gen_random_uuid(),
  nombre           text not null
                   check (char_length(btrim(nombre)) between 2 and 80),
  descripcion      text
                   check (descripcion is null or char_length(descripcion) <= 300),
  codigo_html      text not null,
  campos           jsonb not null,
  valores          jsonb not null default '{}'::jsonb,
  creada_por       uuid,
  creada_por_email text,
  creado_en        timestamptz not null default now(),
  actualizado_en   timestamptz not null default now()
);

create index if not exists plantillas_html_creado_idx
  on public.plantillas_html (creado_en desc);

-- ---------- RLS ----------

alter table public.plantillas_html enable row level security;

drop policy if exists "equipo acceso total plantillas_html" on public.plantillas_html;
create policy "equipo acceso total plantillas_html" on public.plantillas_html
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());

-- ---------- COMPROBACIÓN ----------

select 'tabla plantillas_html' as que,
       case when exists (select 1 from information_schema.tables
                         where table_schema = 'public' and table_name = 'plantillas_html')
            then '✅ OK' else '❌ FALTA' end as estado
union all
select 'RLS encendido',
       case when coalesce((select relrowsecurity from pg_class
                           where oid = to_regclass('public.plantillas_html')), false)
            then '✅ OK' else '❌ APAGADO' end
union all
select 'política del equipo (1)',
       case when (select count(*) from pg_policies
                  where schemaname = 'public' and tablename = 'plantillas_html') = 1
            then '✅ OK' else '❌ FALTA' end;
