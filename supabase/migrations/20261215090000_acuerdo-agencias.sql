-- =====================================================================
-- ACUERDO DE USO DE LAS AGENCIAS: ACEPTACIÓN REGISTRADA (Fase 8, tarjeta 8.3)
-- =====================================================================
-- Guarda QUÉ versión del acuerdo aceptó cada agencia, cuándo y quién. El portal
-- exige la aceptación solo cuando el propietario enciende la bandera en
-- src/config/acuerdo-agencias.ts (después de la revisión legal): hasta entonces
-- estas columnas simplemente existen y están vacías.
--
-- Repetible: correrla dos veces no daña nada.
-- =====================================================================

alter table public.cuentas_agencia
  add column if not exists acuerdo_version text check (acuerdo_version is null or char_length(acuerdo_version) <= 40),
  add column if not exists acuerdo_aceptado_en timestamptz,
  add column if not exists acuerdo_aceptado_por uuid;

select 'cuentas_agencia: aceptación del acuerdo' as que,
       case when (select count(*) from information_schema.columns
                   where table_schema = 'public' and table_name = 'cuentas_agencia'
                     and column_name in ('acuerdo_version', 'acuerdo_aceptado_en', 'acuerdo_aceptado_por')) = 3
            then '✅ OK' else '❌ FALTA' end as estado;
