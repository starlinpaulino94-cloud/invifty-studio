-- =====================================================================
-- DEMOS A AGENCIAS: EL CONTROL DE CADA DEMO QUE SE LES HACE
-- =====================================================================
-- Antes de que una agencia compre, el equipo le prepara una demo (una
-- invitación o plantilla de muestra) y se la manda. Esto es el cuaderno de
-- esas demos: a quién, qué se le mostró, cómo se la mandó, en qué quedó y
-- cuándo hay que volver a escribirle.
--
--   demos_agencia          una fila por demo, con su estado y su seguimiento.
--   demos_agencia_bitacora el historial de cada demo: cuándo se creó, cada
--                          cambio de estado y cada nota o contacto.
--
-- Una agencia que todavía no está dada de alta (un prospecto) se anota con
-- su nombre en `prospecto`; cuando exista, se liga con `agencia_id`.
-- Solo el equipo la ve y la toca (RLS). Repetible: correrla dos veces no daña nada.
-- =====================================================================

create table if not exists public.demos_agencia (
  id                 uuid primary key default gen_random_uuid(),
  agencia_id         uuid references public.agencias(id) on delete restrict,
  prospecto          text check (prospecto is null or char_length(prospecto) between 2 and 80),
  titulo             text not null check (char_length(titulo) between 2 and 120),
  tipo_evento        text check (tipo_evento is null or char_length(tipo_evento) <= 40),
  -- Qué se le mostró: una plantilla de la biblioteca, una invitación, o un enlace cualquiera.
  plantilla_html_id  uuid references public.plantillas_html(id) on delete set null,
  invitacion_id      uuid references public.invitaciones(id) on delete set null,
  enlace             text check (enlace is null or (char_length(enlace) <= 500 and enlace ~* '^https?://')),
  estado             text not null default 'preparando'
                       check (estado in ('preparando', 'enviada', 'vista', 'seguimiento', 'ganada', 'perdida')),
  canal              text check (canal is null or canal in ('whatsapp', 'correo', 'llamada', 'presencial', 'otro')),
  contacto           text check (contacto is null or char_length(contacto) <= 120),
  enviada_en         date,
  proximo_contacto   date,
  resultado          text check (resultado is null or char_length(resultado) <= 300),
  notas              text check (notas is null or char_length(notas) <= 500),
  estado_cambiado_en timestamptz not null default now(),
  creado_por         uuid,
  creado_por_email   text,
  creado_en          timestamptz not null default now(),
  actualizado_en     timestamptz not null default now(),
  constraint demos_agencia_a_quien check (agencia_id is not null or prospecto is not null)
);

create index if not exists demos_agencia_agencia_idx on public.demos_agencia (agencia_id, creado_en desc);
create index if not exists demos_agencia_estado_idx on public.demos_agencia (estado, proximo_contacto);

alter table public.demos_agencia enable row level security;

drop policy if exists "equipo acceso total demos_agencia" on public.demos_agencia;
create policy "equipo acceso total demos_agencia" on public.demos_agencia
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());

create table if not exists public.demos_agencia_bitacora (
  id               uuid primary key default gen_random_uuid(),
  demo_id          uuid not null references public.demos_agencia(id) on delete cascade,
  tipo             text not null check (tipo in ('creada', 'estado', 'nota', 'contacto')),
  estado_anterior  text,
  estado_nuevo     text,
  texto            text check (texto is null or char_length(texto) <= 500),
  por_id           uuid,
  por_email        text,
  creado_en        timestamptz not null default now()
);

create index if not exists demos_agencia_bitacora_demo_idx on public.demos_agencia_bitacora (demo_id, creado_en);

alter table public.demos_agencia_bitacora enable row level security;

drop policy if exists "equipo acceso total demos_agencia_bitacora" on public.demos_agencia_bitacora;
create policy "equipo acceso total demos_agencia_bitacora" on public.demos_agencia_bitacora
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());
