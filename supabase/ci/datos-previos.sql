-- =====================================================================
-- DATOS DE «PRODUCCIÓN DE HOY» PARA EL ENSAYO DE MIGRACIÓN
-- =====================================================================
-- Se cargan sobre el esquema ANTERIOR a los canales (esquema-previo-a-canales.sql) para comprobar
-- que las migraciones nuevas no pierden ni cambian ningún dato existente. Datos inventados,
-- pero con la forma de los reales: clientes con y sin agencia, pedidos en todos los estados,
-- pagos, formularios, invitaciones, leads, historial y auditoría.
-- =====================================================================

insert into public.agencias (id, nombre, codigo, activa) values
  ('a0000000-0000-4000-8000-0000000000a1', 'Agencia ensayo uno', 'ensayo-uno', true),
  ('a0000000-0000-4000-8000-0000000000a2', 'Agencia ensayo dos', 'ensayo-dos', false);

insert into public.clientes (id, nombre, telefono, email, como_nos_conocio)
select ('c0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'Cliente ' || n, '1809555' || lpad(n::text, 4, '0'),
       case when n % 3 = 0 then 'c' || n || '@ejemplo.test' end, case when n % 2 = 0 then 'Instagram' else 'Referido' end
from generate_series(1, 60) n;

insert into public.pedidos (id, cliente_id, tipo_evento, plan, precio, estado, origen, agencia_id, notas, creado_en)
select ('d0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
       ('c0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
       (array['boda','xv_anos','cumpleanos','bautizo'])[1 + n % 4],
       (array['esencial','popular','premium','luxury'])[1 + n % 4],
       (array[1200, 2500, 4000, 6500])[1 + n % 4],
       (array['nuevo','formulario_enviado','formulario_completado','en_diseno','revision_cliente','entregada','activa','vencida','cancelado'])[1 + n % 9],
       case when n % 5 = 0 then 'catalogo' else 'equipo' end,
       case when n % 5 = 0 then 'a0000000-0000-4000-8000-0000000000a1'::uuid when n % 11 = 0 then 'a0000000-0000-4000-8000-0000000000a2'::uuid end,
       case when n % 7 = 0 then 'Nota interna del pedido ' || n end,
       now() - (n || ' days')::interval
from generate_series(1, 60) n;

insert into public.pagos (pedido_id, monto, tipo, metodo)
select ('d0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 1000 + n, 'pago', 'transferencia' from generate_series(1, 45) n;
insert into public.formularios (pedido_id, token, respuestas)
select ('d0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'ensayo-token-' || n, jsonb_build_object('historia', 'Respuesta ' || n) from generate_series(1, 40) n;
insert into public.invitaciones (pedido_id, slug, plantilla, datos, estado)
select ('d0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'ensayo-inv-' || n, 'clasica', '{}', case when n % 2 = 0 then 'publicada' else 'borrador' end from generate_series(1, 25) n;
insert into public.leads (nombre, telefono, tipo_evento, fuente, clave_idempotencia)
select 'Lead ' || n, '1829555' || lpad(n::text, 4, '0'), 'boda', (array['web','instagram','referido'])[1 + n % 3], 'ensayo-lead-' || n from generate_series(1, 30) n;
insert into public.historial_estados (entidad, entidad_id, estado_anterior, estado_nuevo)
select 'pedido', ('d0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'nuevo', 'formulario_enviado' from generate_series(1, 50) n;
insert into public.auditoria (accion, entidad, entidad_id, usuario_email, detalles)
select 'pedido:editar', 'pedido', ('d0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'equipo@ejemplo.test', jsonb_build_object('precio', n) from generate_series(1, 30) n;
insert into public.novedades (tipo, titulo) select 'plantilla_elegida', 'Novedad ' || n from generate_series(1, 10) n;
