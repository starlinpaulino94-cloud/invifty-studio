-- =====================================================================
-- EL WHATSAPP DEL CLIENTE YA NO ES OBLIGATORIO
-- =====================================================================
-- Hasta ahora `clientes.telefono` era NOT NULL: no se podía crear un pedido
-- sin el WhatsApp del cliente. Ya no: un pedido puede nacer solo con el
-- nombre (el cliente que aún no da su número, o que se atiende en persona).
--
-- Qué NO cambia:
--   · el índice único `clientes_telefono_idx` sigue vigente: dos clientes no
--     pueden tener el MISMO número. Postgres trata cada NULL como distinto,
--     así que varios clientes sin WhatsApp conviven sin chocar.
--   · si hay número, se guarda normalizado (solo dígitos) y se valida en el
--     servidor (lib/telefono.ts); aquí solo se suelta la obligación.
--
-- Importante: los clientes SIN WhatsApp se guardan con NULL, nunca con ''
-- (dos vacíos sí chocarían en el índice único). Repetible: correrla dos
-- veces no daña nada.
-- =====================================================================

alter table public.clientes alter column telefono drop not null;

-- Por si algún cliente quedó con el campo vacío: pasa a «sin número» (NULL) para no chocar en el índice.
update public.clientes set telefono = null where telefono is not null and btrim(telefono) = '';
