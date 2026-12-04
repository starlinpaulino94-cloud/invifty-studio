-- VUELTA ATRÁS de 20261208100000_canal-clasificar-historico: no hay nada que deshacer por separado.
-- Esa migración solo CLASIFICA pedidos viejos (llena `canal`); quitar la columna (rollback de
-- 20261208090000) deshace el efecto. No se puede distinguir un pedido clasificado por la migración
-- de uno corregido a mano después, así que no se intenta «desclasificar» a ciegas.
select 'sin cambios: se deshace con el rollback de 20261208090000' as nota;
