-- Un pedido también puede nacer del pago con PayPal en Invifty Web.
--
-- `pedidos.origen` admite hoy 'equipo' (lo creó el panel), 'catalogo' (el cliente eligió una plantilla
-- en el espacio compartido) y 'portal_agencia' (lo registró una agencia desde su portal). Invifty Web
-- cobra con enlaces de pago de PayPal y, al volver de PayPal, el cliente llega a /empezar, deja sus
-- datos de contacto y se crea su pedido con su formulario (api/public/empezar). Ese pedido es 'paypal'.
--
-- Lo que NO cambia: el pago de un pedido 'paypal' nace POR VERIFICAR. La web no puede comprobar el
-- cobro, así que el equipo lo contrasta con PayPal antes de producir (lib/pago-paypal.ts).
--
-- ⚠️ La lista COMPLETA de valores se repite aquí porque quitar y volver a poner la restricción la
-- reemplaza entera: si faltara uno ('portal_agencia'), las ventas de las agencias dejarían de poder
-- guardarse. Si se añade otro origen en el futuro, hay que sumarlo a esta lista y a la de schema.sql.
--
-- Repetible: quita y vuelve a poner la restricción. Ninguna fila existente la incumple porque solo se
-- AMPLÍA la lista de valores permitidos.

alter table public.pedidos drop constraint if exists pedidos_origen_check;
alter table public.pedidos
  add constraint pedidos_origen_check check (origen in ('equipo', 'catalogo', 'portal_agencia', 'paypal'));

-- Verificación (debe decir ✅ OK):
select 'pedidos.origen admite paypal sin perder portal_agencia' as comprobacion,
       case when exists (
         select 1 from pg_constraint
          where conname = 'pedidos_origen_check'
            and conrelid = 'public.pedidos'::regclass
            and pg_get_constraintdef(oid) like '%paypal%'
            and pg_get_constraintdef(oid) like '%portal_agencia%'
       ) then '✅ OK' else '❌ FALTA' end as estado;
