-- Un pedido también puede nacer del pago con PayPal en Invifty Web.
--
-- Hasta ahora `pedidos.origen` solo admitía 'equipo' (lo creó el panel) y 'catalogo' (el cliente eligió
-- una plantilla en el espacio compartido). Invifty Web cobra con enlaces de pago de PayPal y, al volver
-- de PayPal, el cliente llega a /empezar, deja sus datos de contacto y se crea su pedido con su
-- formulario (api/public/empezar). Ese pedido es 'paypal'.
--
-- Lo que NO cambia: el pago de un pedido 'paypal' nace POR VERIFICAR. La web no puede comprobar el
-- cobro, así que el equipo lo contrasta con PayPal antes de producir (lib/pago-paypal.ts).
--
-- Repetible: quita y vuelve a poner la restricción; ninguna fila existente la incumple porque solo se
-- AMPLÍA la lista de valores permitidos.

alter table public.pedidos drop constraint if exists pedidos_origen_check;
alter table public.pedidos
  add constraint pedidos_origen_check check (origen in ('equipo', 'catalogo', 'paypal'));

-- Verificación (debe decir ✅ OK):
select 'pedidos.origen admite paypal' as comprobacion,
       case when exists (
         select 1 from pg_constraint
          where conname = 'pedidos_origen_check'
            and conrelid = 'public.pedidos'::regclass
            and pg_get_constraintdef(oid) like '%paypal%'
       ) then '✅ OK' else '❌ FALTA' end as estado;
