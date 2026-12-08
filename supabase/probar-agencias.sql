-- =====================================================================
-- PROBAR EL AISLAMIENTO DE LAS AGENCIAS (portal de la agencia, Fase 6)
-- =====================================================================
-- El entregable más crítico del plan: una agencia NO puede leer ni escribir
-- nada de otra, ni nada que no le toque (pagos del cliente, respuestas del
-- formulario, notas del equipo, correo y teléfono del cliente).
--
-- Se hace pasar por cada usuario con `set role authenticated` + los claims del
-- JWT —lo mismo que ve el RLS cuando esa persona entra por la API— y comprueba:
--   · cada agencia ve SOLO lo suyo, por las vistas acotadas;
--   · las vistas no tienen ninguna columna prohibida;
--   · NINGUNA tabla base devuelve filas a una agencia (salvo su propio acceso);
--   · no puede escribir en nada;
--   · una agencia suspendida o en pausa, una cuenta de cliente y alguien del
--     equipo NO entran por la puerta de la agencia; y anon no lee ni las vistas.
--
-- Todo dentro de UNA transacción que se revierte: no deja rastro. Todas las
-- filas deben decir ✅ OK; un ❌ FUGA significa que no se debe desplegar.
-- Uso: psql "$DB_URL" -At -f supabase/probar-agencias.sql
-- =====================================================================

begin;

create temp table resultados (orden serial, que text, estado text) on commit drop;
grant select, insert on resultados to authenticated, anon;
grant usage on sequence resultados_orden_seq to authenticated, anon;

-- Cuenta filas de una consulta SIN romperse: -1 = la base negó el acceso (también es «no ve»).
create or replace function public.zz_cuenta(consulta text) returns integer
language plpgsql security invoker as $$
declare n integer;
begin
  execute 'select count(*) from (' || consulta || ') t' into n;
  return n;
exception when others then
  return -1;
end $$;

-- ¿La sentencia se ejecutó? (false = la base la negó). A diferencia de zz_cuenta, devuelve
-- el valor de verdad: dentro de un count(*) Postgres descarta una función cuyo resultado no se usa.
create or replace function public.zz_ejecuta(sentencia text) returns boolean
language plpgsql security invoker as $$
declare v text;
begin
  execute sentencia into v;
  return true;
exception when others then
  return false;
end $$;

-- ¿Esta escritura se rechaza o no toca ninguna fila?
create or replace function public.zz_escritura_bloqueada(sentencia text) returns boolean
language plpgsql security invoker as $$
declare n integer;
begin
  execute sentencia;
  get diagnostics n = row_count;
  return n = 0;
exception when others then
  return true;
end $$;

-- ---------- Datos de mentira (como dueño de la base) ----------

insert into auth.users (id, email) values
  ('aa000000-0000-4000-8000-0000000000a1', 'a@agencias.invifty.test'),
  ('bb000000-0000-4000-8000-0000000000b1', 'b@agencias.invifty.test'),
  ('cc000000-0000-4000-8000-0000000000c1', 'suspendida@agencias.invifty.test'),
  ('dd000000-0000-4000-8000-0000000000d1', 'pausa@agencias.invifty.test'),
  ('ee000000-0000-4000-8000-0000000000e1', 'cliente@agencias.invifty.test'),
  ('ff000000-0000-4000-8000-0000000000f1', 'equipo@agencias.invifty.test');

insert into public.agencias (id, nombre, codigo, notas, activa) values
  ('a1a00000-0000-4000-8000-00000000a001', 'Agencia A', 'agencia-a-prueba', 'NOTA INTERNA DEL EQUIPO sobre A', true),
  ('b1b00000-0000-4000-8000-00000000b001', 'Agencia B', 'agencia-b-prueba', 'NOTA INTERNA DEL EQUIPO sobre B', true),
  ('c1c00000-0000-4000-8000-00000000c001', 'Agencia suspendida', 'agencia-susp-prueba', null, true),
  ('d1d00000-0000-4000-8000-00000000d001', 'Agencia en pausa', 'agencia-pausa-prueba', null, false);

insert into public.cuentas_agencia (id, agencia_id, usuario_id, email, estado) values
  ('a2a00000-0000-4000-8000-00000000a002', 'a1a00000-0000-4000-8000-00000000a001', 'aa000000-0000-4000-8000-0000000000a1', 'a@agencias.invifty.test', 'activa'),
  ('b2b00000-0000-4000-8000-00000000b002', 'b1b00000-0000-4000-8000-00000000b001', 'bb000000-0000-4000-8000-0000000000b1', 'b@agencias.invifty.test', 'activa'),
  ('c2c00000-0000-4000-8000-00000000c002', 'c1c00000-0000-4000-8000-00000000c001', 'cc000000-0000-4000-8000-0000000000c1', 'suspendida@agencias.invifty.test', 'suspendida'),
  ('d2d00000-0000-4000-8000-00000000d002', 'd1d00000-0000-4000-8000-00000000d001', 'dd000000-0000-4000-8000-0000000000d1', 'pausa@agencias.invifty.test', 'activa');
