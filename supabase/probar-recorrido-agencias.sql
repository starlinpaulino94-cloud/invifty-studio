-- =====================================================================
-- RECORRIDO COMPLETO CON DOS AGENCIAS (tarjeta 7.5), contra la base real
-- =====================================================================
-- Simula, en una base de verdad, lo que hacen las acciones del servidor en el
-- recorrido: la agencia compra cupos, vende desde el portal (cliente + pedido +
-- formulario + cupo), el cliente llena el formulario, el equipo diseña y publica, un
-- pedido se cancela antes de diseñar (el cupo vuelve), la agencia pide más cupos y el
-- equipo los aprueba. Con DOS agencias a la vez, y al final comprueba:
--   · cero cruces: cada agencia ve solo lo suyo, por las vistas;
--   · cuadre en 0: cupos (libro) = comprados − vendidos; ganancia del portal = ganancia
--     del equipo; cada pedido consumió un cupo como máximo;
--   · la agencia ve su invitación publicada con su enlace;
--   · idempotencia: repetir la venta no duplica ni cobra dos cupos.
-- Una transacción que se revierte: no deja rastro. Todas las filas deben decir ✅ OK.
-- Uso: psql "$DB_URL" -At -f supabase/probar-recorrido-agencias.sql
-- =====================================================================

begin;

create temp table resultados (orden serial, que text, estado text) on commit drop;
grant select, insert on resultados to authenticated;
grant usage on sequence resultados_orden_seq to authenticated;

create or replace function public.zz_cuenta(consulta text) returns integer
language plpgsql security invoker as $$
declare n integer;
begin execute 'select count(*) from (' || consulta || ') t' into n; return n;
exception when others then return -1; end $$;

create or replace function public.zz_suma(consulta text) returns numeric
language plpgsql security invoker as $$
declare n numeric;
begin execute consulta into n; return coalesce(n, 0);
exception when others then return null; end $$;

-- ---------- Dos agencias con su acceso ----------
insert into auth.users (id, email) values
  ('a1000000-0000-4000-8000-0000000000a1', 'a@recorrido.test'),
  ('b1000000-0000-4000-8000-0000000000b1', 'b@recorrido.test');
insert into public.agencias (id, nombre, codigo) values
  ('aa100000-0000-4000-8000-00000000aa01', 'Agencia A', 'recorrido-a'),
  ('bb100000-0000-4000-8000-00000000bb01', 'Agencia B', 'recorrido-b');
insert into public.cuentas_agencia (id, agencia_id, usuario_id, email, estado) values
  ('aa200000-0000-4000-8000-00000000aa02', 'aa100000-0000-4000-8000-00000000aa01', 'a1000000-0000-4000-8000-0000000000a1', 'a@recorrido.test', 'activa'),
  ('bb200000-0000-4000-8000-00000000bb02', 'bb100000-0000-4000-8000-00000000bb01', 'b1000000-0000-4000-8000-0000000000b1', 'b@recorrido.test', 'activa');
insert into public.miembros_agencia (cuenta_id, usuario_id, rol, email) values
  ('aa200000-0000-4000-8000-00000000aa02', 'a1000000-0000-4000-8000-0000000000a1', 'propietario', 'a@recorrido.test'),
  ('bb200000-0000-4000-8000-00000000bb02', 'b1000000-0000-4000-8000-0000000000b1', 'propietario', 'b@recorrido.test');

-- ---------- 1. Compran cupos (paquete + libro): A 3 «popular», B 2 «popular» ----------
insert into public.agencia_paquetes (id, agencia_id, plan, cantidad, precio_unitario) values
  ('aa300000-0000-4000-8000-00000000aa03', 'aa100000-0000-4000-8000-00000000aa01', 'popular', 3, 1500),
  ('bb300000-0000-4000-8000-00000000bb03', 'bb100000-0000-4000-8000-00000000bb01', 'popular', 2, 1400);
insert into public.agencia_movimientos (agencia_id, plan, delta, motivo, paquete_id, clave_idempotencia) values
  ('aa100000-0000-4000-8000-00000000aa01', 'popular', 3, 'compra', 'aa300000-0000-4000-8000-00000000aa03', 'rec:a:compra'),
  ('bb100000-0000-4000-8000-00000000bb01', 'popular', 2, 'compra', 'bb300000-0000-4000-8000-00000000bb03', 'rec:b:compra');

