-- VUELTA ATRÁS de 20261212090000_agencias-cupos.
-- ⚠️ DESTRUCTIVA: borra el libro de cupos, los paquetes y los abonos de las agencias, y el precio de
-- venta / costo del cupo de cada pedido. Haz un respaldo y exporta el libro ANTES si ya se usó.
drop table if exists public.agencia_movimientos;
drop function if exists public.agencia_movimientos_proteger();
drop function if exists public.agencia_movimientos_sin_truncate();
drop table if exists public.agencia_paquetes;
drop table if exists public.agencia_pagos;
alter table public.pedidos
  drop column if exists precio_venta_agencia,
  drop column if exists costo_cupo,
  drop column if exists cupo_plan;
alter table public.agencias
  drop column if exists modelo,
  drop column if exists comision_pct,
  drop column if exists credito_permitido,
  drop column if exists limite_credito;
