-- VUELTA ATRÁS de 20261209090000_visitas-espacio-y-embudo. Borra las visitas del espacio y su resumen diario.
drop function if exists public.embudo_canales(timestamptz, timestamptz);
drop function if exists public.purgar_visitas_espacio(integer);
drop table if exists public.visitas_espacio_resumen;
drop table if exists public.visitas_espacio;
