-- ============================================================
-- INVIFTY STUDIO — Esquema de base de datos (Supabase / Postgres)
-- Ejecutar completo en: Supabase Dashboard → SQL Editor → New query
-- ============================================================

-- ---------- CLIENTES ----------
create table public.clientes (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null,
  telefono    text not null,            -- WhatsApp, ej: 18092693214
  email       text,
  como_nos_conocio text,                -- instagram / referido / google / otro
  creado_en   timestamptz not null default now()
);

create unique index clientes_telefono_idx on public.clientes (telefono);

-- ---------- PEDIDOS ----------
create table public.pedidos (
  id            uuid primary key default gen_random_uuid(),
  cliente_id    uuid not null references public.clientes(id) on delete cascade,
  tipo_evento   text not null check (tipo_evento in ('boda','xv_anos','cumpleanos','baby_shower','bautizo','comunion','aniversario','graduacion','empresarial','otro')),
  plan          text not null check (plan in ('esencial','popular','premium','luxury')),
  extras        text[] not null default '{}',   -- ej: {bilingue, dominio_propio, galeria_post_evento, urgente_24h}
  fecha_evento  date,
  estado        text not null default 'nuevo' check (estado in (
                  'nuevo','formulario_enviado','formulario_completado',
                  'en_diseno','revision_cliente','entregada','activa','vencida','cancelado')),
  precio        numeric(10,2) not null default 0,   -- precio acordado (DOP)
  url_entregada text,                                -- URL de la invitación publicada
  fecha_entrega date,                                -- cuándo se entregó (base del vencimiento)
  fecha_vencimiento date,                            -- calculada al entregar según el plan
  aviso_vencimiento_en timestamptz,                  -- cuándo se avisó al equipo de que vence
  -- Enlace de cobro del pedido (/pagar/<token>): opaco, lo genera el
  -- equipo desde la ficha y viaja por WhatsApp con el saldo.
  token_cobro   text unique,
  notas         text,
  creado_en     timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create index pedidos_cliente_idx on public.pedidos (cliente_id);
create index pedidos_estado_idx  on public.pedidos (estado);
-- El repaso diario de vencimientos solo mira las que tienen fecha.
create index pedidos_vencimiento_idx on public.pedidos (fecha_vencimiento)
  where fecha_vencimiento is not null;

-- ---------- PAGOS (abonos) ----------
-- El "monto abonado" del pedido es la suma de sus pagos; así queda
-- historial de cada abono con fecha y método.
create table public.pagos (
  id         uuid primary key default gen_random_uuid(),
  pedido_id  uuid not null references public.pedidos(id) on delete cascade,
  monto      numeric(10,2) not null,
  metodo     text,                     -- transferencia / efectivo / zelle / paypal / tarjeta
  nota       text,
  tipo       text not null default 'pago' check (tipo in ('pago','reembolso','ajuste')),
  -- Un pago confirmado no se borra: se anula con motivo y firma, y el
  -- balance lo ignora (lib/pagos.ts). Borrar dinero sin rastro, jamás.
  anulado_en timestamptz,
  anulado_por uuid,
  motivo_anulacion text,
  -- La transacción completa: referencia bancaria, cuándo ENTRÓ el dinero
  -- (vs. cuándo se anotó), quién la registró, idempotencia contra el
  -- doble clic y el comprobante en el bucket privado (comprobantes/).
  referencia text,
  fecha_efectiva date,
  usuario_id uuid,
  usuario_email text,
  clave_idempotencia text,
  comprobante_ruta text,
  fecha      timestamptz not null default now()
);

create index pagos_pedido_idx on public.pagos (pedido_id);
create unique index pagos_idempotencia_idx
  on public.pagos (clave_idempotencia)
  where clave_idempotencia is not null;

-- ---------- FORMULARIOS ----------
create table public.formularios (
  id              uuid primary key default gen_random_uuid(),
  pedido_id       uuid not null references public.pedidos(id) on delete cascade,
  token           text not null unique,        -- link público: /f/<token>
  estado          text not null default 'pendiente'
                  check (estado in ('pendiente','en_progreso','completado')),
  respuestas      jsonb not null default '{}'::jsonb,
  fecha_completado timestamptz,
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now()
);

create index formularios_pedido_idx on public.formularios (pedido_id);

-- ---------- Trigger de actualizado_en ----------
create or replace function public.tocar_actualizado_en()
returns trigger language plpgsql as $$
begin
  new.actualizado_en = now();
  return new;
end $$;

create trigger pedidos_tocar before update on public.pedidos
  for each row execute function public.tocar_actualizado_en();
create trigger formularios_tocar before update on public.formularios
  for each row execute function public.tocar_actualizado_en();

-- ---------- Seguridad (RLS) ----------
-- El formulario público NUNCA toca la base de datos directamente:
-- pasa por las rutas API del servidor, que usan la service_role key.
--
-- OJO con "authenticated": no quiere decir "del equipo Invifty", quiere
-- decir "cualquiera con una sesión en este proyecto de Supabase". La clave
-- anon viaja en el navegador, así que cualquiera puede registrarse y quedar
-- autenticado. Por eso las políticas piden además estar en la lista blanca
-- `equipo` — ver migrations/20260726135300_cerrar-acceso-equipo.sql.
create table if not exists public.equipo (
  usuario_id  uuid primary key references auth.users(id) on delete cascade,
  email       text,
  -- Qué le toca a cada quien; la matriz vive en src/lib/roles.ts y se
  -- valida en servidor. El primer miembro debe ser 'propietario'.
  rol         text not null default 'admin'
              check (rol in ('propietario','admin','ventas','operaciones','disenador','lectura')),
  creado_en   timestamptz not null default now()
);

alter table public.equipo enable row level security;

create policy "cada uno se ve a si mismo" on public.equipo
  for select to authenticated using (usuario_id = (select auth.uid()));

-- `security definer` para poder leer `equipo` sin que su propia RLS lo
-- impida; `search_path` fijo para que nadie cuele otra tabla `equipo`.
create or replace function public.es_del_equipo()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (select 1 from public.equipo where usuario_id = auth.uid());
$$;

revoke all on function public.es_del_equipo() from public, anon;
grant execute on function public.es_del_equipo() to authenticated;

alter table public.clientes     enable row level security;
alter table public.pedidos      enable row level security;
alter table public.pagos        enable row level security;
alter table public.formularios  enable row level security;

create policy "equipo acceso total clientes" on public.clientes
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());
create policy "equipo acceso total pedidos" on public.pedidos
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());
create policy "equipo acceso total pagos" on public.pagos
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());
create policy "equipo acceso total formularios" on public.formularios
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());

-- INSTALACIÓN NUEVA: crea tu usuario en Authentication → Users y añádelo
-- aquí, o el panel se verá vacío:
--   insert into public.equipo (usuario_id, email)
--   select id, email from auth.users;

-- ---------- Storage (fotos de los clientes) ----------
-- Bucket privado; las subidas y descargas pasan por el servidor.
insert into storage.buckets (id, name, public)
values ('fotos-pedidos', 'fotos-pedidos', false)
on conflict (id) do nothing;

create policy "equipo lee fotos" on storage.objects
  for select to authenticated
  using (bucket_id = 'fotos-pedidos' and public.es_del_equipo());