insert into public.miembros_agencia (cuenta_id, usuario_id, rol, email) values
  ('a2a00000-0000-4000-8000-00000000a002', 'aa000000-0000-4000-8000-0000000000a1', 'propietario', 'a@agencias.invifty.test'),
  ('b2b00000-0000-4000-8000-00000000b002', 'bb000000-0000-4000-8000-0000000000b1', 'propietario', 'b@agencias.invifty.test'),
  ('c2c00000-0000-4000-8000-00000000c002', 'cc000000-0000-4000-8000-0000000000c1', 'propietario', 'suspendida@agencias.invifty.test'),
  ('d2d00000-0000-4000-8000-00000000d002', 'dd000000-0000-4000-8000-0000000000d1', 'propietario', 'pausa@agencias.invifty.test');

insert into public.equipo (usuario_id, email, rol) values ('ff000000-0000-4000-8000-0000000000f1', 'equipo@agencias.invifty.test', 'admin');

insert into public.clientes (id, nombre, telefono, email) values
  ('a3a00000-0000-4000-8000-00000000a003', 'Cliente de A', '+18095550001', 'cliente-a@secreto.test'),
  ('b3b00000-0000-4000-8000-00000000b003', 'Cliente de B', '+18095550002', 'cliente-b@secreto.test'),
  ('d3d00000-0000-4000-8000-00000000d003', 'Cliente directo', '+18095550003', 'directo@secreto.test'),
  ('c3c00000-0000-4000-8000-00000000c003', 'Cliente de la suspendida', '+18095550004', null);

insert into public.pedidos (id, cliente_id, tipo_evento, plan, precio, estado, agencia_id, notas, precio_venta_agencia, costo_cupo, cupo_plan) values
  ('a4a00000-0000-4000-8000-00000000a004', 'a3a00000-0000-4000-8000-00000000a003', 'boda', 'popular', 2500, 'en_diseno', 'a1a00000-0000-4000-8000-00000000a001', 'NOTA INTERNA del pedido de A', 3000, 1500, 'popular'),
  ('b4b00000-0000-4000-8000-00000000b004', 'b3b00000-0000-4000-8000-00000000b003', 'boda', 'premium', 4000, 'nuevo', 'b1b00000-0000-4000-8000-00000000b001', 'NOTA INTERNA del pedido de B', null, null, null),
  ('d4d00000-0000-4000-8000-00000000d004', 'd3d00000-0000-4000-8000-00000000d003', 'boda', 'popular', 2500, 'nuevo', null, null, null, null, null),
  ('c4c00000-0000-4000-8000-00000000c004', 'c3c00000-0000-4000-8000-00000000c003', 'boda', 'popular', 2500, 'nuevo', 'c1c00000-0000-4000-8000-00000000c001', null, null, null, null);
insert into public.pagos (pedido_id, monto) values ('a4a00000-0000-4000-8000-00000000a004', 1000), ('b4b00000-0000-4000-8000-00000000b004', 1000);
insert into public.formularios (pedido_id, token, respuestas) values
  ('a4a00000-0000-4000-8000-00000000a004', 'tokena', '{"historia":"SECRETO de A"}'),
  ('b4b00000-0000-4000-8000-00000000b004', 'tokenb', '{"historia":"SECRETO de B"}');
insert into public.invitaciones (pedido_id, slug, plantilla, datos, estado, publicada_en) values
  ('a4a00000-0000-4000-8000-00000000a004', 'prueba-agencia-a', 'clasica', '{}', 'publicada', now()),
  ('b4b00000-0000-4000-8000-00000000b004', 'prueba-agencia-b', 'clasica', '{}', 'borrador', null);

-- Libro, paquetes y abonos de A y B (con notas internas que la agencia NO debe ver).
insert into public.agencia_movimientos (agencia_id, plan, delta, motivo, nota, clave_idempotencia) values
  ('a1a00000-0000-4000-8000-00000000a001', 'popular', 10, 'compra', 'NOTA INTERNA libro A', 'ag:a:1'),
  ('b1b00000-0000-4000-8000-00000000b001', 'popular', 5, 'compra', 'NOTA INTERNA libro B', 'ag:b:1');
insert into public.agencia_movimientos (agencia_id, plan, delta, motivo, pedido_id, autorizado, nota, clave_idempotencia) values
  ('a1a00000-0000-4000-8000-00000000a001', 'popular', -1, 'consumo', 'a4a00000-0000-4000-8000-00000000a004', false, 'MOTIVO INTERNO', 'ag:a:2');
