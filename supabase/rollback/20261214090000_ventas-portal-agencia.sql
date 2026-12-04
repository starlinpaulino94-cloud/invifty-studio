-- VUELTA ATRÁS de 20261214090000_ventas-portal-agencia.
-- Pierde: solicitudes de cupos, el historial de precios de venta y las preferencias de avisos.
-- Los pedidos registrados desde el portal (origen 'portal_agencia') pasan a origen 'equipo' para
-- poder volver a la restricción anterior; sus cupos, precios y formularios NO se tocan.
drop view if exists public.v_solicitudes_agencia;
drop table if exists public.solicitudes_cupos;
drop table if exists public.precios_venta_historial;
drop function if exists public.precios_venta_historial_proteger();
alter table public.cuentas_agencia drop column if exists avisos;
update public.pedidos set origen = 'equipo' where origen = 'portal_agencia';
alter table public.pedidos drop constraint if exists pedidos_origen_check;
alter table public.pedidos add constraint pedidos_origen_check check (origen in ('equipo', 'catalogo'));
