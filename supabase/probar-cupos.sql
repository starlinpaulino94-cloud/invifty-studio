-- =====================================================================
-- PROBAR LAS REGLAS DEL LIBRO DE CUPOS (en la base, no solo en pantalla)
-- =====================================================================
-- Corre las reglas que protegen el dinero de las agencias contra la base real:
--   · el libro solo se agrega (UPDATE, DELETE y TRUNCATE se rechazan);
--   · el saldo de un plan no baja de cero (salvo crédito o autorización);
--   · un pedido consume UN cupo como máximo y solo devuelve lo que consumió;
--   · la misma clave de idempotencia no se aplica dos veces.
--
-- Crea una agencia y un pedido de mentira dentro de UNA transacción y la
-- revierte al final: no deja rastro. Todas las filas deben decir ✅ OK.
-- Uso: psql "$DB_URL" -At -f supabase/probar-cupos.sql
-- =====================================================================

begin;

create temp table resultados (orden serial, que text, estado text) on commit drop;

insert into public.agencias (id, nombre, codigo)
values ('aaaaaaaa-0000-4000-8000-00000000aa01', 'Agencia de prueba de cupos', 'prueba-cupos');
insert into public.clientes (id, nombre, telefono)
values ('cccccccc-0000-4000-8000-00000000cc01', 'Cliente de prueba de cupos', '8095550000');
insert into public.pedidos (id, cliente_id, tipo_evento, plan, agencia_id)
values ('dddddddd-0000-4000-8000-00000000dd01', 'cccccccc-0000-4000-8000-00000000cc01', 'boda', 'popular', 'aaaaaaaa-0000-4000-8000-00000000aa01'),
       ('dddddddd-0000-4000-8000-00000000dd02', 'cccccccc-0000-4000-8000-00000000cc01', 'boda', 'popular', 'aaaaaaaa-0000-4000-8000-00000000aa01');

-- Una compra de 2 cupos «popular».
insert into public.agencia_movimientos (agencia_id, plan, delta, motivo, clave_idempotencia)
values ('aaaaaaaa-0000-4000-8000-00000000aa01', 'popular', 2, 'compra', 'prueba:compra:1');

insert into resultados (que, estado)
select 'la compra suma al saldo',
       case when (select coalesce(sum(delta), 0) from public.agencia_movimientos where agencia_id = 'aaaaaaaa-0000-4000-8000-00000000aa01' and plan = 'popular') = 2
            then '✅ OK' else '❌ FALLA' end;

-- Un consumo con saldo es válido.
insert into public.agencia_movimientos (agencia_id, plan, delta, motivo, pedido_id, clave_idempotencia)
values ('aaaaaaaa-0000-4000-8000-00000000aa01', 'popular', -1, 'consumo', 'dddddddd-0000-4000-8000-00000000dd01', 'prueba:consumo:1');
insert into resultados (que, estado)
select 'consumir con saldo funciona y deja 1',
       case when (select sum(delta) from public.agencia_movimientos where agencia_id = 'aaaaaaaa-0000-4000-8000-00000000aa01' and plan = 'popular') = 1
            then '✅ OK' else '❌ FALLA' end;

-- Cada regla de «debe fallar» va en su propio bloque: si NO falla, es un ❌.
do $$ begin
  begin
    insert into public.agencia_movimientos (agencia_id, plan, delta, motivo, pedido_id, clave_idempotencia)
    values ('aaaaaaaa-0000-4000-8000-00000000aa01', 'popular', -1, 'consumo', 'dddddddd-0000-4000-8000-00000000dd01', 'prueba:consumo:2');
    insert into resultados (que, estado) values ('un pedido NO puede consumir dos cupos', '❌ FUGA: lo permitió');
  exception when others then
    insert into resultados (que, estado) values ('un pedido NO puede consumir dos cupos', '✅ OK');
  end;
end $$;

do $$ begin
  begin
    insert into public.agencia_movimientos (agencia_id, plan, delta, motivo, pedido_id, clave_idempotencia)
    values ('aaaaaaaa-0000-4000-8000-00000000aa01', 'popular', 1, 'devolucion', 'dddddddd-0000-4000-8000-00000000dd02', 'prueba:devolucion:otro');
    insert into resultados (que, estado) values ('no se devuelve un cupo que el pedido no consumió', '❌ FUGA: lo permitió');
  exception when others then
    insert into resultados (que, estado) values ('no se devuelve un cupo que el pedido no consumió', '✅ OK');
  end;