insert into public.agencia_paquetes (agencia_id, plan, cantidad, precio_unitario, nota) values
  ('a1a00000-0000-4000-8000-00000000a001', 'popular', 10, 1500, 'NOTA INTERNA paquete A'),
  ('b1b00000-0000-4000-8000-00000000b001', 'popular', 5, 1500, 'NOTA INTERNA paquete B');
insert into public.historial_estados (entidad, entidad_id, estado_anterior, estado_nuevo, motivo, usuario_email) values
  ('pedido', 'a4a00000-0000-4000-8000-00000000a004', 'nuevo', 'en_diseno', 'MOTIVO INTERNO historial A', 'equipo@interno.test'),
  ('pedido', 'b4b00000-0000-4000-8000-00000000b004', 'nuevo', 'formulario_enviado', 'MOTIVO INTERNO historial B', 'equipo@interno.test');
insert into public.agencia_pagos (agencia_id, monto, nota) values
  ('a1a00000-0000-4000-8000-00000000a001', 5000, 'NOTA INTERNA abono A'),
  ('b1b00000-0000-4000-8000-00000000b001', 2000, 'NOTA INTERNA abono B');
insert into public.solicitudes_cupos (agencia_id, plan, cantidad, nota, creado_por) values
  ('a1a00000-0000-4000-8000-00000000a001', 'popular', 20, 'pedido de A', 'aa000000-0000-4000-8000-0000000000a1'),
  ('b1b00000-0000-4000-8000-00000000b001', 'popular', 50, 'pedido de B', 'bb000000-0000-4000-8000-0000000000b1');
insert into public.precios_venta_historial (pedido_id, agencia_id, precio_anterior, precio_nuevo, origen, cambiado_por_email) values
  ('a4a00000-0000-4000-8000-00000000a004', 'a1a00000-0000-4000-8000-00000000a001', null, 3000, 'agencia', 'a@agencias.invifty.test');
insert into public.demos_agencia (id, agencia_id, titulo, notas) values
  ('f1f00000-0000-4000-8000-00000000f001', 'a1a00000-0000-4000-8000-00000000a001', 'Demo para A', 'NOTA INTERNA demo A'),
  ('f2f00000-0000-4000-8000-00000000f002', 'b1b00000-0000-4000-8000-00000000b001', 'Demo para B', 'NOTA INTERNA demo B');
insert into public.demos_agencia_bitacora (demo_id, tipo, texto) values
  ('f1f00000-0000-4000-8000-00000000f001', 'nota', 'BITÁCORA INTERNA de A'),
  ('f2f00000-0000-4000-8000-00000000f002', 'nota', 'BITÁCORA INTERNA de B');
insert into public.plantillas_html (id, nombre, codigo_html, campos, valores) values
  ('f5f00000-0000-4000-8000-00000000f005', 'Plantilla con enlace', '', '[]', '{}');
insert into public.plantilla_enlaces (plantilla_id, token, etiqueta) values
  ('f5f00000-0000-4000-8000-00000000f005', 'ENLACEPRIVADODEPRUEBA0123456789a', 'Enlace interno de prueba');
insert into public.novedades (tipo, titulo) values ('prueba', 'Novedad interna');
insert into public.leads (nombre, telefono, tipo_evento, fuente, clave_idempotencia) values ('Lead interno', '+18095559999', 'boda', 'web', 'prueba-agencias-lead');