create table public.invitaciones (
  id            uuid primary key default gen_random_uuid(),
  pedido_id     uuid not null references public.pedidos(id) on delete cascade,
  slug          text not null unique,          -- URL pública: /i/<slug>
  plantilla     text not null default 'clasica',
  datos         jsonb not null default '{}'::jsonb,  -- contenido editable de la invitación
  -- HTML de una invitación hecha fuera del sistema (por ejemplo con IA).
  -- Se usa cuando `plantilla` vale 'codigo'.
  codigo_html   text,
  -- Dominio propio del cliente (extra del catálogo), sin protocolo ni www.
  -- El DNS y el alta en Vercel se hacen aparte; esto es de quién es.
  dominio       text,
  -- Enlace secreto del panel del anfitrión: /lista/<token_lista>.
  -- Como el token del formulario: sin cuenta, largo e imposible de adivinar.
  token_lista   text unique,
  -- Cuando el cliente aprueba una versión, la invitación se bloquea contra
  -- ediciones accidentales; desbloquear es explícito y queda en auditoría.
  bloqueada_en  timestamptz,
  -- El interruptor de la galería colaborativa: el anfitrión la abre
  -- (normalmente el día del evento) y la cierra cuando quiera.
  galeria_abierta boolean not null default false,
  -- Las cuentas bancarias del ANFITRIÓN para la mesa de regalos
  -- (/regalos/<slug>); las gestiona él desde /lista. Este dinero es
  -- suyo, no de Invifty.
  cuentas_regalo jsonb not null default '[]'::jsonb,
  estado        text not null default 'borrador' check (estado in ('borrador','publicada')),
  publicada_en  timestamptz,
  creado_en     timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create index invitaciones_pedido_idx on public.invitaciones (pedido_id);

-- Dos invitaciones no pueden compartir dominio: la petición llega por el
-- Host y no habría forma de saber cuál servir.
create unique index invitaciones_dominio_unico
  on public.invitaciones (lower(dominio))
  where dominio is not null;

create trigger invitaciones_tocar before update on public.invitaciones
  for each row execute function public.tocar_actualizado_en();

alter table public.invitaciones enable row level security;

create policy "equipo acceso total invitaciones" on public.invitaciones
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());
-- El público NO accede a la tabla: la página /i/<slug> se sirve desde el
-- servidor con la clave secreta y solo muestra invitaciones publicadas.

-- ---------- CONFIRMACIONES DE ASISTENCIA (RSVP) ----------
-- La confirmación del invitado queda guardada aquí, además de abrirse en
-- WhatsApp: así el anfitrión tiene una lista real con su conteo.
create table public.confirmaciones (
  id            uuid primary key default gen_random_uuid(),
  invitacion_id uuid not null references public.invitaciones(id) on delete cascade,
  nombre        text not null,
  -- Nombre en minúsculas y sin espacios sobrantes: sirve para reconocer
  -- que un invitado está corrigiendo su respuesta en vez de duplicarla.
  nombre_normalizado text not null,
  asiste        boolean not null,
  -- Personas que asistirán en total, incluyendo al invitado.
  -- 0 cuando la respuesta es "no podré ir", para poder sumar la columna.
  cantidad      integer not null default 1 check (cantidad >= 0 and cantidad <= 20),
  nota          text,
  -- Respuestas a las preguntas extra del RSVP (menú, alergias…), con la
  -- forma { "<id>": "<respuesta>" }. Las preguntas las configura cada
  -- invitación en el editor; el servidor valida antes de guardar.
  respuestas    jsonb not null default '{}'::jsonb,
  creado_en     timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create index confirmaciones_invitacion_idx
  on public.confirmaciones (invitacion_id, creado_en desc);

-- Una fila por invitado: si vuelve a confirmar, se actualiza su respuesta.
create unique index confirmaciones_invitado_idx
  on public.confirmaciones (invitacion_id, nombre_normalizado);

create trigger confirmaciones_tocar before update on public.confirmaciones
  for each row execute function public.tocar_actualizado_en();

-- ---------- INVITADOS (a quién invitó el anfitrión) ----------
-- Opcional, y lo carga el propio anfitrión desde su panel /lista/<token>.
-- Sin esta lista no se puede responder "¿quién NO ha confirmado?": el
-- sistema solo conoce a quien contesta, y el que nunca abre la invitación
-- no deja rastro. Ver lib/lista.ts.
create table public.invitados (
  id                 uuid primary key default gen_random_uuid(),
  invitacion_id      uuid not null references public.invitaciones(id) on delete cascade,
  nombre             text not null,
  -- Lo calcula el servidor con lib/nombres.ts, el mismo código que usa el
  -- RSVP: si cada uno normalizara a su manera, el cruce fallaría.
  nombre_normalizado text not null,
  creado_en          timestamptz not null default now()
);

-- El mismo nombre dos veces en la misma boda es un error de dedo, no dos
-- personas: así pegar la lista dos veces no la duplica.
create unique index invitados_unicos_idx
  on public.invitados (invitacion_id, nombre_normalizado);
create index invitados_invitacion_idx on public.invitados (invitacion_id);

alter table public.invitados enable row level security;

create policy "equipo acceso total invitados" on public.invitados
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());

-- ---------- LEADS (interesados que llegan desde la web pública) ----------
-- Entran por POST /api/public/leads con estado, atribución (fuente/UTM) e
-- idempotencia: el doble clic del visitante no crea dos leads. El equipo
-- los trabaja en /panel/leads y al convertirlos queda el rastro.
create table public.leads (
  id            uuid primary key default gen_random_uuid(),
  nombre        text not null,
  telefono      text not null,               -- normalizado a dígitos (18091234567)
  tipo_evento   text not null,
  fecha_evento  date,
  plan_id       text,
  demo_slug     text,
  mensaje       text,
  idioma        text not null default 'es',
  fuente        text not null,
  utm           jsonb not null default '{}'::jsonb,
  consentimiento boolean not null default false,
  clave_idempotencia text not null,
  estado        text not null default 'nuevo' check (estado in
                  ('nuevo','contactado','calificado','convertido','perdido')),
  cliente_id    uuid references public.clientes(id) on delete set null,
  convertido_en timestamptz,
  convertido_por uuid,
  creado_en     timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create unique index leads_idempotencia_idx on public.leads (clave_idempotencia);
create index leads_estado_idx on public.leads (estado, creado_en desc);
create index leads_telefono_idx on public.leads (telefono);

create trigger leads_tocar before update on public.leads
  for each row execute function public.tocar_actualizado_en();

alter table public.leads enable row level security;

create policy "equipo acceso total leads" on public.leads
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());

-- ---------- DEMOS (invitaciones que la web enseña de muestra) ----------
-- La web pregunta por GET /api/public/demos; los datos visibles salen de
-- la invitación real (título, plantilla, slug), aquí solo va la marca.
create table public.demos (
  id            uuid primary key default gen_random_uuid(),
  invitacion_id uuid not null unique references public.invitaciones(id) on delete cascade,
  tipo_evento   text not null default 'boda',
  plan_minimo   text not null default 'esencial',
  orden         integer not null default 0,
  destacada     boolean not null default false,
  activa        boolean not null default true,
  idioma        text not null default 'es',
  creado_en     timestamptz not null default now()
);

create index demos_activas_idx on public.demos (activa, orden);

alter table public.demos enable row level security;

create policy "equipo acceso total demos" on public.demos
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());

-- ---------- HISTORIAL DE ESTADOS Y AUDITORÍA (inmutables) ----------
-- Se puede leer y añadir, nunca corregir: un historial corregible no es
-- historial. El trigger lo hace explícito incluso saltándose políticas.
create table public.historial_estados (
  id             uuid primary key default gen_random_uuid(),
  entidad        text not null,            -- 'pedido' / 'invitacion' / 'lead'
  entidad_id     uuid not null,
  estado_anterior text,
  estado_nuevo   text not null,
  motivo         text,
  usuario_id     uuid,
  usuario_email  text,
  creado_en      timestamptz not null default now()
);