end $$;

do $$ begin
  begin
    insert into public.agencia_movimientos (agencia_id, plan, delta, motivo, clave_idempotencia)
    values ('aaaaaaaa-0000-4000-8000-00000000aa01', 'popular', 1, 'ajuste', 'prueba:compra:1');
    insert into resultados (que, estado) values ('la misma clave de idempotencia no se aplica dos veces', '❌ FUGA: lo permitió');
  exception when unique_violation then
    insert into resultados (que, estado) values ('la misma clave de idempotencia no se aplica dos veces', '✅ OK');
  end;
end $$;

-- Devolver lo consumido es válido y deja el neto en 0.
insert into public.agencia_movimientos (agencia_id, plan, delta, motivo, pedido_id, clave_idempotencia)
values ('aaaaaaaa-0000-4000-8000-00000000aa01', 'popular', 1, 'devolucion', 'dddddddd-0000-4000-8000-00000000dd01', 'prueba:devolucion:1');
insert into resultados (que, estado)
select 'devolver lo consumido deja el pedido en 0 y la agencia en 2',
       case when (select sum(delta) from public.agencia_movimientos where pedido_id = 'dddddddd-0000-4000-8000-00000000dd01') = 0
             and (select sum(delta) from public.agencia_movimientos where agencia_id = 'aaaaaaaa-0000-4000-8000-00000000aa01' and plan = 'popular') = 2
            then '✅ OK' else '❌ FALLA' end;

-- Gastar los 2 y pedir un tercero sin saldo: debe fallar.
insert into public.agencia_movimientos (agencia_id, plan, delta, motivo, clave_idempotencia)
values ('aaaaaaaa-0000-4000-8000-00000000aa01', 'popular', -2, 'ajuste', 'prueba:ajuste:vaciar');
do $$ begin
  begin
    insert into public.agencia_movimientos (agencia_id, plan, delta, motivo, pedido_id, clave_idempotencia)
    values ('aaaaaaaa-0000-4000-8000-00000000aa01', 'popular', -1, 'consumo', 'dddddddd-0000-4000-8000-00000000dd02', 'prueba:consumo:sinsaldo');
    insert into resultados (que, estado) values ('sin saldo y sin crédito el consumo se rechaza', '❌ FUGA: lo permitió');
  exception when others then
    insert into resultados (que, estado) values ('sin saldo y sin crédito el consumo se rechaza', '✅ OK');
  end;
end $$;

-- Con autorización del equipo sí puede quedar en negativo.
insert into public.agencia_movimientos (agencia_id, plan, delta, motivo, pedido_id, autorizado, clave_idempotencia)
values ('aaaaaaaa-0000-4000-8000-00000000aa01', 'popular', -1, 'consumo', 'dddddddd-0000-4000-8000-00000000dd02', true, 'prueba:consumo:autorizado');
insert into resultados (que, estado)
select 'con autorización explícita el saldo puede quedar en −1',
       case when (select sum(delta) from public.agencia_movimientos where agencia_id = 'aaaaaaaa-0000-4000-8000-00000000aa01' and plan = 'popular') = -1
            then '✅ OK' else '❌ FALLA' end;

-- Con crédito (límite 2) otro plan puede deber hasta 2, no 3.
update public.agencias set credito_permitido = true, limite_credito = 2 where id = 'aaaaaaaa-0000-4000-8000-00000000aa01';
insert into public.agencia_movimientos (agencia_id, plan, delta, motivo, clave_idempotencia) values
  ('aaaaaaaa-0000-4000-8000-00000000aa01', 'esencial', -1, 'ajuste', 'prueba:credito:1'),
  ('aaaaaaaa-0000-4000-8000-00000000aa01', 'esencial', -1, 'ajuste', 'prueba:credito:2');
do $$ begin
  begin
    insert into public.agencia_movimientos (agencia_id, plan, delta, motivo, clave_idempotencia)
    values ('aaaaaaaa-0000-4000-8000-00000000aa01', 'esencial', -1, 'ajuste', 'prueba:credito:3');
    insert into resultados (que, estado) values ('el crédito tiene tope', '❌ FUGA: lo permitió');
  exception when others then
    insert into resultados (que, estado) values ('el crédito tiene tope', '✅ OK');
  end;
end $$;

