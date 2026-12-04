# Rendimiento con volumen (tarjeta 8.8)

`supabase/ci/medir-volumen.sh` siembra una base desechable con **20.000 pedidos, 120.000 visitas, 100
agencias (una con 500 invitaciones), 5.821 movimientos de cupos y 20.000 auditorías**, y mide cada
consulta de los reportes del equipo, la ficha de agencia y las siete vistas del portal (mejor de 3,
incluye ~40 ms de arranque de `psql`). No corre en el CI (los tiempos de una máquina compartida son
ruido): se corre a mano antes de un lanzamiento o al cambiar una consulta. Falla si algo pasa de 2 s.

**Resultado (Postgres 16 local, sin red):** todas por debajo de 2 s; la peor, el embudo por canal del
último año, ~316 ms; el resto entre 25 y 50 ms. **No hicieron falta índices nuevos.**

**Límites de esta medición:** es Postgres local sin red ni latencia de API ni otros inquilinos; en
Supabase real habrá más tiempo. Lo que sí es confiable es que las consultas usan sus índices con ese
volumen.

## Lo que la medición NO detecta, y se halló aparte

Supabase corta cada respuesta a su **«Max rows»** (1000 por defecto) aunque se pida `.limit(20000)`,
**sin error**. Con 20.000 pedidos un reporte con `.limit(5000)` veía solo 1000 filas y sumaba mal sin
avisar. Arreglado leyendo de mil en mil (`src/lib/paginar.ts`, con pruebas) en el libro de cupos,
los reportes, el cuadre, las métricas, el tablero, el ranking de agencias y las exportaciones CSV.
Si cambias «Max rows» en Supabase a algo menor que 1000, la lectura paginada se cortaría antes de
tiempo: déjalo en 1000 o más.

Con decenas de miles de filas, el paso siguiente (no hecho, no hace falta hoy) es calcular los totales
en SQL (agregados en la base) en vez de traer las filas al servidor.