-- ---------- 2. Venta desde el portal (lo que hace nuevaVentaAgencia) ----------
-- Agencia A vende 2 (Ana, Beto); agencia B vende 2 (Carla, Dani).
insert into public.clientes (id, nombre, telefono, como_nos_conocio) values
  ('c1000000-0000-4000-8000-00000000c001', 'Ana', '18095550001', 'Agencia: Agencia A'),
  ('c2000000-0000-4000-8000-00000000c002', 'Beto', '18095550002', 'Agencia: Agencia A'),
  ('c3000000-0000-4000-8000-00000000c003', 'Carla', '18095550003', 'Agencia: Agencia B'),
  ('c4000000-0000-4000-8000-00000000c004', 'Dani', '18095550004', 'Agencia: Agencia B');

insert into public.pedidos (id, cliente_id, tipo_evento, plan, precio, precio_venta_agencia, estado, origen, agencia_id, canal, canal_detalle, clave_eleccion) values
  ('d1000000-0000-4000-8000-00000000d001', 'c1000000-0000-4000-8000-00000000c001', 'boda', 'popular', 0, 2500, 'nuevo', 'portal_agencia', 'aa100000-0000-4000-8000-00000000aa01', 'agencia', 'Agencia A', 'portal:aa:k1'),
  ('d2000000-0000-4000-8000-00000000d002', 'c2000000-0000-4000-8000-00000000c002', 'xv_anos', 'popular', 0, 3000, 'nuevo', 'portal_agencia', 'aa100000-0000-4000-8000-00000000aa01', 'agencia', 'Agencia A', 'portal:aa:k2'),
  ('d3000000-0000-4000-8000-00000000d003', 'c3000000-0000-4000-8000-00000000c003', 'boda', 'popular', 0, 2000, 'nuevo', 'portal_agencia', 'bb100000-0000-4000-8000-00000000bb01', 'agencia', 'Agencia B', 'portal:bb:k1'),
  ('d4000000-0000-4000-8000-00000000d004', 'c4000000-0000-4000-8000-00000000c004', 'boda', 'popular', 0, null, 'nuevo', 'portal_agencia', 'bb100000-0000-4000-8000-00000000bb01', 'agencia', 'Agencia B', 'portal:bb:k2');

-- Formulario y cupo, en ese orden (el cupo se descuenta y el pedido congela su costo).
insert into public.formularios (pedido_id, token) values
  ('d1000000-0000-4000-8000-00000000d001', 'rec-t1'), ('d2000000-0000-4000-8000-00000000d002', 'rec-t2'),
  ('d3000000-0000-4000-8000-00000000d003', 'rec-t3'), ('d4000000-0000-4000-8000-00000000d004', 'rec-t4');
insert into public.agencia_movimientos (agencia_id, plan, delta, motivo, pedido_id, clave_idempotencia) values
  ('aa100000-0000-4000-8000-00000000aa01', 'popular', -1, 'consumo', 'd1000000-0000-4000-8000-00000000d001', 'consumo:d1:1'),
  ('aa100000-0000-4000-8000-00000000aa01', 'popular', -1, 'consumo', 'd2000000-0000-4000-8000-00000000d002', 'consumo:d2:1'),
  ('bb100000-0000-4000-8000-00000000bb01', 'popular', -1, 'consumo', 'd3000000-0000-4000-8000-00000000d003', 'consumo:d3:1'),
  ('bb100000-0000-4000-8000-00000000bb01', 'popular', -1, 'consumo', 'd4000000-0000-4000-8000-00000000d004', 'consumo:d4:1');
update public.pedidos set cupo_plan = 'popular', costo_cupo = 1500, estado = 'formulario_enviado'
  where id in ('d1000000-0000-4000-8000-00000000d001', 'd2000000-0000-4000-8000-00000000d002');
update public.pedidos set cupo_plan = 'popular', costo_cupo = 1400, estado = 'formulario_enviado'
  where id in ('d3000000-0000-4000-8000-00000000d003', 'd4000000-0000-4000-8000-00000000d004');

-- Idempotencia: repetir la venta (misma clave) no duplica el pedido ni gasta otro cupo.
do $$ begin
  begin
    insert into public.pedidos (cliente_id, tipo_evento, plan, precio, estado, origen, agencia_id, clave_eleccion)
    values ('c1000000-0000-4000-8000-00000000c001', 'boda', 'popular', 0, 'nuevo', 'portal_agencia', 'aa100000-0000-4000-8000-00000000aa01', 'portal:aa:k1');
    insert into resultados (que, estado) values ('repetir la venta no duplica el pedido', '❌ FUGA: lo duplicó');
  exception when unique_violation then
    insert into resultados (que, estado) values ('repetir la venta no duplica el pedido', '✅ OK');
  end;
  begin
    insert into public.agencia_movimientos (agencia_id, plan, delta, motivo, pedido_id, clave_idempotencia)
    values ('aa100000-0000-4000-8000-00000000aa01', 'popular', -1, 'consumo', 'd1000000-0000-4000-8000-00000000d001', 'consumo:d1:2');
    insert into resultados (que, estado) values ('un pedido no gasta dos cupos', '❌ FUGA: gastó dos');
  exception when others then
    insert into resultados (que, estado) values ('un pedido no gasta dos cupos', '✅ OK');
  end;
