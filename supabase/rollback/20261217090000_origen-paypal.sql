-- VUELTA ATRÁS de 20261217090000_origen-paypal.
-- No pierde ningún dato: los pedidos que llegaron de pagar con PayPal (origen 'paypal') pasan a origen
-- 'equipo' para poder volver a la restricción anterior; sus clientes, formularios y notas NO se tocan
-- (la nota "PAGO POR VERIFICAR" sigue explicando de dónde vinieron).
update public.pedidos set origen = 'equipo' where origen = 'paypal';
alter table public.pedidos drop constraint if exists pedidos_origen_check;
alter table public.pedidos add constraint pedidos_origen_check check (origen in ('equipo', 'catalogo', 'portal_agencia'));