create index historial_entidad_idx
  on public.historial_estados (entidad, entidad_id, creado_en desc);

create table public.auditoria (
  id            uuid primary key default gen_random_uuid(),
  accion        text not null,             -- 'pago:registrar' / 'invitacion:publicar' …
  entidad       text not null,
  entidad_id    uuid,
  usuario_id    uuid,
  usuario_email text,
  -- Contexto NO sensible: montos, slugs, estados. Nunca datos de invitados.
  detalles      jsonb not null default '{}'::jsonb,
  creado_en     timestamptz not null default now()
);

create index auditoria_fecha_idx on public.auditoria (creado_en desc);
create index auditoria_entidad_idx on public.auditoria (entidad, entidad_id);

create or replace function public.historial_inmutable()
returns trigger language plpgsql as $$
begin
  raise exception 'El historial no se corrige: es un registro, no un borrador.';
end $$;

create trigger historial_no_se_toca
  before update or delete on public.historial_estados
  for each row execute function public.historial_inmutable();
create trigger auditoria_no_se_toca
  before update or delete on public.auditoria
  for each row execute function public.historial_inmutable();

alter table public.historial_estados enable row level security;
alter table public.auditoria enable row level security;

create policy "equipo lee historial" on public.historial_estados
  for select to authenticated using (public.es_del_equipo());
create policy "equipo escribe historial" on public.historial_estados
  for insert to authenticated with check (public.es_del_equipo());
create policy "equipo lee auditoria" on public.auditoria
  for select to authenticated using (public.es_del_equipo());
create policy "equipo escribe auditoria" on public.auditoria
  for insert to authenticated with check (public.es_del_equipo());

-- ---------- GENERACIONES DE IA ----------
-- Registro trazable de cada tanda de conceptos propuesta por un proveedor
-- (mock o Claude): quién pidió, qué salió, si validó y cuánto costó.
-- Sin cadenas de razonamiento ni claves. Ver src/lib/ia/.
create table public.generaciones (
  id             uuid primary key default gen_random_uuid(),
  invitacion_id  uuid references public.invitaciones(id) on delete set null,
  tipo           text not null default 'conceptos',
  proveedor      text not null,               -- mock / anthropic
  modelo         text not null,
  prompt_version text not null,
  hash_brief     text not null,
  intento        integer not null default 1,
  resultado      jsonb,
  valido         boolean not null default false,
  error          text,
  tokens_entrada integer not null default 0,
  tokens_salida  integer not null default 0,
  costo_usd      numeric(10,6) not null default 0,
  latencia_ms    integer not null default 0,
  usuario_id     uuid,
  usuario_email  text,
  creado_en      timestamptz not null default now()
);

create index generaciones_invitacion_idx
  on public.generaciones (invitacion_id, creado_en desc);
create index generaciones_fecha_idx on public.generaciones (creado_en desc);

alter table public.generaciones enable row level security;

create policy "equipo lee generaciones" on public.generaciones
  for select to authenticated using (public.es_del_equipo());
create policy "equipo escribe generaciones" on public.generaciones
  for insert to authenticated with check (public.es_del_equipo());

alter table public.confirmaciones enable row level security;

create policy "equipo acceso total confirmaciones" on public.confirmaciones
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());
-- Los invitados NO tocan la tabla: confirman por la ruta
-- /api/invitacion/<slug>/rsvp, que valida en el servidor que la
-- invitación existe y está publicada antes de guardar nada.

-- ---------- VISITAS A LAS INVITACIONES ----------
-- Para poder decirle al cliente cuántas veces se abrió su invitación.
-- PRIVACIDAD: no se guarda ninguna IP ni cookie, solo un hash
-- irreversible que además cambia de una invitación a otra.
create table public.visitas (
  id            uuid primary key default gen_random_uuid(),
  invitacion_id uuid not null references public.invitaciones(id) on delete cascade,
  huella        text not null,
  -- Hora redondeada hacia abajo: una fila por dispositivo y hora, para que
  -- recargar la página no infle el conteo.
  hora          timestamptz not null,
  creado_en     timestamptz not null default now()
);

create unique index visitas_unicas_idx
  on public.visitas (invitacion_id, huella, hora);

create index visitas_invitacion_idx
  on public.visitas (invitacion_id, creado_en desc);

alter table public.visitas enable row level security;

create policy "equipo acceso total visitas" on public.visitas
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());
-- Los invitados NO tocan la tabla: la visita se registra desde
-- /api/invitacion/<slug>/visita, en el servidor.

-- ============================================================
-- CLIENTE E INVITADOS (Etapa E): versiones, revisiones, comentarios,
-- hogares, entradas y la bandeja de salida de avisos.
-- ============================================================

-- ---------- VERSIONES (fotos inmutables de la invitación) ----------

create table public.versiones (
  id            uuid primary key default gen_random_uuid(),
  invitacion_id uuid not null references public.invitaciones(id) on delete cascade,
  numero        integer not null,
  plantilla     text not null,
  datos         jsonb not null,
  codigo_html   text,
  motivo        text,
  usuario_id    uuid,
  usuario_email text,
  creado_en     timestamptz not null default now()
);

create unique index versiones_numero_idx
  on public.versiones (invitacion_id, numero);

-- Una versión que se puede corregir no prueba nada: mismo trato que el
-- historial (la función ya existe desde la migración de operaciones).
create trigger versiones_no_se_tocan
  before update or delete on public.versiones
  for each row execute function public.historial_inmutable();

alter table public.versiones enable row level security;

create policy "equipo lee versiones" on public.versiones
  for select to authenticated using (public.es_del_equipo());
create policy "equipo escribe versiones" on public.versiones
  for insert to authenticated with check (public.es_del_equipo());

-- ---------- REVISIONES (el enlace del cliente) ----------

create table public.revisiones (
  id            uuid primary key default gen_random_uuid(),
  invitacion_id uuid not null references public.invitaciones(id) on delete cascade,
  version_id    uuid not null references public.versiones(id) on delete cascade,
  token         text not null unique,
  estado        text not null default 'abierta'
                check (estado in ('abierta','cambios_solicitados','aprobada')),
  expira_en     timestamptz not null,
  revocada_en   timestamptz,
  aprobada_en   timestamptz,
  -- El nombre que el cliente escribe al aprobar: la evidencia de quién
  -- dijo que sí, junto con la fecha y la versión exacta.
  aprobada_por  text,
  usuario_id    uuid,
  usuario_email text,
  creado_en     timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create index revisiones_invitacion_idx
  on public.revisiones (invitacion_id, creado_en desc);

create trigger revisiones_tocar before update on public.revisiones
  for each row execute function public.tocar_actualizado_en();

alter table public.revisiones enable row level security;

create policy "equipo acceso total revisiones" on public.revisiones
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());
-- El cliente NO toca la tabla: entra por /revision/<token>, que valida
-- el token en el servidor con la clave secreta.

-- ---------- COMENTARIOS (lo que el cliente pide cambiar) ----------

