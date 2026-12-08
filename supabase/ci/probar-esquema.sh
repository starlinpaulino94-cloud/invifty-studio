#!/usr/bin/env bash
# PROBAR EL ESQUEMA EN UNA BASE LIMPIA
# =====================================
# Hasta ahora las migraciones «se probaban en producción»: la primera vez que
# se corrían de verdad era en la base con los clientes dentro. Esto las prueba
# antes, en una base desechable:
#
#   1. Imita lo mínimo de Supabase (roles, auth, storage).
#   2. Aplica `schema.sql` — la instalación nueva.
#   3. Aplica TODAS las migraciones, dos veces: cada una debe ser repetible.
#      (Las tres primeras son los pasos originales de instalación y solo
#      sirven una vez: se saltan, y se dice cuáles.)
#   4. Corre `verificar-instalacion.sql`: todas las tablas con sus columnas,
#      índices y políticas de seguridad.
#   5. Carga los datos de prueba, dos veces.
#   6. Prueba las reglas del libro de cupos de las agencias (supabase/probar-cupos.sql).
#   7. Prueba que una agencia no ve ni toca lo de otra (supabase/probar-agencias.sql).
#   8. Recorrido completo con dos agencias: vende, cliente llena, se publica, cuadre (probar-recorrido-agencias.sql).
#   9. Acceso del anfitrión con usuario + PIN: intentos, bloqueos y permisos (probar-acceso-anfitrion.sql).
#
# Si una migración nueva no es repetible, o `schema.sql` y las migraciones se
# contradicen, aquí se rompe el CI en vez de romperse una migración a las 11
# de la noche en producción.
#
# Uso (en un PostgreSQL VACÍO y desechable; nunca contra Supabase):
#   DB_URL=postgresql://postgres:clave@localhost:5432/prueba supabase/ci/probar-esquema.sh
set -euo pipefail
set +x

if [ -z "${DB_URL:-}" ]; then echo "❌ Falta DB_URL (la base desechable)." >&2; exit 2; fi
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

# Los pasos originales de instalación: crean tablas sin «if not exists», así
# que solo valen una vez. `schema.sql` ya las incluye. Toda migración NUEVA
# debe ser repetible, y este script lo exige.
ORIGINALES=(
  20260725151900_invitaciones.sql
  20260725215600_rsvp-confirmaciones.sql
  20260726013400_visitas.sql
)

sql() { psql "$DB_URL" -v ON_ERROR_STOP=1 -q "$@"; }

# Protección: esto crea tablas y roles. Solo en una base vacía.
existentes="$(psql "$DB_URL" -Atqc "select count(*) from information_schema.tables where table_schema = 'public'")"
if [ "$existentes" != "0" ]; then
  echo "❌ La base no está vacía ($existentes tablas en «public»). Esto es para una base desechable." >&2
  exit 1
fi

echo "▶ 1/9 Imitando lo mínimo de Supabase…"
sql -f supabase/ci/stubs-supabase.sql -o /dev/null

echo "▶ 2/9 Instalación nueva: schema.sql…"
sql -f supabase/schema.sql -o /dev/null

