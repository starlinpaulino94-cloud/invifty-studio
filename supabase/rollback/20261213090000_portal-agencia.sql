-- VUELTA ATRÁS de 20261213090000_portal-agencia: cierra el portal de agencias.
-- Pierde: las cuentas de acceso de las agencias (tendrán que activarse de nuevo). Los usuarios de
-- Auth quedan (se borran desde el panel de Supabase si hace falta); el libro de cupos no se toca.
drop view if exists public.v_historial_agencia;
drop view if exists public.v_abonos_agencia;
drop view if exists public.v_paquetes_agencia;
drop view if exists public.v_cupos_agencia;
drop view if exists public.v_pedidos_agencia;
drop view if exists public.v_mi_agencia;
drop function if exists public.mi_agencia_id();
-- Primero la cuenta (su política lee miembros_agencia); CASCADE solo quita la clave foránea de los miembros.
drop table if exists public.cuentas_agencia cascade;
drop table if exists public.miembros_agencia;