create table public.comentarios (
  id            uuid primary key default gen_random_uuid(),
  revision_id   uuid not null references public.revisiones(id) on delete cascade,
  seccion       text not null default 'general',
  texto         text not null,
  autor         text not null default 'cliente',
  -- Imagen de referencia adjunta ("quiero algo así"): ruta en el bucket
  -- privado bajo referencias/; se enseña con URL firmada.
  imagen_ruta   text,
  estado        text not null default 'abierto'
                check (estado in ('abierto','en_proceso','resuelto','descartado')),
  resuelto_por  text,
  creado_en     timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create index comentarios_revision_idx
  on public.comentarios (revision_id, creado_en);

create trigger comentarios_tocar before update on public.comentarios
  for each row execute function public.tocar_actualizado_en();

alter table public.comentarios enable row level security;

create policy "equipo acceso total comentarios" on public.comentarios
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());

-- ---------- HOGARES (cupo agrupado por familia) ----------

-- ---------- MESAS (seating) ----------
-- El anfitrión asigna HOGARES completos a mesas: las familias se
-- sientan juntas. Borrar una mesa deja a sus hogares sin mesa.

create table public.mesas (
  id            uuid primary key default gen_random_uuid(),
  invitacion_id uuid not null references public.invitaciones(id) on delete cascade,
  nombre        text not null,
  capacidad     integer not null default 10 check (capacidad between 1 and 100),
  creado_en     timestamptz not null default now()
);

create index mesas_invitacion_idx on public.mesas (invitacion_id, creado_en);

alter table public.mesas enable row level security;

create policy "equipo acceso total mesas" on public.mesas
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());

create table public.hogares (
  id            uuid primary key default gen_random_uuid(),
  invitacion_id uuid not null references public.invitaciones(id) on delete cascade,
  nombre        text not null,              -- "Familia Pérez"
  cupo          integer not null default 2 check (cupo >= 1 and cupo <= 20),
  -- Token opaco: va en el enlace personal (/i/<slug>?h=<token>) y en el
  -- QR de la puerta. NUNCA lleva nombre, teléfono ni dirección.
  token         text not null unique,
  -- A qué mesa va este hogar (seating). Sin mesa = null.
  mesa_id       uuid references public.mesas(id) on delete set null,
  creado_en     timestamptz not null default now()
);

-- "Familia Pérez" dos veces en la misma boda es un error de dedo.
create unique index hogares_nombre_idx
  on public.hogares (invitacion_id, lower(nombre));
create index hogares_invitacion_idx
  on public.hogares (invitacion_id);

alter table public.hogares enable row level security;

create policy "equipo acceso total hogares" on public.hogares
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());
-- El anfitrión los gestiona desde /lista/<token>, vía rutas de servidor.

-- Un invitado puede pertenecer a un hogar; borrado el hogar, el invitado
-- queda suelto (no desaparece de la lista).
alter table public.invitados
  add column hogar_id uuid references public.hogares(id) on delete set null;

-- La confirmación recuerda por qué puerta llegó (enlace personal del
-- hogar) para poder aplicar el cupo y cruzar la recepción.
alter table public.confirmaciones
  add column hogar_id uuid references public.hogares(id) on delete set null;

-- ---------- ENTRADAS (la puerta el día del evento) ----------

create table public.entradas (
  id            uuid primary key default gen_random_uuid(),
  invitacion_id uuid not null references public.invitaciones(id) on delete cascade,
  hogar_id      uuid references public.hogares(id) on delete set null,
  -- A quién se registró, con sus palabras: "Familia Pérez" o "Juan (sin
  -- hogar)". Queda escrito aunque el hogar se borre después.
  nombre        text not null,
  personas      integer not null check (personas >= 1 and personas <= 20),
  operador      text,
  nota          text,
  -- Una entrada mal anotada se ANULA, no se borra: la puerta es historial.
  anulada_en    timestamptz,
  creado_en     timestamptz not null default now()
);

create index entradas_invitacion_idx
  on public.entradas (invitacion_id, creado_en desc);

alter table public.entradas enable row level security;

create policy "equipo acceso total entradas" on public.entradas
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());

-- ---------- AVISOS (bandeja de salida de notificaciones) ----------

create table public.avisos (
  id             uuid primary key default gen_random_uuid(),
  tipo           text not null,     -- formulario_completado / revision_aprobada / …
  canal          text not null default 'email',
  destinatario   text not null,     -- correo del equipo (interno)
  referencia_tipo text,             -- pedido / invitacion / revision
  referencia_id  uuid,
  asunto         text not null,
  cuerpo_html    text not null,
  estado         text not null default 'pendiente'
                 check (estado in ('pendiente','enviado','fallido')),
  intentos       integer not null default 0,
  error          text,
  proveedor      text not null default 'resend',
  programado_en  timestamptz not null default now(),
  enviado_en     timestamptz,
  creado_en      timestamptz not null default now()
);

-- El repaso solo mira lo pendiente: índice parcial, no tabla entera.
create index avisos_pendientes_idx
  on public.avisos (programado_en) where estado = 'pendiente';

alter table public.avisos enable row level security;

create policy "equipo lee avisos" on public.avisos
  for select to authenticated using (public.es_del_equipo());
-- Se escribe solo desde el servidor (clave secreta): encolar y procesar
-- no dependen de la sesión de nadie.

-- ============================================================
-- ESCALA (Etapa F): freno compartido e índice del tablero.
-- ============================================================

-- ---------- EL FRENO COMPARTIDO ----------

create table public.frenos (
  clave     text primary key,          -- "leads:1.2.3.4" — ruta + IP, sin más
  cuenta    integer not null default 0,
  expira_en timestamptz not null
);

-- La limpieza del cron borra lo caducado por aquí.
create index frenos_expira_idx on public.frenos (expira_en);

alter table public.frenos enable row level security;
-- Sin políticas a propósito: SOLO el servidor (service_role) la toca.
-- Las claves llevan IPs: nadie del navegador tiene por qué verlas.

/**
 * Cuenta una petición y decide, EN UNA SOLA operación atómica:
 * dos peticiones simultáneas desde dos instancias no pueden colarse
 * entre el "leer" y el "escribir" porque no hay leer y escribir — hay
 * un solo upsert con la decisión dentro.
 */
create or replace function public.frenar(p_clave text, p_max integer, p_ventana_s integer)
returns table (permitido boolean, espera_s integer)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_fila public.frenos%rowtype;
begin
  insert into public.frenos as f (clave, cuenta, expira_en)
  values (p_clave, 1, now() + make_interval(secs => p_ventana_s))
  on conflict (clave) do update
    set cuenta = case when f.expira_en <= now() then 1 else f.cuenta + 1 end,
        expira_en = case when f.expira_en <= now()
                         then now() + make_interval(secs => p_ventana_s)
                         else f.expira_en end
  returning f.* into v_fila;

  return query select
    v_fila.cuenta <= p_max,
    case when v_fila.cuenta <= p_max then 0
         else greatest(1, ceil(extract(epoch from (v_fila.expira_en - now())))::integer)
    end;
end $$;

-- Nadie desde el navegador: ni anónimos ni autenticados. Solo el
-- servidor con la clave secreta (service_role se salta el revoke).
revoke all on function public.frenar(text, integer, integer) from public, anon, authenticated;

-- ---------- ÍNDICE DEL TABLERO ----------

create index pedidos_creado_idx
  on public.pedidos (creado_en desc);

-- ============================================================
-- PORTAL DE CLIENTES (Fase 2): cuentas, miembros, snapshot del
-- contrato y RLS multicuenta de solo lectura.
-- ============================================================

-- ---------- CUENTAS DEL CLIENTE ----------