-- ---------- Como la AGENCIA A ----------
set local role authenticated;
select set_config('request.jwt.claim.sub', 'aa000000-0000-4000-8000-0000000000a1', true);
select set_config('request.jwt.claims', '{"sub":"aa000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);

insert into resultados (que, estado) values
  ('A: mi_agencia_id() es A',
   case when public.mi_agencia_id() = 'a1a00000-0000-4000-8000-00000000a001' then '✅ OK' else '❌ FALLA' end),
  ('A: v_mi_agencia devuelve solo A',
   case when public.zz_cuenta('select 1 from public.v_mi_agencia') = 1
         and public.zz_cuenta($$select 1 from public.v_mi_agencia where id = 'a1a00000-0000-4000-8000-00000000a001'$$) = 1 then '✅ OK' else '❌ FUGA' end),
  ('A: ve su pedido y NO el de B ni el directo',
   case when public.zz_cuenta('select 1 from public.v_pedidos_agencia') = 1
         and public.zz_cuenta($$select 1 from public.v_pedidos_agencia where id = 'a4a00000-0000-4000-8000-00000000a004'$$) = 1 then '✅ OK' else '❌ FUGA' end),
  ('A: su pedido trae el enlace de la invitación publicada',
   case when public.zz_cuenta($$select 1 from public.v_pedidos_agencia where invitacion_slug = 'prueba-agencia-a' and invitacion_estado = 'publicada'$$) = 1 then '✅ OK' else '❌ FALLA' end),
  ('A: ve su libro (2 movimientos) y no el de B',
   case when public.zz_cuenta('select 1 from public.v_cupos_agencia') = 2 then '✅ OK' else '❌ FUGA' end),
  ('A: en el libro se ve el cliente que gastó el cupo',
   case when public.zz_cuenta($$select 1 from public.v_cupos_agencia where cliente_nombre = 'Cliente de A'$$) = 1 then '✅ OK' else '❌ FALLA' end),
  ('A: ve la línea de tiempo de SU pedido y no la de B',
   case when public.zz_cuenta('select 1 from public.v_historial_agencia') = 1
         and public.zz_cuenta($$select 1 from public.v_historial_agencia where pedido_id = 'b4b00000-0000-4000-8000-00000000b004'$$) = 0 then '✅ OK' else '❌ FUGA' end),
  ('A: ve sus solicitudes de cupos y no las de B',
   case when public.zz_cuenta('select 1 from public.v_solicitudes_agencia') = 1
         and public.zz_cuenta($$select 1 from public.v_solicitudes_agencia where cantidad = 50$$) = 0 then '✅ OK' else '❌ FUGA' end),
  ('A: ve sus propias preferencias de avisos y no las de B',
   case when public.zz_cuenta('select avisos from public.cuentas_agencia') = 1 then '✅ OK' else '❌ FUGA' end),
  ('A: ve sus paquetes y abonos, solo los suyos',
   case when public.zz_cuenta('select 1 from public.v_paquetes_agencia') = 1
         and public.zz_cuenta('select 1 from public.v_abonos_agencia') = 1 then '✅ OK' else '❌ FUGA' end),
  ('A: ve SU cuenta y su fila de miembro, no las de B',
   case when public.zz_cuenta('select 1 from public.cuentas_agencia') = 1
         and public.zz_cuenta('select 1 from public.miembros_agencia') = 1 then '✅ OK' else '❌ FUGA' end);

-- Ninguna tabla base le devuelve filas (salvo su propio acceso).
do $$
declare t record; n integer; fugas text := '';
begin
  for t in select c.relname from pg_class c join pg_namespace s on s.oid = c.relnamespace
           where s.nspname = 'public' and c.relkind = 'r' and c.relname not in ('cuentas_agencia', 'miembros_agencia', 'resultados')
  loop
    n := public.zz_cuenta(format('select 1 from public.%I', t.relname));
    if n > 0 then fugas := fugas || ' ' || t.relname || '(' || n || ')'; end if;
  end loop;
  insert into resultados (que, estado) values
    ('A: NINGUNA tabla base le devuelve filas', case when fugas = '' then '✅ OK' else '❌ FUGA:' || fugas end);
end $$;

-- Las vistas no tienen ninguna columna que la tarjeta 0.5 prohíbe.
insert into resultados (que, estado)
select 'las vistas no exponen columnas prohibidas',
       case when not exists (
         select 1 from information_schema.columns
          where table_schema = 'public'
            and table_name in ('v_mi_agencia', 'v_pedidos_agencia', 'v_cupos_agencia', 'v_paquetes_agencia', 'v_abonos_agencia', 'v_historial_agencia', 'v_solicitudes_agencia')
            and column_name in ('notas', 'nota', 'telefono', 'email', 'respuestas', 'precio', 'contacto', 'datos', 'autorizado',
                                'cliente_id', 'agencia_id', 'token', 'usuario_id', 'motivo_anulacion', 'codigo_html', 'utm', 'canal', 'usuario_email', 'estado_anterior', 'creado_por', 'resuelta_por', 'paquete_id', 'cambiado_por'))
       then '✅ OK' else '❌ FUGA: ' || (select string_agg(table_name || '.' || column_name, ', ' order by table_name)
              from information_schema.columns where table_schema = 'public'
               and table_name in ('v_mi_agencia', 'v_pedidos_agencia', 'v_cupos_agencia', 'v_paquetes_agencia', 'v_abonos_agencia', 'v_historial_agencia', 'v_solicitudes_agencia')
               and column_name in ('notas', 'nota', 'telefono', 'email', 'respuestas', 'precio', 'contacto', 'datos', 'autorizado',
                                   'cliente_id', 'agencia_id', 'token', 'usuario_id', 'motivo_anulacion', 'codigo_html', 'utm', 'canal', 'usuario_email', 'estado_anterior', 'creado_por', 'resuelta_por', 'paquete_id', 'cambiado_por')) end;

-- No puede escribir nada: ni en las tablas ni a través de las vistas.
insert into resultados (que, estado) values
  ('A: no puede cambiar pedidos', case when public.zz_escritura_bloqueada($$update public.pedidos set precio_venta_agencia = 1$$) then '✅ OK' else '❌ FUGA' end),
  ('A: no puede escribir en el libro de cupos', case when public.zz_escritura_bloqueada($$insert into public.agencia_movimientos (agencia_id, plan, delta, motivo, clave_idempotencia) values ('a1a00000-0000-4000-8000-00000000a001','popular',100,'ajuste','intruso')$$) then '✅ OK' else '❌ FUGA' end),
  ('A: no puede crear paquetes ni abonos', case when public.zz_escritura_bloqueada($$insert into public.agencia_paquetes (agencia_id, plan, cantidad, precio_unitario) values ('a1a00000-0000-4000-8000-00000000a001','popular',100,0)$$)
                                              and public.zz_escritura_bloqueada($$insert into public.agencia_pagos (agencia_id, monto) values ('a1a00000-0000-4000-8000-00000000a001', 1)$$) then '✅ OK' else '❌ FUGA' end),
  ('A: no puede escribir a través de las vistas', case when public.zz_escritura_bloqueada($$update public.v_pedidos_agencia set precio_venta_agencia = 1$$)
                                                      and public.zz_escritura_bloqueada($$delete from public.v_cupos_agencia$$) then '✅ OK' else '❌ FUGA' end),
  ('A: no puede activar ni cambiar su propia cuenta', case when public.zz_escritura_bloqueada($$update public.cuentas_agencia set estado = 'activa', agencia_id = 'b1b00000-0000-4000-8000-00000000b001'$$)
                                                           and public.zz_escritura_bloqueada($$update public.miembros_agencia set cuenta_id = 'b2b00000-0000-4000-8000-00000000b002'$$)
                                                           and public.zz_escritura_bloqueada($$insert into public.miembros_agencia (cuenta_id, usuario_id) values ('b2b00000-0000-4000-8000-00000000b002','aa000000-0000-4000-8000-0000000000a1')$$) then '✅ OK' else '❌ FUGA' end),
  ('A: no puede leer ni escribir el cuaderno de demos a agencias',
   case when public.zz_cuenta('select 1 from public.demos_agencia') <= 0
         and public.zz_cuenta('select 1 from public.demos_agencia_bitacora') <= 0
         and public.zz_escritura_bloqueada($$update public.demos_agencia set notas = 'cambiada'$$)
         and public.zz_escritura_bloqueada($$insert into public.demos_agencia (agencia_id, titulo) values ('a1a00000-0000-4000-8000-00000000a001', 'Demo colada')$$)
        then '✅ OK' else '❌ FUGA' end),
  ('A: no puede aprobarse sus propias solicitudes ni crear otras', case when public.zz_escritura_bloqueada($$update public.solicitudes_cupos set estado = 'aprobada', resuelta_en = now()$$)
                                                                        and public.zz_escritura_bloqueada($$insert into public.solicitudes_cupos (agencia_id, plan, cantidad) values ('a1a00000-0000-4000-8000-00000000a001','luxury',999)$$)
                                                                        and public.zz_escritura_bloqueada($$update public.v_solicitudes_agencia set estado = 'aprobada'$$) then '✅ OK' else '❌ FUGA' end),
  ('A: no puede tocar el historial de precios ni sus avisos de otra agencia', case when public.zz_escritura_bloqueada($$insert into public.precios_venta_historial (pedido_id, origen, precio_nuevo) values ('a4a00000-0000-4000-8000-00000000a004','agencia',1)$$)
                                                                                    and public.zz_escritura_bloqueada($$update public.cuentas_agencia set avisos = '{"cupos_bajos": false}'$$) then '✅ OK' else '❌ FUGA' end),
  ('A: no puede mover su agencia en la ficha', case when public.zz_escritura_bloqueada($$update public.agencias set modelo = 'comision', credito_permitido = true, limite_credito = 9999$$) then '✅ OK' else '❌ FUGA' end);

-- ---------- Como la AGENCIA B ----------
select set_config('request.jwt.claim.sub', 'bb000000-0000-4000-8000-0000000000b1', true);
select set_config('request.jwt.claims', '{"sub":"bb000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
insert into resultados (que, estado) values
  ('B: ve solo lo suyo (1 pedido, 1 movimiento, 1 paquete, 1 abono)',
   case when public.zz_cuenta('select 1 from public.v_pedidos_agencia') = 1
         and public.zz_cuenta($$select 1 from public.v_pedidos_agencia where id = 'b4b00000-0000-4000-8000-00000000b004'$$) = 1
         and public.zz_cuenta('select 1 from public.v_cupos_agencia') = 1
         and public.zz_cuenta('select 1 from public.v_paquetes_agencia') = 1
         and public.zz_cuenta('select 1 from public.v_abonos_agencia') = 1 then '✅ OK' else '❌ FUGA' end),
  ('B: no ve nada de A ni por id directo',
   case when public.zz_cuenta($$select 1 from public.v_pedidos_agencia where id = 'a4a00000-0000-4000-8000-00000000a004'$$) = 0
         and public.zz_cuenta($$select 1 from public.v_mi_agencia where id = 'a1a00000-0000-4000-8000-00000000a001'$$) = 0 then '✅ OK' else '❌ FUGA' end);

-- ---------- Agencia SUSPENDIDA y agencia EN PAUSA ----------
select set_config('request.jwt.claim.sub', 'cc000000-0000-4000-8000-0000000000c1', true);
select set_config('request.jwt.claims', '{"sub":"cc000000-0000-4000-8000-0000000000c1","role":"authenticated"}', true);
insert into resultados (que, estado) values
  ('suspendida: no ve NADA en las vistas y mi_agencia_id() es null',
   case when public.mi_agencia_id() is null
         and public.zz_cuenta('select 1 from public.v_pedidos_agencia') = 0
         and public.zz_cuenta('select 1 from public.v_cupos_agencia') = 0
         and public.zz_cuenta('select 1 from public.v_mi_agencia') = 0 then '✅ OK' else '❌ FUGA' end),
  ('suspendida: sí ve su cuenta (para poder decírselo)',
   case when public.zz_cuenta('select 1 from public.cuentas_agencia where estado = ''suspendida''') = 1 then '✅ OK' else '❌ FALLA' end);
select set_config('request.jwt.claim.sub', 'dd000000-0000-4000-8000-0000000000d1', true);
select set_config('request.jwt.claims', '{"sub":"dd000000-0000-4000-8000-0000000000d1","role":"authenticated"}', true);
insert into resultados (que, estado) values
  ('agencia en pausa: no ve nada aunque su cuenta esté activa',
   case when public.mi_agencia_id() is null and public.zz_cuenta('select 1 from public.v_pedidos_agencia') = 0 then '✅ OK' else '❌ FUGA' end);

-- ---------- Una CUENTA DE CLIENTE y alguien del EQUIPO no entran por la puerta de la agencia ----------
reset role;
insert into public.cuentas_cliente (id, cliente_id, usuario_id, email, estado) values
  ('e2e00000-0000-4000-8000-00000000e002', 'a3a00000-0000-4000-8000-00000000a003', 'ee000000-0000-4000-8000-0000000000e1', 'cliente@agencias.invifty.test', 'activa');
insert into public.miembros_cuenta (cuenta_id, usuario_id, rol, email) values
  ('e2e00000-0000-4000-8000-00000000e002', 'ee000000-0000-4000-8000-0000000000e1', 'propietario', 'cliente@agencias.invifty.test');
set local role authenticated;
select set_config('request.jwt.claim.sub', 'ee000000-0000-4000-8000-0000000000e1', true);
select set_config('request.jwt.claims', '{"sub":"ee000000-0000-4000-8000-0000000000e1","role":"authenticated"}', true);
insert into resultados (que, estado) values
  ('un cliente del portal no entra a la agencia',
   case when public.mi_agencia_id() is null and public.zz_cuenta('select 1 from public.v_pedidos_agencia') = 0
         and public.zz_cuenta('select 1 from public.cuentas_agencia') = 0 then '✅ OK' else '❌ FUGA' end);
select set_config('request.jwt.claim.sub', 'ff000000-0000-4000-8000-0000000000f1', true);
select set_config('request.jwt.claims', '{"sub":"ff000000-0000-4000-8000-0000000000f1","role":"authenticated"}', true);
insert into resultados (que, estado) values
  ('alguien del equipo no es una agencia (usa las tablas, no las vistas)',
   case when public.mi_agencia_id() is null and public.zz_cuenta('select 1 from public.v_pedidos_agencia') = 0 then '✅ OK' else '❌ FUGA' end),
  ('el equipo sí ve las cuentas de agencia y todas las agencias',
   case when public.zz_cuenta('select 1 from public.cuentas_agencia') = 4 and public.zz_cuenta('select 1 from public.agencias') = 4 then '✅ OK' else '❌ FALLA' end);

-- ---------- Sin sesión (anon) ----------
reset role;
set local role anon;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claims', '{"role":"anon"}', true);
insert into resultados (que, estado) values
  ('anon no lee ninguna vista de agencia (permiso negado)',
   case when public.zz_cuenta('select 1 from public.v_pedidos_agencia') = -1
         and public.zz_cuenta('select 1 from public.v_cupos_agencia') = -1
         and public.zz_cuenta('select 1 from public.v_mi_agencia') = -1
         and public.zz_cuenta('select 1 from public.v_paquetes_agencia') = -1
         and public.zz_cuenta('select 1 from public.v_abonos_agencia') = -1 then '✅ OK' else '❌ FUGA' end),
  ('anon no puede llamar a mi_agencia_id()',
   case when not public.zz_ejecuta('select public.mi_agencia_id()::text') then '✅ OK' else '❌ FUGA' end),
  ('anon no ve cuentas ni miembros de agencia',
   case when public.zz_cuenta('select 1 from public.cuentas_agencia') <= 0 and public.zz_cuenta('select 1 from public.miembros_agencia') <= 0 then '✅ OK' else '❌ FUGA' end);

reset role;

-- ---------- El historial de precios: solo se agrega, pero se va con su pedido o su agencia ----------
insert into public.clientes (id, nombre, telefono) values ('e3e00000-0000-4000-8000-00000000e003', 'Cliente a borrar', '+18095550077');
insert into public.agencias (id, nombre, codigo) values ('e1e00000-0000-4000-8000-00000000e001', 'Agencia a borrar', 'zz-borrar');
insert into public.pedidos (id, cliente_id, tipo_evento, plan, precio, estado) values
  ('e4e00000-0000-4000-8000-00000000e004', 'e3e00000-0000-4000-8000-00000000e003', 'boda', 'popular', 2500, 'nuevo');
insert into public.precios_venta_historial (id, pedido_id, agencia_id, precio_anterior, precio_nuevo, origen) values
  ('e5e00000-0000-4000-8000-00000000e005', 'e4e00000-0000-4000-8000-00000000e004', 'e1e00000-0000-4000-8000-00000000e001', null, 100, 'equipo');
insert into resultados (que, estado) values
  ('el historial de precios no se reescribe ni se borra a mano',
   case when not public.zz_ejecuta($$update public.precios_venta_historial set precio_nuevo = 1 where id = 'e5e00000-0000-4000-8000-00000000e005' returning id::text$$)
         and not public.zz_ejecuta($$delete from public.precios_venta_historial where id = 'e5e00000-0000-4000-8000-00000000e005' returning id::text$$)
        then '✅ OK' else '❌ FALLA' end);
-- Eliminar la agencia desliga su historial (agencia_id → null) sin tocar el resto de la fila.
delete from public.agencias where id = 'e1e00000-0000-4000-8000-00000000e001';
insert into resultados (que, estado) values
  ('eliminar una agencia desliga su historial de precios sin reescribirlo',
   case when (select agencia_id is null and precio_nuevo = 100 from public.precios_venta_historial where id = 'e5e00000-0000-4000-8000-00000000e005') then '✅ OK' else '❌ FALLA' end);
-- Eliminar el pedido (derecho al borrado de datos) arrastra su historial.
delete from public.pedidos where id = 'e4e00000-0000-4000-8000-00000000e004';
insert into resultados (que, estado) values
  ('eliminar un pedido con historial de precios se puede (borrado de datos personales)',
   case when not exists (select 1 from public.precios_venta_historial where id = 'e5e00000-0000-4000-8000-00000000e005')
         and not exists (select 1 from public.pedidos where id = 'e4e00000-0000-4000-8000-00000000e004') then '✅ OK' else '❌ FALLA' end);

-- ---------- Demos a agencias: las reglas que protege la base (20261219090000) ----------
insert into resultados (que, estado) values
  ('demos: una demo sin agencia ni prospecto se rechaza',
   case when not public.zz_ejecuta($$insert into public.demos_agencia (titulo) values ('Huérfana') returning id::text$$) then '✅ OK' else '❌ FALLA' end),
  ('demos: un enlace que no es http(s) se rechaza',
   case when not public.zz_ejecuta($$insert into public.demos_agencia (prospecto, titulo, enlace) values ('Agencia X', 'Demo', 'javascript:alert(1)') returning id::text$$)
         and public.zz_ejecuta($$insert into public.demos_agencia (prospecto, titulo, enlace) values ('Agencia X', 'Demo', 'https://invifty.com/x') returning id::text$$)
        then '✅ OK' else '❌ FALLA' end),
  ('demos: un estado o un canal inventado se rechaza',
   case when not public.zz_ejecuta($$insert into public.demos_agencia (prospecto, titulo, estado) values ('Agencia X', 'Demo', 'inventado') returning id::text$$)
         and not public.zz_ejecuta($$insert into public.demos_agencia (prospecto, titulo, canal) values ('Agencia X', 'Demo', 'paloma') returning id::text$$)
        then '✅ OK' else '❌ FALLA' end);
-- Borrar una demo arrastra su bitácora; borrar su plantilla NO borra la demo.
insert into public.plantillas_html (id, nombre, codigo_html, campos, valores) values
  ('f3f00000-0000-4000-8000-00000000f003', 'Plantilla de prueba', '', '[]', '{}');
insert into public.demos_agencia (id, prospecto, titulo, plantilla_html_id) values
  ('f4f00000-0000-4000-8000-00000000f004', 'Agencia Y', 'Demo con plantilla', 'f3f00000-0000-4000-8000-00000000f003');
insert into public.demos_agencia_bitacora (demo_id, tipo, texto) values ('f4f00000-0000-4000-8000-00000000f004', 'nota', 'una nota');
delete from public.plantillas_html where id = 'f3f00000-0000-4000-8000-00000000f003';
insert into resultados (que, estado) values
  ('demos: borrar la plantilla deja la demo, sin plantilla',
   case when (select plantilla_html_id is null from public.demos_agencia where id = 'f4f00000-0000-4000-8000-00000000f004') then '✅ OK' else '❌ FALLA' end);
delete from public.demos_agencia where id = 'f4f00000-0000-4000-8000-00000000f004';
insert into resultados (que, estado) values
  ('demos: borrar la demo arrastra su bitácora',
   case when not exists (select 1 from public.demos_agencia_bitacora where demo_id = 'f4f00000-0000-4000-8000-00000000f004') then '✅ OK' else '❌ FALLA' end);

-- ---------- Enlaces privados de plantillas (20261220090000) ----------
insert into resultados (que, estado) values
  ('enlaces: solo el servidor puede sumar una apertura (ni anon ni authenticated)',
   case when has_function_privilege('service_role', 'public.registrar_vista_enlace(text)', 'execute')
         and not has_function_privilege('authenticated', 'public.registrar_vista_enlace(text)', 'execute')
         and not has_function_privilege('anon', 'public.registrar_vista_enlace(text)', 'execute')
        then '✅ OK' else '❌ FUGA' end),
  ('enlaces: una apertura suma al enlace vigente y no a uno revocado ni inexistente', 'pendiente');
-- La función y la lectura van en sentencias distintas: dentro de una sola, la lectura no vería el cambio.
create temp table zz_apertura on commit drop as
  select public.registrar_vista_enlace('ENLACEPRIVADODEPRUEBA0123456789a') as vigente,
         public.registrar_vista_enlace('NOEXISTEESTETOKENNOEXISTE01234567') as inexistente;
update resultados set estado =
  case when (select vigente and not inexistente from zz_apertura)
        and (select vistas = 1 and primera_vista_en is not null from public.plantilla_enlaces where token = 'ENLACEPRIVADODEPRUEBA0123456789a')
       then '✅ OK' else '❌ FALLA' end
 where que like 'enlaces: una apertura suma%';
update public.plantilla_enlaces set revocado_en = now() where token = 'ENLACEPRIVADODEPRUEBA0123456789a';
insert into resultados (que, estado) values
  ('enlaces: un enlace revocado ya no cuenta aperturas',
   case when not public.registrar_vista_enlace('ENLACEPRIVADODEPRUEBA0123456789a')
         and (select vistas = 1 from public.plantilla_enlaces where token = 'ENLACEPRIVADODEPRUEBA0123456789a')
        then '✅ OK' else '❌ FALLA' end),
  ('enlaces: un token mal formado se rechaza',
   case when not public.zz_ejecuta($$insert into public.plantilla_enlaces (plantilla_id, token, etiqueta) values ('f5f00000-0000-4000-8000-00000000f005', 'corto', 'Mal') returning id::text$$) then '✅ OK' else '❌ FALLA' end);
delete from public.plantillas_html where id = 'f5f00000-0000-4000-8000-00000000f005';
insert into resultados (que, estado) values
  ('enlaces: borrar la plantilla borra sus enlaces',
   case when not exists (select 1 from public.plantilla_enlaces where plantilla_id = 'f5f00000-0000-4000-8000-00000000f005') then '✅ OK' else '❌ FALLA' end);

-- ---------- Clientes sin WhatsApp (20261221090000) ----------
insert into public.clientes (id, nombre, telefono) values
  ('f6f00000-0000-4000-8000-00000000f006', 'Cliente sin número 1', null),
  ('f7f00000-0000-4000-8000-00000000f007', 'Cliente sin número 2', null),
  ('f8f00000-0000-4000-8000-00000000f008', 'Cliente con número', '18095550199');
insert into resultados (que, estado) values
  ('clientes: varios sin WhatsApp conviven (cada NULL es distinto)',
   case when (select count(*) from public.clientes where id in ('f6f00000-0000-4000-8000-00000000f006', 'f7f00000-0000-4000-8000-00000000f007') and telefono is null) = 2 then '✅ OK' else '❌ FALLA' end),
  ('clientes: dos con el MISMO número siguen sin poder existir',
   case when not public.zz_ejecuta($$insert into public.clientes (nombre, telefono) values ('Repetido', '18095550199') returning id::text$$) then '✅ OK' else '❌ FALLA' end),
  ('clientes: dos con el WhatsApp vacío («») chocarían, por eso se guardan como NULL',
   case when public.zz_ejecuta($$insert into public.clientes (nombre, telefono) values ('Vacío A', '') returning id::text$$)
         and not public.zz_ejecuta($$insert into public.clientes (nombre, telefono) values ('Vacío B', '') returning id::text$$)
        then '✅ OK' else '❌ FALLA' end);

select estado || ' — ' || que from resultados order by orden;

rollback;
