-- Vuelta atrás de 20261216090000_historial-precios-borrado: el disparador vuelve a bloquear todo.
create or replace function public.precios_venta_historial_proteger()
returns trigger language plpgsql as $$
begin
  raise exception 'El historial de precios de venta solo se agrega.' using errcode = 'P0001';
end;
$$;