create table public.cuentas_cliente (
  id                uuid primary key default gen_random_uuid(),
  cliente_id        uuid not null unique references public.clientes(id) on delete cascade,
  -- Se llena al activar; si el usuario de auth se borrara, la cuenta
  -- queda desvinculada pero el historial comercial no desaparece.
  usuario_id        uuid unique references auth.users(id) on delete set null,
  -- El correo ES el usuario del portal. Se captura al crear el acceso.
  email             text not null,
  estado            text not null default 'pendiente'
                    check (estado in ('pendiente','activa','suspendida')),
  token_activacion  text unique,
  activacion_expira timestamptz,
  creado_por_email  text,
  creado_en         timestamptz not null default now(),
  actualizado_en    timestamptz not null default now()
);

create trigger cuentas_cliente_tocar before update on public.cuentas_cliente
  for each row execute function public.tocar_actualizado_en();

-- ---------- MIEMBROS DE LA CUENTA ----------

create table public.miembros_cuenta (
  id         uuid primary key default gen_random_uuid(),
  cuenta_id  uuid not null references public.cuentas_cliente(id) on delete cascade,
  usuario_id uuid not null references auth.users(id) on delete cascade,
  rol        text not null default 'propietario'
             check (rol in ('propietario','colaborador')),
  -- Permisos finos del colaborador (ej. ver_pagos); el propietario los ignora.
  permisos   jsonb not null default '{}'::jsonb,
  -- Para que el propietario vea QUIÉN tiene acceso (auth.users no se lee).
  email      text,
  creado_en  timestamptz not null default now()
);

create unique index miembros_cuenta_unicos_idx
  on public.miembros_cuenta (cuenta_id, usuario_id);
create index miembros_cuenta_usuario_idx
  on public.miembros_cuenta (usuario_id);

-- ---------- LA FOTO DEL CONTRATO ----------

alter table public.pedidos
  add column capacidades_contratadas jsonb;

-- ---------- CORTESÍAS ----------
-- Secciones que el plan no incluye y se habilitaron aparte (regalo o
-- cobrada). No tocan el contrato congelado de arriba.

alter table public.pedidos
  add column cortesias jsonb not null default '[]'::jsonb;

-- ---------- PERTENENCIA (las tres funciones del portal) ----------

-- ¿De qué cliente es el usuario firmado? null si no es de ninguno o su
-- cuenta no está activa (suspendida = todo cerrado, sin borrar nada).
create or replace function public.mi_cliente_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select c.cliente_id
  from public.cuentas_cliente c
  join public.miembros_cuenta m on m.cuenta_id = c.id
  where m.usuario_id = auth.uid()
    and c.estado = 'activa'
  limit 1;
$$;

create or replace function public.es_mi_pedido(p_pedido uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.pedidos p
    where p.id = p_pedido and p.cliente_id = public.mi_cliente_id()
  );
$$;

create or replace function public.es_mi_invitacion(p_invitacion uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.invitaciones i
    join public.pedidos p on p.id = i.pedido_id
    where i.id = p_invitacion and p.cliente_id = public.mi_cliente_id()
  );
$$;

revoke all on function public.mi_cliente_id() from public, anon;
revoke all on function public.es_mi_pedido(uuid) from public, anon;
revoke all on function public.es_mi_invitacion(uuid) from public, anon;
grant execute on function public.mi_cliente_id() to authenticated;
grant execute on function public.es_mi_pedido(uuid) to authenticated;
grant execute on function public.es_mi_invitacion(uuid) to authenticated;

-- ¿El usuario firmado es PROPIETARIO de esta cuenta (activa)? Security
-- definer para no recursar sobre el RLS de la propia tabla de miembros.
create or replace function public.soy_propietario(p_cuenta uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.miembros_cuenta m
    join public.cuentas_cliente c on c.id = m.cuenta_id
    where m.cuenta_id = p_cuenta
      and m.usuario_id = auth.uid()
      and m.rol = 'propietario'
      and c.estado = 'activa'
  );
$$;

-- ¿El usuario firmado tiene este permiso en su cuenta? El propietario
-- los tiene todos; el colaborador, solo los que le dieron al invitarlo.
create or replace function public.mi_permiso(p_permiso text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.miembros_cuenta m
    join public.cuentas_cliente c on c.id = m.cuenta_id
    where m.usuario_id = auth.uid()
      and c.estado = 'activa'
      and (m.rol = 'propietario'
           or coalesce((m.permisos ->> p_permiso)::boolean, false))
  );
$$;

revoke all on function public.soy_propietario(uuid) from public, anon;
revoke all on function public.mi_permiso(text) from public, anon;
grant execute on function public.soy_propietario(uuid) to authenticated;
grant execute on function public.mi_permiso(text) to authenticated;

-- ---------- INVITACIONES DE COLABORADOR (Fase 4) ----------
-- El propietario invita con permisos acotados; el colaborador activa con
-- SU contraseña. Token opaco, caduca, un solo uso — como todo aquí.

create table public.invitaciones_cuenta (
  id          uuid primary key default gen_random_uuid(),
  cuenta_id   uuid not null references public.cuentas_cliente(id) on delete cascade,
  email       text not null,
  rol         text not null default 'colaborador'
              check (rol in ('colaborador')),
  permisos    jsonb not null default '{}'::jsonb,
  token       text not null unique,
  expira_en   timestamptz not null,
  usado_en    timestamptz,
  revocada_en timestamptz,
  creado_por  uuid,
  creado_en   timestamptz not null default now()
);

create index invitaciones_cuenta_cuenta_idx
  on public.invitaciones_cuenta (cuenta_id, creado_en desc);

-- ---------- RECUPERACIÓN DE CONTRASEÑA (Fase 4) ----------
-- La genera el EQUIPO (el negocio corre por WhatsApp: el cliente escribe,
-- el equipo manda el enlace). Caduca en horas y se usa una vez.

create table public.recuperaciones (
  id         uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references auth.users(id) on delete cascade,
  email      text not null,
  token      text not null unique,
  expira_en  timestamptz not null,
  usado_en   timestamptz,
  creado_por_email text,
  creado_en  timestamptz not null default now()
);

create index recuperaciones_usuario_idx
  on public.recuperaciones (usuario_id, creado_en desc);

-- ---------- PAGOS REPORTADOS (cobro por transferencia guiado) ----------
-- Lo que el CLIENTE dice que pagó (por /pagar/<token>): monto,
-- referencia y comprobante. NO es un pago: el equipo lo confirma (se
-- vuelve fila de `pagos`) o lo rechaza con motivo. El balance solo se
-- mueve con pagos confirmados.

create table public.pagos_reportados (
  id               uuid primary key default gen_random_uuid(),
  pedido_id        uuid not null references public.pedidos(id) on delete cascade,
  monto            numeric(10,2) not null check (monto > 0),
  referencia       text,
  comprobante_ruta text,
  nota             text,
  estado           text not null default 'pendiente'
                   check (estado in ('pendiente','confirmado','rechazado')),
  motivo_rechazo   text,
  revisado_en      timestamptz,
  revisado_por_email text,
  creado_en        timestamptz not null default now()
);

create index pagos_reportados_pedido_idx
  on public.pagos_reportados (pedido_id, creado_en desc);
create index pagos_reportados_pendientes_idx
  on public.pagos_reportados (creado_en) where estado = 'pendiente';

alter table public.pagos_reportados enable row level security;

create policy "equipo acceso total pagos reportados" on public.pagos_reportados
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());

create policy "cliente ve sus pagos reportados" on public.pagos_reportados
  for select to authenticated
  using (public.es_mi_pedido(pedido_id) and public.mi_permiso('ver_pagos'));

-- ---------- MESA DE REGALOS (aportes) ----------
-- Lo que cada invitado registró (por /regalos/<slug>): la lista de
-- agradecimientos del anfitrión. Los montos son privados: la página
-- pública jamás lista quién dio qué.