end $$;

-- ---------- 3. El cliente llena, el equipo diseña y publica (solo el pedido de Ana, A) ----------
update public.formularios set estado = 'completado', fecha_completado = now(), respuestas = '{"historia":"SECRETO de Ana"}' where token = 'rec-t1';
update public.pedidos set estado = 'formulario_completado' where id = 'd1000000-0000-4000-8000-00000000d001';
update public.pedidos set estado = 'en_diseno' where id = 'd1000000-0000-4000-8000-00000000d001';
insert into public.historial_estados (entidad, entidad_id, estado_anterior, estado_nuevo) values
  ('pedido', 'd1000000-0000-4000-8000-00000000d001', 'formulario_enviado', 'formulario_completado'),
  ('pedido', 'd1000000-0000-4000-8000-00000000d001', 'formulario_completado', 'en_diseno');
insert into public.invitaciones (pedido_id, slug, plantilla, datos, estado, publicada_en)
  values ('d1000000-0000-4000-8000-00000000d001', 'recorrido-ana', 'clasica', '{}', 'publicada', now());
update public.pedidos set estado = 'activa' where id = 'd1000000-0000-4000-8000-00000000d001';

-- ---------- 4. Dani (B) cancela ANTES de diseñar: el cupo vuelve ----------
update public.pedidos set estado = 'cancelado', cupo_plan = null, costo_cupo = null where id = 'd4000000-0000-4000-8000-00000000d004';
insert into public.agencia_movimientos (agencia_id, plan, delta, motivo, pedido_id, clave_idempotencia) values
  ('bb100000-0000-4000-8000-00000000bb01', 'popular', 1, 'devolucion', 'd4000000-0000-4000-8000-00000000d004', 'devolucion:d4:1');

-- ---------- 5. A pide más cupos y el equipo aprueba (7.4) ----------
insert into public.solicitudes_cupos (agencia_id, plan, cantidad, nota) values ('aa100000-0000-4000-8000-00000000aa01', 'popular', 10, 'para diciembre');
do $$ begin
  begin
    insert into public.solicitudes_cupos (agencia_id, plan, cantidad) values ('aa100000-0000-4000-8000-00000000aa01', 'popular', 99);
    insert into resultados (que, estado) values ('una sola solicitud pendiente por agencia y plan', '❌ FUGA');
  exception when unique_violation then
    insert into resultados (que, estado) values ('una sola solicitud pendiente por agencia y plan', '✅ OK');
  end;
end $$;
-- Aprobar: se reclama la solicitud, se crea el paquete y se suman los cupos.
insert into public.agencia_paquetes (id, agencia_id, plan, cantidad, precio_unitario) values
  ('aa300000-0000-4000-8000-00000000aa04', 'aa100000-0000-4000-8000-00000000aa01', 'popular', 10, 1500);
insert into public.agencia_movimientos (agencia_id, plan, delta, motivo, paquete_id, clave_idempotencia) values
  ('aa100000-0000-4000-8000-00000000aa01', 'popular', 10, 'compra', 'aa300000-0000-4000-8000-00000000aa04', 'rec:a:compra2');
update public.solicitudes_cupos set estado = 'aprobada', resuelta_en = now(), paquete_id = 'aa300000-0000-4000-8000-00000000aa04'
  where agencia_id = 'aa100000-0000-4000-8000-00000000aa01' and estado = 'pendiente';

