-- =====================================================================
-- PROBAR EL ACCESO DEL ANFITRIÓN (usuario + PIN) EN LA BASE
-- =====================================================================
-- Comprueba contra la base real lo que protege un PIN de 4 dígitos:
--   · el navegador (anon / authenticated) no lee la tabla ni llama a las funciones;
--   · cada intento se cuenta ANTES de comparar el PIN, y al quinto fallo seguido se bloquea;
--   · el bloqueo crece (15 min, luego 30…) y entrar bien lo borra;
--   · un usuario que no existe no devuelve nada; el usuario y el PIN tienen su forma;
--   · borrar el pedido borra su acceso.
-- Todo dentro de UNA transacción que se revierte: no deja rastro. Cada fila debe decir ✅ OK.
-- Uso: psql "$DB_URL" -At -f supabase/probar-acceso-anfitrion.sql
-- =====================================================================

begin;

create temp table resultados (orden serial, que text, estado text) on commit drop;

insert into public.clientes (id, nombre, telefono)
values ('cccccccc-0000-4000-8000-00000000cc09', 'Cliente de prueba de acceso', '8095550009');
insert into public.pedidos (id, cliente_id, tipo_evento, plan)
values ('dddddddd-0000-4000-8000-00000000dd09', 'cccccccc-0000-4000-8000-00000000cc09', 'boda', 'popular');
insert into public.accesos_anfitrion (pedido_id, usuario, telefono, pin_hash, pin_largo)
values ('dddddddd-0000-4000-8000-00000000dd09', 'ana.prueba', '18095550009', 'scrypt$aa$bb', 4);

-- ---- Quién puede tocarlo ----
insert into resultados (que, estado) values
 ('el navegador NO lee la tabla', case when not has_table_privilege('authenticated', 'public.accesos_anfitrion', 'select')
                                        and not has_table_privilege('anon', 'public.accesos_anfitrion', 'select')
                                      then '✅ OK' else '❌ FUGA: se puede leer' end),
 ('el navegador NO puede llamar a intentar_acceso_anfitrion', case when not has_function_privilege('anon', 'public.intentar_acceso_anfitrion(text)', 'execute')
                                        and not has_function_privilege('authenticated', 'public.intentar_acceso_anfitrion(text)', 'execute')
                                      then '✅ OK' else '❌ FUGA: se puede llamar' end),
 ('el navegador NO puede desbloquear', case when not has_function_privilege('authenticated', 'public.desbloquear_acceso_anfitrion(uuid)', 'execute')
                                      then '✅ OK' else '❌ FUGA: se puede llamar' end),
 ('el servidor SÍ puede llamar a las funciones', case when has_function_privilege('service_role', 'public.intentar_acceso_anfitrion(text)', 'execute')
                                        and has_function_privilege('service_role', 'public.acceso_anfitrion_correcto(text)', 'execute')
                                        and has_function_privilege('service_role', 'public.desbloquear_acceso_anfitrion(uuid)', 'execute')
                                      then '✅ OK' else '❌ FALLA: el servidor no puede' end);

-- ---- Un usuario que no existe no devuelve nada ----
insert into resultados (que, estado)
select 'un usuario inexistente no devuelve nada',
       case when (select count(*) from public.intentar_acceso_anfitrion('nadie.existe')) = 0 then '✅ OK' else '❌ FALLA' end;

-- ---- Los cuatro primeros intentos pasan; el quinto también pero deja bloqueado ----
create temp table veredictos (n int, permitido boolean, espera int, hash text) on commit drop;
do $$
declare i int; r record;
begin
  for i in 1..7 loop
    select * into r from public.intentar_acceso_anfitrion('ana.prueba');
    insert into veredictos values (i, r.permitido, r.espera_min, r.pin_hash);
  end loop;
end $$;

insert into resultados (que, estado)
select 'los intentos 1 a 5 se pueden comparar (y traen el hash)',
       case when (select count(*) from veredictos where n <= 5 and permitido and hash = 'scrypt$aa$bb') = 5 then '✅ OK' else '❌ FALLA' end;
insert into resultados (que, estado)
select 'el intento 6 y el 7 ya NO se comparan (bloqueado, sin hash)',
       case when (select count(*) from veredictos where n >= 6 and not permitido and hash is null) = 2 then '✅ OK' else '❌ FALLA' end;
insert into resultados (que, estado)
select 'el primer bloqueo es de ~15 minutos',
       case when (select espera from veredictos where n = 6) between 14 and 15 then '✅ OK' else '❌ FALLA: ' || coalesce((select espera::text from veredictos where n = 6), 'sin dato') end;
insert into resultados (que, estado)
select 'el contador de bloqueos seguidos sube a 1',
       case when (select bloqueos_seguidos from public.accesos_anfitrion where usuario = 'ana.prueba') = 1 then '✅ OK' else '❌ FALLA' end;

-- ---- Vence el bloqueo: se vuelve a empezar, y el siguiente bloqueo es el doble ----
update public.accesos_anfitrion set bloqueado_hasta = now() - interval '1 minute' where usuario = 'ana.prueba';
create temp table veredictos2 (n int, permitido boolean, espera int) on commit drop;
do $$
declare i int; r record;
begin
  for i in 1..6 loop
    select * into r from public.intentar_acceso_anfitrion('ana.prueba');
    insert into veredictos2 values (i, r.permitido, r.espera_min);
  end loop;