create table public.aportes (
  id            uuid primary key default gen_random_uuid(),
  invitacion_id uuid not null references public.invitaciones(id) on delete cascade,
  nombre        text not null,
  monto         numeric(10,2) check (monto is null or monto > 0),
  mensaje       text,
  estado        text not null default 'visible'
                check (estado in ('visible','oculta')),
  creado_en     timestamptz not null default now()
);

create index aportes_invitacion_idx
  on public.aportes (invitacion_id, creado_en desc);

alter table public.aportes enable row level security;

create policy "equipo acceso total aportes" on public.aportes
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());

-- ---------- BIBLIOTECA DE PLANTILLAS HTML ----------
-- Invitaciones de código propio convertidas en plantilla editable
-- (src/lib/plantilla-html.ts), guardadas para usarlas en otros pedidos.
-- Sus archivos alojados viven en fotos-pedidos/plantillas/<id>/.

create table public.plantillas_html (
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
  -- Ficha: para qué eventos sirve, y si el equipo la aprobó para el catálogo público.
  tipos_evento     text[] not null default '{}',
  demo_publica     boolean not null default false,
  creado_en        timestamptz not null default now(),
  actualizado_en   timestamptz not null default now()
);

create index plantillas_html_creado_idx
  on public.plantillas_html (creado_en desc);

alter table public.plantillas_html enable row level security;

create policy "equipo acceso total plantillas_html" on public.plantillas_html
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());

-- ---------- GALERÍA COLABORATIVA DEL EVENTO ----------
-- Los invitados suben sus fotos por /galeria/<slug> (validado en el
-- servidor con la clave secreta, como el RSVP); el anfitrión modera.
-- "oculta" saca la foto del álbum sin borrarla.

create table public.fotos_galeria (
  id             uuid primary key default gen_random_uuid(),
  invitacion_id  uuid not null references public.invitaciones(id) on delete cascade,
  ruta           text not null,
  miniatura_ruta text not null,
  autor          text,
  estado         text not null default 'visible'
                 check (estado in ('visible','oculta')),
  creado_en      timestamptz not null default now()
);

create index fotos_galeria_invitacion_idx
  on public.fotos_galeria (invitacion_id, creado_en desc);

alter table public.fotos_galeria enable row level security;

create policy "equipo acceso total galeria" on public.fotos_galeria
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());

create policy "cliente ve su galeria" on public.fotos_galeria
  for select to authenticated using (public.es_mi_invitacion(invitacion_id));

create policy "cliente ve sus mesas" on public.mesas
  for select to authenticated using (public.es_mi_invitacion(invitacion_id));

create policy "cliente ve sus aportes" on public.aportes
  for select to authenticated using (public.es_mi_invitacion(invitacion_id));

-- ---------- RLS: el cliente LEE lo suyo ----------

alter table public.cuentas_cliente enable row level security;
alter table public.miembros_cuenta enable row level security;

create policy "equipo acceso total cuentas" on public.cuentas_cliente
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());

-- El cliente ve SU cuenta (aunque esté suspendida: para poder decírselo).
create policy "cliente ve su cuenta" on public.cuentas_cliente
  for select to authenticated
  using (exists (
    select 1 from public.miembros_cuenta m
    -- OJO: cuentas_cliente.id CALIFICADO. Un `id` a secas se resuelve
    -- contra miembros_cuenta (que también tiene id) y la condición se
    -- vuelve siempre falsa — pasó de verdad y lo cazó probar-aislamiento.
    where m.cuenta_id = cuentas_cliente.id
      and m.usuario_id = (select auth.uid())
  ));

create policy "equipo acceso total miembros" on public.miembros_cuenta
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());

create policy "miembro ve su fila" on public.miembros_cuenta
  for select to authenticated
  using (usuario_id = (select auth.uid()));

-- El propietario ve TODOS los miembros de su cuenta (quién tiene acceso).
create policy "propietario ve los miembros" on public.miembros_cuenta
  for select to authenticated
  using (public.soy_propietario(cuenta_id));

alter table public.invitaciones_cuenta enable row level security;
alter table public.recuperaciones enable row level security;

create policy "equipo acceso total invitaciones cuenta" on public.invitaciones_cuenta
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());

-- Solo lectura para el propietario: crear y revocar van por acciones de
-- servidor que validan.
create policy "propietario ve invitaciones de su cuenta" on public.invitaciones_cuenta
  for select to authenticated
  using (public.soy_propietario(cuenta_id));

-- Recuperaciones: solo el equipo. El cliente canjea su token por una
-- ruta pública que valida en el servidor; nunca consulta la tabla.
create policy "equipo lee recuperaciones" on public.recuperaciones
  for select to authenticated using (public.es_del_equipo());

-- Lo suyo, tabla por tabla. SOLO lectura: las escrituras del portal van
-- por acciones de servidor que validan pertenencia y capacidad.
create policy "cliente ve su ficha" on public.clientes
  for select to authenticated using (id = public.mi_cliente_id());

create policy "cliente ve sus pedidos" on public.pedidos
  for select to authenticated using (cliente_id = public.mi_cliente_id());

-- Los pagos exigen ADEMÁS el permiso ver_pagos: un colaborador sin él no
-- los ve ni hablando directo con la API. El propietario lo tiene siempre.
create policy "cliente ve sus pagos" on public.pagos
  for select to authenticated
  using (public.es_mi_pedido(pedido_id) and public.mi_permiso('ver_pagos'));

create policy "cliente ve sus formularios" on public.formularios
  for select to authenticated using (public.es_mi_pedido(pedido_id));

create policy "cliente ve su invitacion" on public.invitaciones
  for select to authenticated using (public.es_mi_pedido(pedido_id));

create policy "cliente ve sus confirmaciones" on public.confirmaciones
  for select to authenticated using (public.es_mi_invitacion(invitacion_id));

create policy "cliente ve sus invitados" on public.invitados
  for select to authenticated using (public.es_mi_invitacion(invitacion_id));

create policy "cliente ve sus hogares" on public.hogares
  for select to authenticated using (public.es_mi_invitacion(invitacion_id));

create policy "cliente ve sus entradas" on public.entradas
  for select to authenticated using (public.es_mi_invitacion(invitacion_id));

create policy "cliente ve sus visitas" on public.visitas
  for select to authenticated using (public.es_mi_invitacion(invitacion_id));

create policy "cliente ve sus versiones" on public.versiones
  for select to authenticated using (public.es_mi_invitacion(invitacion_id));

create policy "cliente ve sus revisiones" on public.revisiones
  for select to authenticated using (public.es_mi_invitacion(invitacion_id));

create policy "cliente ve sus comentarios" on public.comentarios
  for select to authenticated
  using (exists (
    select 1 from public.revisiones r
    where r.id = revision_id and public.es_mi_invitacion(r.invitacion_id)
  ));

-- Lo que el cliente NO ve, a propósito: leads, demos, equipo, auditoría,
-- historial, generaciones de IA, avisos internos y frenos. Son de la
-- operación de Invifty, no del contrato del cliente.

-- ============================================================
-- MONITOREO DE ERRORES Y LATIDO DEL REPASO DIARIO
-- (migración 20261206090000_errores-y-latidos.sql)
-- ============================================================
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

-- =====================================================================
-- AGENCIAS, ELECCIÓN DE PLANTILLA Y NOVEDADES DEL PANEL
-- (la misma migración 20261207090000_agencias-y-eleccion.sql)
-- =====================================================================

-- ---------- 1. AGENCIAS ----------