-- ---------- CUADRE (como dueño de la base: lo que el equipo ve) ----------
insert into resultados (que, estado) values
  ('cuadre A: saldo del libro = comprado − vendido (3 + 10 − 2 = 11)',
   case when (select sum(delta) from public.agencia_movimientos where agencia_id = 'aa100000-0000-4000-8000-00000000aa01' and plan = 'popular') = 11 then '✅ OK' else '❌ NO CUADRA' end),
  ('cuadre B: saldo del libro = comprado − vendido + devuelto (2 − 2 + 1 = 1)',
   case when (select sum(delta) from public.agencia_movimientos where agencia_id = 'bb100000-0000-4000-8000-00000000bb01' and plan = 'popular') = 1 then '✅ OK' else '❌ NO CUADRA' end),
  ('cada pedido tiene a lo sumo un cupo gastado (neto entre −1 y 0)',
   case when not exists (select 1 from public.agencia_movimientos where pedido_id is not null group by pedido_id having sum(delta) < -1 or sum(delta) > 0) then '✅ OK' else '❌ NO CUADRA' end),
  ('los pedidos con cupo en el pedido coinciden con el libro (uno a uno)',
   case when not exists (
     select 1 from public.pedidos p
      where p.agencia_id is not null
        and (p.cupo_plan is not null) <> (coalesce((select sum(delta) from public.agencia_movimientos m where m.pedido_id = p.id), 0) = -1)
   ) then '✅ OK' else '❌ NO CUADRA' end);

-- ---------- Lo que ve CADA agencia, con su sesión ----------
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a1000000-0000-4000-8000-0000000000a1', true);
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
insert into resultados (que, estado) values
  ('A ve sus 2 invitaciones y ninguna de B',
   case when public.zz_cuenta('select 1 from public.v_pedidos_agencia') = 2
         and public.zz_cuenta($$select 1 from public.v_pedidos_agencia where cliente_nombre in ('Carla','Dani')$$) = 0 then '✅ OK' else '❌ FUGA' end),
  ('A ve su invitación PUBLICADA con su enlace',
   case when public.zz_cuenta($$select 1 from public.v_pedidos_agencia where cliente_nombre = 'Ana' and invitacion_estado = 'publicada' and invitacion_slug = 'recorrido-ana'$$) = 1 then '✅ OK' else '❌ FALLA' end),
  ('A ve la línea de tiempo de Ana (sin motivos internos)',
   case when public.zz_cuenta('select 1 from public.v_historial_agencia') = 2 then '✅ OK' else '❌ FALLA' end),
  ('A ve su solicitud APROBADA',
   case when public.zz_cuenta($$select 1 from public.v_solicitudes_agencia where estado = 'aprobada' and cantidad = 10$$) = 1 then '✅ OK' else '❌ FALLA' end),
  ('A ve su libro (2 compras y 2 ventas = 4 movimientos) y su saldo de 11',
   case when public.zz_cuenta('select 1 from public.v_cupos_agencia') = 4 and public.zz_suma('select sum(delta) from public.v_cupos_agencia') = 11 then '✅ OK' else '❌ NO CUADRA' end),
  ('ganancia de A en su portal = (2500−1500) + (3000−1500) = 2500',
   case when public.zz_suma('select sum(precio_venta_agencia - costo_cupo) from public.v_pedidos_agencia where cupo_plan is not null and precio_venta_agencia is not null') = 2500 then '✅ OK' else '❌ NO CUADRA' end),
  ('A no ve las respuestas del formulario de su cliente (no está en ninguna vista)',
   case when public.zz_cuenta('select 1 from public.formularios') <= 0 then '✅ OK' else '❌ FUGA' end);

select set_config('request.jwt.claim.sub', 'b1000000-0000-4000-8000-0000000000b1', true);
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
insert into resultados (que, estado) values
  ('B ve sus 2 invitaciones (una cancelada) y ninguna de A',
   case when public.zz_cuenta('select 1 from public.v_pedidos_agencia') = 2
         and public.zz_cuenta($$select 1 from public.v_pedidos_agencia where cliente_nombre in ('Ana','Beto')$$) = 0 then '✅ OK' else '❌ FUGA' end),
  ('B no ve ninguna solicitud ni historial de A',
   case when public.zz_cuenta('select 1 from public.v_solicitudes_agencia') = 0 and public.zz_cuenta('select 1 from public.v_historial_agencia') = 0 then '✅ OK' else '❌ FUGA' end),
  ('B recuperó el cupo de Dani: saldo 1',
   case when public.zz_suma('select sum(delta) from public.v_cupos_agencia') = 1 then '✅ OK' else '❌ NO CUADRA' end),
  ('ganancia de B = solo lo que tiene precio y cupo gastado: Carla 2000−1400 = 600',
   case when public.zz_suma('select sum(precio_venta_agencia - costo_cupo) from public.v_pedidos_agencia where cupo_plan is not null and precio_venta_agencia is not null') = 600 then '✅ OK' else '❌ NO CUADRA' end);

reset role;
select estado || ' — ' || que from resultados order by orden;

rollback;