echo "▶ 3/9 Migraciones, dos veces cada una (deben ser repetibles)…"
fallos=0
for pasada in 1 2; do
  for f in supabase/migrations/*.sql; do
    nombre="$(basename "$f")"
    omitir=0
    for o in "${ORIGINALES[@]}"; do [ "$nombre" = "$o" ] && omitir=1; done
    [ "$omitir" = 1 ] && continue
    if ! salida="$(sql -f "$f" -o /dev/null 2>&1)"; then
      echo "  ✗ $nombre (pasada $pasada): $(grep -m1 ERROR <<<"$salida")" >&2
      fallos=$((fallos + 1))
    fi
  done
done
if [ "$fallos" != "0" ]; then
  echo "❌ $fallos migración(es) fallaron. Toda migración debe poder correrse dos veces sin error." >&2
  exit 1
fi
echo "  ✓ $(ls supabase/migrations/*.sql | wc -l | tr -d ' ') migraciones, $(( ${#ORIGINALES[@]} )) originales omitidas"

echo "▶ 4/9 Verificando la instalación…"
# Cada tabla es una fila de 7 columnas; la última dice OK o qué falla. (Las filas
# del final —la lista del equipo vacía— son de una base con datos reales: aquí no aplican.)
verificacion="$(psql "$DB_URL" -At -F '|' -f supabase/verificar-instalacion.sql)"
tablas="$(awk -F'|' 'NF == 7' <<<"$verificacion")"
mal="$(awk -F'|' 'NF == 7 && $7 != "OK"' <<<"$verificacion")"
if [ -n "$mal" ]; then
  echo "❌ El esquema no coincide con lo esperado:" >&2
  echo "$mal" | sed 's/^/   /' >&2
  exit 1
fi
echo "  ✓ $(wc -l <<<"$tablas" | tr -d ' ') tablas con sus columnas, índices y políticas"

echo "▶ 5/9 Datos de prueba, dos veces…"
for pasada in 1 2; do
  resultado="$(sql -At -f supabase/datos-de-prueba.sql 2>&1)" || { echo "❌ Los datos de prueba fallaron (pasada $pasada):" >&2; echo "$resultado" >&2; exit 1; }
  if grep -q '❌' <<<"$resultado"; then echo "❌ Los datos de prueba no quedaron completos:" >&2; echo "$resultado" >&2; exit 1; fi
done
echo "  ✓ $(grep -c '✅' <<<"$resultado") comprobaciones de los datos de prueba, repetibles"

echo "▶ 6/9 Reglas del libro de cupos, contra la base real…"
cupos="$(psql "$DB_URL" -At -v ON_ERROR_STOP=1 -f supabase/probar-cupos.sql 2>&1)" || { echo "❌ La prueba del libro de cupos falló:" >&2; echo "$cupos" >&2; exit 1; }
if grep -q '❌' <<<"$cupos"; then echo "❌ El libro de cupos no cumple sus reglas:" >&2; grep '❌' <<<"$cupos" | sed 's/^/   /' >&2; exit 1; fi
echo "  ✓ $(grep -c '✅' <<<"$cupos") reglas del libro de cupos comprobadas"

echo "▶ 7/9 Aislamiento de las agencias, contra la base real…"
agencias="$(psql "$DB_URL" -At -v ON_ERROR_STOP=1 -f supabase/probar-agencias.sql 2>&1)" || { echo "❌ La prueba de aislamiento de agencias falló:" >&2; echo "$agencias" >&2; exit 1; }
if grep -q '❌' <<<"$agencias"; then echo "❌ Una agencia puede ver o tocar lo que no le toca:" >&2; grep '❌' <<<"$agencias" | sed 's/^/   /' >&2; exit 1; fi
echo "  ✓ $(grep -c '✅' <<<"$agencias") comprobaciones de aislamiento entre agencias"

echo "▶ 8/9 Recorrido completo con dos agencias, contra la base real…"
recorrido="$(psql "$DB_URL" -At -v ON_ERROR_STOP=1 -f supabase/probar-recorrido-agencias.sql 2>&1)" || { echo "❌ El recorrido de agencias falló:" >&2; echo "$recorrido" >&2; exit 1; }
if grep -q '❌' <<<"$recorrido"; then echo "❌ El recorrido de agencias no cuadra:" >&2; grep '❌' <<<"$recorrido" | sed 's/^/   /' >&2; exit 1; fi
echo "  ✓ $(grep -c '✅' <<<"$recorrido") comprobaciones del recorrido (cero cruces, cuadre en 0)"

echo "▶ 9/9 Acceso del anfitrión (usuario + PIN): intentos y bloqueos, contra la base real…"
acceso="$(psql "$DB_URL" -At -v ON_ERROR_STOP=1 -f supabase/probar-acceso-anfitrion.sql 2>&1)" || { echo "❌ La prueba del acceso del anfitrión falló:" >&2; echo "$acceso" >&2; exit 1; }
if grep -q '❌' <<<"$acceso"; then echo "❌ El acceso del anfitrión no cumple sus reglas:" >&2; grep '❌' <<<"$acceso" | sed 's/^/   /' >&2; exit 1; fi
echo "  ✓ $(grep -c '✅' <<<"$acceso") comprobaciones del acceso del anfitrión (intentos, bloqueos, permisos)"

echo "✅ El esquema y las migraciones encajan en una base limpia."