-- Cambio de plan: sale el cupo del plan viejo (+1) y entra el del nuevo (−1) para el MISMO pedido.
insert into public.agencia_movimientos (agencia_id, plan, delta, motivo, clave_idempotencia) values
  ('aaaaaaaa-0000-4000-8000-00000000aa01', 'premium', 3, 'cortesia', 'prueba:premium:cortesia');
insert into public.agencia_movimientos (agencia_id, plan, delta, motivo, pedido_id, clave_idempotencia) values
  ('aaaaaaaa-0000-4000-8000-00000000aa01', 'popular', 1, 'cambio_plan', 'dddddddd-0000-4000-8000-00000000dd02', 'prueba:cambio:sale'),
  ('aaaaaaaa-0000-4000-8000-00000000aa01', 'premium', -1, 'cambio_plan', 'dddddddd-0000-4000-8000-00000000dd02', 'prueba:cambio:entra');
insert into resultados (que, estado)
select 'cambio de plan: el pedido sigue con UN cupo, ahora del plan nuevo',
       case when (select sum(delta) from public.agencia_movimientos where pedido_id = 'dddddddd-0000-4000-8000-00000000dd02') = -1
             and (select sum(delta) from public.agencia_movimientos where agencia_id = 'aaaaaaaa-0000-4000-8000-00000000aa01' and plan = 'premium') = 2
            then '✅ OK' else '❌ FALLA' end;

-- El libro no se edita ni se borra ni se vacía.
do $$ begin
  begin
    update public.agencia_movimientos set delta = 100 where clave_idempotencia = 'prueba:compra:1';
    insert into resultados (que, estado) values ('el libro no admite UPDATE', '❌ FUGA: lo permitió');
  exception when others then
    insert into resultados (que, estado) values ('el libro no admite UPDATE', '✅ OK');
  end;
end $$;
do $$ begin
  begin
    delete from public.agencia_movimientos where clave_idempotencia = 'prueba:compra:1';
    insert into resultados (que, estado) values ('el libro no admite DELETE', '❌ FUGA: lo permitió');
  exception when others then
    insert into resultados (que, estado) values ('el libro no admite DELETE', '✅ OK');
  end;
end $$;
do $$ begin
  begin
    truncate public.agencia_movimientos;
    insert into resultados (que, estado) values ('el libro no admite TRUNCATE', '❌ FUGA: lo permitió');
  exception when others then
    insert into resultados (que, estado) values ('el libro no admite TRUNCATE', '✅ OK');
  end;
end $$;

-- Un movimiento en cero no tiene sentido.
do $$ begin
  begin
    insert into public.agencia_movimientos (agencia_id, plan, delta, motivo, clave_idempotencia)
    values ('aaaaaaaa-0000-4000-8000-00000000aa01', 'popular', 0, 'ajuste', 'prueba:cero');
    insert into resultados (que, estado) values ('un movimiento en cero se rechaza', '❌ FUGA: lo permitió');
  exception when others then
    insert into resultados (que, estado) values ('un movimiento en cero se rechaza', '✅ OK');
  end;
end $$;

-- Una agencia con historial no se borra por accidente.
do $$ begin
  begin
    delete from public.agencias where id = 'aaaaaaaa-0000-4000-8000-00000000aa01';
    insert into resultados (que, estado) values ('no se borra una agencia con libro de cupos', '❌ FUGA: lo permitió');
  exception when foreign_key_violation then
    insert into resultados (que, estado) values ('no se borra una agencia con libro de cupos', '✅ OK');
  end;
end $$;

-- Un abono no puede ser cero ni quedar anulado sin motivo.
do $$ begin
  begin
    insert into public.agencia_pagos (agencia_id, monto) values ('aaaaaaaa-0000-4000-8000-00000000aa01', 0);
    insert into resultados (que, estado) values ('un abono en cero se rechaza', '❌ FUGA: lo permitió');
  exception when check_violation then
    insert into resultados (que, estado) values ('un abono en cero se rechaza', '✅ OK');
  end;
end $$;
do $$ begin
  begin
    insert into public.agencia_pagos (agencia_id, monto, anulado_en) values ('aaaaaaaa-0000-4000-8000-00000000aa01', 100, now());
    insert into resultados (que, estado) values ('anular un abono exige motivo', '❌ FUGA: lo permitió');
  exception when check_violation then
    insert into resultados (que, estado) values ('anular un abono exige motivo', '✅ OK');
  end;
end $$;

select estado || ' — ' || que from resultados order by orden;

rollback;
