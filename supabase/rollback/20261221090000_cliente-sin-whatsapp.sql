-- VUELTA ATRÁS de 20261221090000_cliente-sin-whatsapp.
-- Para volver a exigir el WhatsApp hay que darle uno a quien no lo tiene. A cada cliente sin número se le
-- pone uno de MENTIRA («0» + 9 dígitos únicos que salen de su posición), que no se puede confundir con uno real
-- y deja de chocar en el índice único. Revísalos después en Panel → Clientes y corrígelos.
update public.clientes c
   set telefono = '0' || lpad(r.n::text, 9, '0')
  from (select id, row_number() over (order by creado_en, id) as n from public.clientes where telefono is null) r
 where c.id = r.id;
alter table public.clientes alter column telefono set not null;
