-- El historial de precios de venta sigue siendo «solo se agrega», PERO deja que se borre junto con
-- su pedido (o se desligue de su agencia) cuando ese pedido o esa agencia se eliminan de verdad.
--
-- Hallado en la revisión de seguridad independiente (Fase 8): el disparador anterior bloqueaba TODO
-- `update` y `delete`, y las claves foráneas `on delete cascade` / `on delete set null` generan
-- justo eso. Resultado: no se podía eliminar un pedido ni una agencia con historial de precios, es
-- decir, no se podía cumplir un borrado de datos personales. Reescribir un precio a mano sigue
-- bloqueado: una fila solo se va si su pedido ya no existe.
--
-- Repetible: `create or replace`.

create or replace function public.precios_venta_historial_proteger()
returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    -- Cascada de un pedido que ya se eliminó (las claves foráneas corren después de borrar el padre).
    if not exists (select 1 from public.pedidos where id = old.pedido_id) then
      return old;
    end if;
  elsif tg_op = 'UPDATE' then
    -- `on delete set null` de la agencia: solo cambia `agencia_id` y solo a null, con la agencia ya borrada.
    if new.agencia_id is null and old.agencia_id is not null
       and not exists (select 1 from public.agencias where id = old.agencia_id)
       and (new.id, new.pedido_id, new.precio_anterior, new.precio_nuevo, new.origen, new.cambiado_por, new.cambiado_por_email, new.creado_en)
           is not distinct from
           (old.id, old.pedido_id, old.precio_anterior, old.precio_nuevo, old.origen, old.cambiado_por, old.cambiado_por_email, old.creado_en) then
      return new;
    end if;
  end if;
  raise exception 'El historial de precios de venta solo se agrega.' using errcode = 'P0001';
end;
$$;
