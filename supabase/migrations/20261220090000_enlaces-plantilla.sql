-- =====================================================================
-- ENLACES PRIVADOS PARA ENVIAR UNA PLANTILLA
-- =====================================================================
-- Para que alguien VEA el diseño de una plantilla hasta ahora había que
-- publicarla en el catálogo público (/modelos), donde la ve cualquiera. Esto
-- permite mandarla en privado: un enlace por destinatario, con nombre
-- («Eventos Soleil»), que se puede revocar y que cuenta cuántas veces lo
-- abrieron y cuándo fue la última.
--
--   plantilla_enlaces   un enlace por fila: token secreto, para quién es,
--                       agencia (opcional), tipo de evento de la muestra,
--                       revocación y contador de aperturas.
--   registrar_vista_enlace(token)  suma una apertura. SOLO la puede llamar el
--                       servidor (service_role): lo que se cuenta lo decide el
--                       servidor, nunca el navegador ni una agencia.
--
-- El token es el permiso: quien lo tiene ve ese diseño con datos de ejemplo,
-- nada más. Solo el equipo (RLS) crea, ve y revoca los enlaces.
-- Repetible: correrla dos veces no daña nada.
-- =====================================================================

create table if not exists public.plantilla_enlaces (
  id                uuid primary key default gen_random_uuid(),
  plantilla_id      uuid not null references public.plantillas_html(id) on delete cascade,
  -- 32 caracteres url-safe (24 bytes al azar). Única: es lo que identifica el enlace.
  token             text not null unique check (token ~ '^[A-Za-z0-9_-]{32}$'),
  etiqueta          text not null check (char_length(etiqueta) between 2 and 80),
  agencia_id        uuid references public.agencias(id) on delete set null,
  evento            text check (evento is null or char_length(evento) <= 40),
  creado_por        uuid,
  creado_por_email  text,
  creado_en         timestamptz not null default now(),
  revocado_en       timestamptz,
  vistas            integer not null default 0 check (vistas >= 0),
  primera_vista_en  timestamptz,
  ultima_vista_en   timestamptz
);

create index if not exists plantilla_enlaces_plantilla_idx on public.plantilla_enlaces (plantilla_id, creado_en desc);

alter table public.plantilla_enlaces enable row level security;

drop policy if exists "equipo acceso total plantilla_enlaces" on public.plantilla_enlaces;
create policy "equipo acceso total plantilla_enlaces" on public.plantilla_enlaces
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());

-- Suma una apertura a un enlace vigente. Devuelve false si el enlace no existe o está revocado.
create or replace function public.registrar_vista_enlace(p_token text) returns boolean
language plpgsql security definer set search_path = public as $$
declare filas integer;
begin
  update public.plantilla_enlaces
     set vistas = vistas + 1,
         primera_vista_en = coalesce(primera_vista_en, now()),
         ultima_vista_en = now()
   where token = p_token and revocado_en is null;
  get diagnostics filas = row_count;
  return filas > 0;
end $$;

revoke all on function public.registrar_vista_enlace(text) from public, anon, authenticated;
grant execute on function public.registrar_vista_enlace(text) to service_role;
