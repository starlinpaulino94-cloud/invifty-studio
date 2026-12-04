-- VUELTA ATRÁS de 20261215090000_acuerdo-agencias: quita la aceptación registrada del acuerdo.
-- Pierde: qué versión aceptó cada agencia y cuándo (sigue en la auditoría: agencia_cuenta:acuerdo).
alter table public.cuentas_agencia
  drop column if exists acuerdo_version,
  drop column if exists acuerdo_aceptado_en,
  drop column if exists acuerdo_aceptado_por;