end $$;
insert into resultados (que, estado)
select 'vencido el bloqueo vuelve a dar 5 intentos',
       case when (select count(*) from veredictos2 where n <= 5 and permitido) = 5 and (select not permitido from veredictos2 where n = 6) then '✅ OK' else '❌ FALLA' end;
insert into resultados (que, estado)
select 'el segundo bloqueo es el doble (~30 minutos)',
       case when (select espera from veredictos2 where n = 6) between 29 and 30 then '✅ OK' else '❌ FALLA: ' || coalesce((select espera::text from veredictos2 where n = 6), 'sin dato') end;

-- ---- Entrar bien lo borra todo ----
select public.acceso_anfitrion_correcto('ana.prueba');
insert into resultados (que, estado)
select 'entrar bien borra intentos, bloqueos y bloqueo',
       case when (select intentos_fallidos = 0 and bloqueos_seguidos = 0 and bloqueado_hasta is null and ultimo_acceso_en is not null
                    from public.accesos_anfitrion where usuario = 'ana.prueba') then '✅ OK' else '❌ FALLA' end;

-- ---- El equipo desbloquea ----
do $$ begin perform public.intentar_acceso_anfitrion('ana.prueba'); end $$;
update public.accesos_anfitrion set bloqueado_hasta = now() + interval '10 minutes', bloqueos_seguidos = 3 where usuario = 'ana.prueba';
-- (La función y la lectura van en sentencias aparte: dentro de una misma sentencia no se ve el cambio.)
create temp table desbloqueo (hecho boolean) on commit drop;
insert into desbloqueo select public.desbloquear_acceso_anfitrion('dddddddd-0000-4000-8000-00000000dd09');
insert into resultados (que, estado)
select 'desbloquear devuelve true y lo deja limpio',
       case when (select hecho from desbloqueo)
             and (select bloqueado_hasta is null and bloqueos_seguidos = 0 and intentos_fallidos = 0
                    from public.accesos_anfitrion where usuario = 'ana.prueba') then '✅ OK' else '❌ FALLA' end;
insert into resultados (que, estado)
select 'desbloquear un pedido sin acceso devuelve false',
       case when not public.desbloquear_acceso_anfitrion('dddddddd-0000-4000-8000-0000000000ff') then '✅ OK' else '❌ FALLA' end;

-- ---- La forma de los datos ----
do $$ begin
  begin insert into public.accesos_anfitrion (pedido_id, usuario, telefono, pin_hash, pin_largo)
        values ('dddddddd-0000-4000-8000-00000000dd09', 'otro.usuario', '18095550009', 'x', 4);
        insert into resultados (que, estado) values ('un pedido NO puede tener dos accesos', '❌ FALLA: lo permitió');
  exception when unique_violation then insert into resultados (que, estado) values ('un pedido NO puede tener dos accesos', '✅ OK'); end;
end $$;

insert into public.pedidos (id, cliente_id, tipo_evento, plan)
values ('dddddddd-0000-4000-8000-00000000dd0a', 'cccccccc-0000-4000-8000-00000000cc09', 'boda', 'popular');
do $$ begin
  begin insert into public.accesos_anfitrion (pedido_id, usuario, telefono, pin_hash, pin_largo)
        values ('dddddddd-0000-4000-8000-00000000dd0a', 'ana.prueba', '18095550009', 'x', 4);
        insert into resultados (que, estado) values ('dos pedidos NO pueden usar el mismo usuario', '❌ FALLA: lo permitió');
  exception when unique_violation then insert into resultados (que, estado) values ('dos pedidos NO pueden usar el mismo usuario', '✅ OK'); end;
end $$;
do $$ begin
  begin insert into public.accesos_anfitrion (pedido_id, usuario, telefono, pin_hash, pin_largo)
        values ('dddddddd-0000-4000-8000-00000000dd0a', 'Con Mayúsculas', '18095550009', 'x', 4);
        insert into resultados (que, estado) values ('el usuario guardado tiene que venir normalizado', '❌ FALLA: lo permitió');
  exception when check_violation then insert into resultados (que, estado) values ('el usuario guardado tiene que venir normalizado', '✅ OK'); end;
end $$;
do $$ begin
  begin insert into public.accesos_anfitrion (pedido_id, usuario, telefono, pin_hash, pin_largo)
        values ('dddddddd-0000-4000-8000-00000000dd0a', 'usuario.ok', '18095550009', 'x', 5);
        insert into resultados (que, estado) values ('el PIN solo puede ser de 4 o 6 dígitos', '❌ FALLA: lo permitió');
  exception when check_violation then insert into resultados (que, estado) values ('el PIN solo puede ser de 4 o 6 dígitos', '✅ OK'); end;
end $$;

-- ---- Borrar el pedido borra el acceso ----
delete from public.pedidos where id = 'dddddddd-0000-4000-8000-00000000dd09';
insert into resultados (que, estado)
select 'borrar el pedido borra su acceso',
       case when (select count(*) from public.accesos_anfitrion where usuario = 'ana.prueba') = 0 then '✅ OK' else '❌ FALLA' end;

select estado || '  ' || que from resultados order by orden;

rollback;