create table if not exists public.agencias (
  id         uuid primary key default gen_random_uuid(),
  nombre     text not null check (char_length(nombre) between 2 and 80),
  -- Va en el enlace: minúsculas, números y guiones. Única.
  codigo     text not null unique check (codigo ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  contacto   text check (contacto is null or char_length(contacto) <= 120),
  notas      text check (notas is null or char_length(notas) <= 500),
  activa     boolean not null default true,
  creado_en  timestamptz not null default now()
);

alter table public.agencias enable row level security;

drop policy if exists "equipo acceso total agencias" on public.agencias;
create policy "equipo acceso total agencias" on public.agencias
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());

-- ---------- 2. PEDIDOS: ORIGEN Y ELECCIÓN ----------

alter table public.pedidos
  add column if not exists agencia_id uuid references public.agencias(id) on delete set null,
  add column if not exists origen text not null default 'equipo',
  add column if not exists plantilla_elegida text,
  add column if not exists clave_eleccion text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'pedidos_origen_check' and conrelid = 'public.pedidos'::regclass
  ) then
    alter table public.pedidos
      add constraint pedidos_origen_check check (origen in ('equipo', 'catalogo'));
  end if;
end $$;

create index if not exists pedidos_agencia_idx on public.pedidos (agencia_id) where agencia_id is not null;
create unique index if not exists pedidos_clave_eleccion_idx
  on public.pedidos (clave_eleccion) where clave_eleccion is not null;

-- ---------- 3. NOVEDADES ----------

create table if not exists public.novedades (
  id          uuid primary key default gen_random_uuid(),
  tipo        text not null,                 -- plantilla_elegida / formulario_completado / …
  titulo      text not null,
  detalle     text,
  -- Ruta del panel a la que lleva (/panel/pedidos/<id>).
  ruta        text,
  creado_en   timestamptz not null default now(),
  -- Quién la marcó como vista y cuándo; null = pendiente de ver.
  vista_en    timestamptz,
  vista_por   uuid
);

create index if not exists novedades_pendientes_idx on public.novedades (creado_en desc) where vista_en is null;
create index if not exists novedades_recientes_idx on public.novedades (creado_en desc);

alter table public.novedades enable row level security;

-- El equipo las lee y las marca como vistas; se crean solo desde el
-- servidor (clave secreta), igual que los avisos.
drop policy if exists "equipo lee novedades" on public.novedades;
create policy "equipo lee novedades" on public.novedades
  for select to authenticated using (public.es_del_equipo());

drop policy if exists "equipo marca novedades" on public.novedades;
create policy "equipo marca novedades" on public.novedades
  for update to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());

-- =====================================================================
-- CANAL DE ORIGEN: DE DÓNDE VIENE CADA CLIENTE
-- (la misma migración 20261208090000_canal-de-origen.sql)
-- =====================================================================

-- ---------- 1. PEDIDOS ----------

alter table public.pedidos
  add column if not exists canal text not null default 'sin_clasificar'
    check (canal in ('agencia', 'anuncio', 'web', 'referido', 'directo', 'sin_clasificar')),
  add column if not exists canal_detalle text
    check (canal_detalle is null or char_length(canal_detalle) <= 120),
  add column if not exists utm jsonb not null default '{}'::jsonb,
  add column if not exists lead_id uuid references public.leads(id) on delete set null,
  add column if not exists primer_contacto_en timestamptz,
  add column if not exists canal_corregido_en timestamptz,
  add column if not exists canal_corregido_por uuid,
  add column if not exists canal_corregido_motivo text
    check (canal_corregido_motivo is null or char_length(canal_corregido_motivo) <= 300);

create index if not exists pedidos_canal_idx on public.pedidos (canal, creado_en desc);
create index if not exists pedidos_agencia_fecha_idx
  on public.pedidos (agencia_id, creado_en desc) where agencia_id is not null;
create index if not exists pedidos_lead_idx on public.pedidos (lead_id) where lead_id is not null;

-- ---------- 2. LEADS ----------

alter table public.leads
  add column if not exists agencia_id uuid references public.agencias(id) on delete set null,
  add column if not exists canal text
    check (canal is null or canal in ('agencia', 'anuncio', 'web', 'referido', 'directo', 'sin_clasificar'));

-- =====================================================================
-- VISITAS DEL ESPACIO DE PLANTILLAS, EMBUDO POR CANAL Y SU PURGA
-- (la misma migración 20261209090000_visitas-espacio-y-embudo.sql)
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
-- GASTOS POR CANAL: LO QUE CUESTA TRAER CLIENTES
-- (la misma migración 20261210090000_gastos-canal.sql)
-- =====================================================================

create table if not exists public.gastos_canal (
  id            uuid primary key default gen_random_uuid(),
  canal         text not null
                  check (canal in ('agencia', 'anuncio', 'web', 'referido', 'directo')),
  agencia_id    uuid references public.agencias(id) on delete set null,
  plataforma    text check (plataforma is null or char_length(plataforma) <= 40),
  campana       text check (campana is null or char_length(campana) <= 120),
  desde         date not null,
  hasta         date not null,
  monto         numeric(12, 2) not null check (monto > 0),
  moneda        text not null default 'DOP' check (moneda in ('DOP', 'USD')),
  -- Pesos por dólar con que se convirtió. Obligatoria si el gasto es en USD.
  tasa_cambio   numeric(10, 4) check (tasa_cambio is null or tasa_cambio > 0),
  -- El gasto en pesos, ya convertido: lo que usan los reportes.
  monto_dop     numeric(12, 2) generated always as (
                  case when moneda = 'USD' then round(monto * tasa_cambio, 2) else monto end
                ) stored,
  nota          text check (nota is null or char_length(nota) <= 300),
  -- 'manual' o 'csv'. Las filas importadas llevan huella para no duplicarse.
  fuente        text not null default 'manual' check (fuente in ('manual', 'csv')),
  huella_importacion text,
  clave_idempotencia text,
  anulado_en    timestamptz,
  anulado_por   uuid,
  motivo_anulacion text check (motivo_anulacion is null or char_length(motivo_anulacion) <= 300),
  creado_por    uuid,
  creado_en     timestamptz not null default now(),
  constraint gastos_canal_periodo check (hasta >= desde),
  constraint gastos_canal_usd_con_tasa check (moneda = 'DOP' or tasa_cambio is not null),
  constraint gastos_canal_anulacion check (anulado_en is null or motivo_anulacion is not null)
);

create unique index if not exists gastos_canal_huella_idx
  on public.gastos_canal (huella_importacion) where huella_importacion is not null;
create unique index if not exists gastos_canal_idempotencia_idx
  on public.gastos_canal (clave_idempotencia) where clave_idempotencia is not null;
create index if not exists gastos_canal_periodo_idx on public.gastos_canal (desde, hasta);
create index if not exists gastos_canal_canal_idx on public.gastos_canal (canal, desde);

alter table public.gastos_canal enable row level security;

drop policy if exists "equipo acceso total gastos_canal" on public.gastos_canal;
create policy "equipo acceso total gastos_canal" on public.gastos_canal
  for all to authenticated
  using (public.es_del_equipo()) with check (public.es_del_equipo());

-- =====================================================================
-- ALERTAS DE CONTROL: AVISAR UNA VEZ POR CAUSA
-- (la misma migración 20261211090000_alertas-control.sql)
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
-- ECONOMÍA DE LA AGENCIA: PAQUETES, LIBRO DE CUPOS Y ABONOS
-- (la misma migración 20261212090000_agencias-cupos.sql)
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
-- PORTAL DE LA AGENCIA — CUENTAS, ACCESO Y VISTAS ACOTADAS
-- (la misma migración 20261213090000_portal-agencia.sql)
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
-- VENTAS DESDE EL PORTAL DE LA AGENCIA
-- (la misma migración 20261214090000_ventas-portal-agencia.sql)
-- =====================================================================

