-- VUELTA ATRÁS de 20261208090000_canal-de-origen. ⚠️ Borra el canal de cada pedido y lead, el UTM y
-- las correcciones de canal. Exporta (pedidos.canal, canal_detalle, utm, lead_id) antes si ya se usó.
drop index if exists public.pedidos_canal_idx;
drop index if exists public.pedidos_agencia_fecha_idx;
drop index if exists public.pedidos_lead_idx;
alter table public.pedidos
  drop column if exists canal,
  drop column if exists canal_detalle,
  drop column if exists utm,
  drop column if exists lead_id,
  drop column if exists primer_contacto_en,
  drop column if exists canal_corregido_en,
  drop column if exists canal_corregido_por,
  drop column if exists canal_corregido_motivo;
alter table public.leads drop column if exists agencia_id, drop column if exists canal;
