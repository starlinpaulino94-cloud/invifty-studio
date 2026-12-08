-- VUELTA ATRÁS de 20261222090000_acceso-anfitrion.
-- OJO: esto BORRA los usuarios y PIN que los clientes eligieron para entrar a su panel de
-- confirmaciones (/anfitrion). Ya no podrían entrar con ellos; el enlace secreto /lista/<token> de
-- cada pedido sigue funcionando igual, así que se les puede mandar ese. Las confirmaciones de los
-- invitados no se tocan.
drop function if exists public.desbloquear_acceso_anfitrion(uuid);
drop function if exists public.acceso_anfitrion_correcto(text);
drop function if exists public.intentar_acceso_anfitrion(text);
drop table if exists public.accesos_anfitrion;