-- ---------- 1. ORIGEN DEL PEDIDO ----------

alter table public.pedidos drop constraint if exists pedidos_origen_check;
alter table public.pedidos
  add constraint pedidos_origen_check check (origen in ('equipo', 'catalogo', 'portal_agencia'));

-- ---------- 2. SOLICITUDES DE CUPOS ----------

create table if not exists public.solicitudes_cupos (
  id              uuid primary key default gen_random_uuid(),
  agencia_id      uuid not null references public.agencias(id) on delete restrict,
  plan            text not null check (plan in ('esencial', 'popular', 'premium', 'luxury')),
  cantidad        integer not null check (cantidad > 0 and cantidad <= 10000),
  nota            text check (nota is null or char_length(nota) <= 200),
  estado          text not null default 'pendiente' check (estado in ('pendiente', 'aprobada', 'rechazada')),
  motivo_rechazo  text check (motivo_rechazo is null or char_length(motivo_rechazo) <= 300),
  -- El paquete que se creó al aprobarla (sin clave foránea: el libro de cupos no se toca por aquí).
  paquete_id      uuid,
  creado_por      uuid,
  creado_en       timestamptz not null default now(),
  resuelta_en     timestamptz,
  resuelta_por    uuid,
  constraint solicitudes_cupos_rechazo check (estado <> 'rechazada' or (motivo_rechazo is not null and resuelta_en is not null)),
  constraint solicitudes_cupos_resuelta check (estado = 'pendiente' or resuelta_en is not null)
);

-- Una sola solicitud pendiente por agencia y plan: el botón no sirve para llenar la bandeja del equipo.
create unique index if not exists solicitudes_cupos_pendiente_idx
  on public.solicitudes_cupos (agencia_id, plan) where estado = 'pendiente';
create index if not exists solicitudes_cupos_agencia_idx on public.solicitudes_cupos (agencia_id, creado_en desc);

alter table public.solicitudes_cupos enable row level security;
drop policy if exists "equipo acceso total solicitudes_cupos" on public.solicitudes_cupos;
create policy "equipo acceso total solicitudes_cupos" on public.solicitudes_cupos
  for all to authenticated using (public.es_del_equipo()) with check (public.es_del_equipo());

-- ---------- 3. HISTORIAL DEL PRECIO DE VENTA ----------

create table if not exists public.precios_venta_historial (
  id                 uuid primary key default gen_random_uuid(),
  pedido_id          uuid not null references public.pedidos(id) on delete cascade,
  agencia_id         uuid references public.agencias(id) on delete set null,
  precio_anterior    numeric(12, 2),
  precio_nuevo       numeric(12, 2),
  origen             text not null check (origen in ('agencia', 'equipo')),
  cambiado_por       uuid,
  cambiado_por_email text,
  creado_en          timestamptz not null default now()
);

create index if not exists precios_venta_historial_pedido_idx on public.precios_venta_historial (pedido_id, creado_en);

alter table public.precios_venta_historial enable row level security;
drop policy if exists "equipo lee precios_venta_historial" on public.precios_venta_historial;
create policy "equipo lee precios_venta_historial" on public.precios_venta_historial
  for select to authenticated using (public.es_del_equipo());
drop policy if exists "equipo agrega precios_venta_historial" on public.precios_venta_historial;
create policy "equipo agrega precios_venta_historial" on public.precios_venta_historial
  for insert to authenticated with check (public.es_del_equipo());

-- Un historial que se puede reescribir no es un historial.
create or replace function public.precios_venta_historial_proteger()
returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    -- Cascada de un pedido que ya se eliminó (las claves foráneas corren después de borrar el padre).
    if not exists (select 1 from public.pedidos where id = old.pedido_id) then
      return old;
    end if;
  elsif tg_op = 'UPDATE' then
    -- `on delete set null` de la agencia: solo cambia `agencia_id` y solo a null, con la agencia ya borrada.
    if new.agencia_id is null and old.agencia_id is not null
       and not exists (select 1 from public.agencias where id = old.agencia_id)
       and (new.id, new.pedido_id, new.precio_anterior, new.precio_nuevo, new.origen, new.cambiado_por, new.cambiado_por_email, new.creado_en)
           is not distinct from
           (old.id, old.pedido_id, old.precio_anterior, old.precio_nuevo, old.origen, old.cambiado_por, old.cambiado_por_email, old.creado_en) then
      return new;
    end if;
  end if;
  raise exception 'El historial de precios de venta solo se agrega.' using errcode = 'P0001';
end;
$$;
drop trigger if exists precios_venta_historial_guardian on public.precios_venta_historial;
create trigger precios_venta_historial_guardian
  before update or delete on public.precios_venta_historial
  for each row execute function public.precios_venta_historial_proteger();

-- ---------- 4. PREFERENCIAS DE AVISOS DE LA AGENCIA ----------

alter table public.cuentas_agencia
  add column if not exists avisos jsonb not null default '{}'::jsonb;

-- ---------- 5. LA VISTA DE SOLICITUDES ----------

create or replace view public.v_solicitudes_agencia with (security_barrier = true) as
  select s.id, s.plan, s.cantidad, s.estado, s.motivo_rechazo, s.creado_en, s.resuelta_en
  from public.solicitudes_cupos s
  where s.agencia_id = public.mi_agencia_id();

revoke all on public.v_solicitudes_agencia from public, anon, authenticated;
grant select on public.v_solicitudes_agencia to authenticated;

-- =====================================================================
-- ACUERDO DE USO DE LAS AGENCIAS: ACEPTACIÓN REGISTRADA
-- (la misma migración 20261215090000_acuerdo-agencias.sql)
-- =====================================================================

alter table public.cuentas_agencia
  add column if not exists acuerdo_version text check (acuerdo_version is null or char_length(acuerdo_version) <= 40),
  add column if not exists acuerdo_aceptado_en timestamptz,
  add column if not exists acuerdo_aceptado_por uuid;

-- =====================================================================
-- ORIGEN «PAYPAL»: EL CLIENTE VOLVIÓ DE PAGAR EN INVIFTY WEB
-- (la misma migración 20261217090000_origen-paypal.sql)
-- =====================================================================
-- La lista completa se repite a propósito: reemplaza a la anterior entera.

alter table public.pedidos drop constraint if exists pedidos_origen_check;
alter table public.pedidos
  add constraint pedidos_origen_check check (origen in ('equipo', 'catalogo', 'portal_agencia', 'paypal'));

-- ---------- INVITADOS Y MESAS: participantes del cliente y mesas numeradas (20261218090000) ----------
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

-- ---------- DEMOS A AGENCIAS: control de cada demo que se les hace (20261219090000) ----------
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

-- ---------- ENLACES PRIVADOS PARA ENVIAR UNA PLANTILLA (20261220090000) ----------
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

-- ---------- EL WHATSAPP DEL CLIENTE YA NO ES OBLIGATORIO (20261221090000) ----------
alter table public.clientes alter column telefono drop not null;

-- Por si algún cliente quedó con el campo vacío: pasa a «sin número» (NULL) para no chocar en el índice.
update public.clientes set telefono = null where telefono is not null and btrim(telefono) = '';

-- ---------- ACCESO SENCILLO DEL ANFITRIÓN: usuario + PIN (20261222090000) ----------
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
