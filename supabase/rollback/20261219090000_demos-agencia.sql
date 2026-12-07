-- VUELTA ATRÁS de 20261219090000_demos-agencia.
-- OJO: esto BORRA el cuaderno de demos a agencias y su bitácora (no afecta a las agencias, plantillas
-- ni invitaciones a las que apuntaban). Si quieres conservar lo anotado, expórtalo antes
-- (Supabase → Table Editor → demos_agencia → Export).
drop table if exists public.demos_agencia_bitacora;
drop table if exists public.demos_agencia;
