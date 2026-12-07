-- Vuelta atrás de 20261217090000_invitados-y-mesas. AVISO: borra lo que el cliente anotó en esas
-- columnas (personas, teléfono, nota, grupo, mesa de cada invitado y el número de cada mesa).
drop index if exists public.invitados_mesa_idx;
alter table public.invitados
  drop column if exists mesa_id,
  drop column if exists grupo,
  drop column if exists nota,
  drop column if exists telefono,
  drop column if exists personas;
drop index if exists public.mesas_numero_idx;
alter table public.mesas drop column if exists numero;
