-- =====================================================================
-- INVITADOS Y MESAS: el cliente lleva la lista de participantes y sus mesas
-- =====================================================================
-- Hasta ahora «A quién invitaste» eran solo nombres y las mesas solo recibían HOGARES. Para que el
-- cliente controle su evento desde el celular:
--
--  · invitados.personas  — cuántas personas representa esa fila (Familia Pérez ×4). Reserva sillas
--                          mientras no confirme; al confirmar manda lo que confirmó.
--  · invitados.telefono, nota, grupo — para recordarle por WhatsApp, anotar («sin gluten») y agrupar
--                          («Familia de la novia»).
--  · invitados.mesa_id   — mesa de un invitado SUELTO. Si pertenece a un hogar, se sienta con su hogar
--                          (hogares.mesa_id): la mesa del hogar manda.
--  · mesas.numero        — «Mesa 1, Mesa 2…»: número único por invitación (el nombre queda libre:
--                          «Mesa de los novios»). Las mesas que ya existían se numeran por orden de creación.
--
-- Borrar una mesa deja a sus invitados «sin mesa» (set null), nunca los borra. Repetible.
-- =====================================================================

alter table public.mesas
  add column if not exists numero integer check (numero between 1 and 999);

-- Numerar las existentes, por orden de creación, sin chocar con alguna ya numerada.
update public.mesas m
   set numero = r.n + coalesce((select max(x.numero) from public.mesas x where x.invitacion_id = m.invitacion_id), 0)
  from (
    select id, row_number() over (partition by invitacion_id order by creado_en, id) as n
      from public.mesas where numero is null
  ) r
 where m.id = r.id and m.numero is null;

create unique index if not exists mesas_numero_idx
  on public.mesas (invitacion_id, numero) where numero is not null;

alter table public.invitados
  add column if not exists personas integer not null default 1 check (personas between 1 and 20),
  add column if not exists telefono text check (telefono is null or char_length(telefono) <= 30),
  add column if not exists nota     text check (nota is null or char_length(nota) <= 200),
  add column if not exists grupo    text check (grupo is null or char_length(grupo) <= 40),
  add column if not exists mesa_id  uuid references public.mesas(id) on delete set null;

create index if not exists invitados_mesa_idx on public.invitados (mesa_id) where mesa_id is not null;

-- ---------- COMPROBACIÓN ----------

select 'invitados: personas, telefono, nota, grupo, mesa_id' as que,
       case when (select count(*) from information_schema.columns
                  where table_schema = 'public' and table_name = 'invitados'
                    and column_name in ('personas', 'telefono', 'nota', 'grupo', 'mesa_id')) = 5
            then '✅ OK' else '❌ FALTAN' end as estado
union all
select 'mesas.numero',
       case when exists (select 1 from information_schema.columns
                         where table_schema = 'public' and table_name = 'mesas' and column_name = 'numero')
            then '✅ OK' else '❌ FALTA' end
union all
select 'todas las mesas tienen número',
       case when not exists (select 1 from public.mesas where numero is null)
            then '✅ OK' else '❌ HAY MESAS SIN NÚMERO' end;
