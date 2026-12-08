-- VUELTA ATRÁS de 20261220090000_enlaces-plantilla.
-- OJO: esto BORRA los enlaces privados de plantillas y sus contadores de aperturas; los enlaces que ya
-- mandaste dejan de funcionar (la persona vería «no encontrado»). Las plantillas y su catálogo público
-- no se tocan.
drop function if exists public.registrar_vista_enlace(text);
drop table if exists public.plantilla_enlaces;
