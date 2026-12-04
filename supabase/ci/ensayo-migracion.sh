#!/usr/bin/env bash
# ENSAYO DE MIGRACIÓN SOBRE DATOS EXISTENTES (tarjeta 8.5)
# =========================================================
# probar-esquema.sh prueba las migraciones en una base VACÍA. Este las ensaya sobre una base
# que ya TIENE datos, como producción:
#
#   1. Esquema de «producción de hoy» (antes de canales y agencias) + datos inventados.
#   2. Huella de cada tabla existente (sus columnas de hoy, fila por fila).
#   3. Aplica las migraciones nuevas, DOS veces (repetibles) → la huella NO debe cambiar:
#      ningún dato existente se pierde ni se altera; solo aparecen columnas y tablas nuevas.
#   4. Corre verificar-instalacion: todo en OK.
#   5. VUELTA ATRÁS: aplica los rollback en orden inverso → las tablas viejas quedan con las
#      mismas columnas y la misma huella, y las tablas nuevas desaparecen.
#   6. Vuelve a migrar (adelante → atrás → adelante) y verifica otra vez.
#
# Uso (en un PostgreSQL VACÍO y desechable; nunca contra Supabase):
#   DB_URL=postgresql://postgres:clave@localhost:5432/ensayo supabase/ci/ensayo-migracion.sh
set -euo pipefail
set +x
if [ -z "${DB_URL:-}" ]; then echo "❌ Falta DB_URL (la base desechable)." >&2; exit 2; fi
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

sql() { psql "$DB_URL" -v ON_ERROR_STOP=1 -q "$@"; }
existentes="$(psql "$DB_URL" -Atqc "select count(*) from information_schema.tables where table_schema = 'public'")"
if [ "$existentes" != "0" ]; then echo "❌ La base no está vacía ($existentes tablas). Esto es para una base desechable." >&2; exit 1; fi

TABLAS=(clientes pedidos pagos formularios invitaciones leads agencias historial_estados auditoria novedades)
NUEVAS=(visitas_espacio visitas_espacio_resumen gastos_canal alertas_control agencia_paquetes agencia_movimientos agencia_pagos cuentas_agencia miembros_agencia solicitudes_cupos precios_venta_historial)

echo "▶ 1/6 Producción de hoy: esquema anterior + datos…"
sql -f supabase/ci/stubs-supabase.sql -o /dev/null
sql -f supabase/ci/esquema-previo-a-canales.sql -o /dev/null
sql -f supabase/ci/datos-previos.sql -o /dev/null
for t in "${TABLAS[@]}"; do :; done

echo "▶ 2/6 Huella de lo que existe hoy…"
declare -A COLS HUELLA FILAS
huella() { # tabla columnas → "filas|md5"
  psql "$DB_URL" -Atq -c "select count(*) || '|' || coalesce(md5(string_agg(x::text, '~' order by x::text)), '-') from (select $2 from public.$1) x"
}
for t in "${TABLAS[@]}"; do
  COLS[$t]="$(psql "$DB_URL" -Atq -c "select string_agg(quote_ident(column_name), ', ' order by ordinal_position) from information_schema.columns where table_schema='public' and table_name='$t'")"
  HUELLA[$t]="$(huella "$t" "${COLS[$t]}")"
done
total="$(for t in "${TABLAS[@]}"; do echo "${HUELLA[$t]%%|*}"; done | paste -sd+ | bc)"
echo "  ✓ ${#TABLAS[@]} tablas, $total filas"
mapfile -t ANTES < <(psql "$DB_URL" -Atq -c "select table_name || '.' || column_name from information_schema.columns where table_schema='public' and table_name = any(string_to_array('$(IFS=,; echo "${TABLAS[*]}")', ',')) order by 1")

comparar() { # etiqueta
  local mal=0
  for t in "${TABLAS[@]}"; do
    local ahora; ahora="$(huella "$t" "${COLS[$t]}")"
    if [ "$ahora" != "${HUELLA[$t]}" ]; then echo "  ✗ $1: «$t» cambió (antes ${HUELLA[$t]%%|*} filas, ahora ${ahora%%|*})" >&2; mal=$((mal + 1)); fi
  done
  [ "$mal" = "0" ] || { echo "❌ El ensayo perdió o alteró datos ($1)." >&2; exit 1; }
}

migrar() {
  for pasada in 1 2; do
    for f in supabase/migrations/2026120[89]*.sql supabase/migrations/202612[1-9]*.sql; do
      [ -e "$f" ] || continue
      case "$(basename "$f")" in 20261207*|2026120[1-7]*|202611*|20260*) continue;; esac
      sql -f "$f" -o /dev/null 2>&1 || { echo "❌ Falló $(basename "$f") (pasada $pasada)." >&2; exit 1; }
    done
  done
}

echo "▶ 3/6 Migrar adelante (dos veces)…"
migrar
comparar "después de migrar"
echo "  ✓ la huella de todas las tablas existentes no cambió"

echo "▶ 4/6 Verificación de la instalación…"
verificacion="$(psql "$DB_URL" -At -F '|' -f supabase/verificar-instalacion.sql)"
mal="$(awk -F'|' 'NF == 7 && $7 != "OK"' <<<"$verificacion")"
if [ -n "$mal" ]; then echo "❌ Tras migrar, el esquema no coincide:" >&2; echo "$mal" | sed 's/^/   /' >&2; exit 1; fi
nuevas_ok=0
for t in "${NUEVAS[@]}"; do
  [ "$(psql "$DB_URL" -Atqc "select to_regclass('public.$t') is not null")" = "t" ] && nuevas_ok=$((nuevas_ok + 1))
done
[ "$nuevas_ok" = "${#NUEVAS[@]}" ] || { echo "❌ Faltan tablas nuevas tras migrar ($nuevas_ok de ${#NUEVAS[@]})." >&2; exit 1; }
canal_nulo="$(psql "$DB_URL" -Atqc "select count(*) from public.pedidos where canal is null")"
[ "$canal_nulo" = "0" ] || { echo "❌ Hay pedidos sin canal tras migrar." >&2; exit 1; }
echo "  ✓ instalación completa; ${#NUEVAS[@]} tablas nuevas; ningún pedido sin canal"

echo "▶ 5/6 Vuelta atrás (rollback en orden inverso)…"
for f in $(ls supabase/rollback/*.sql | sort -r); do
  sql -f "$f" -o /dev/null 2>&1 || { echo "❌ Falló el rollback $(basename "$f")." >&2; exit 1; }
done
comparar "después de volver atrás"
mapfile -t DESPUES < <(psql "$DB_URL" -Atq -c "select table_name || '.' || column_name from information_schema.columns where table_schema='public' and table_name = any(string_to_array('$(IFS=,; echo "${TABLAS[*]}")', ',')) order by 1")
if [ "${ANTES[*]}" != "${DESPUES[*]}" ]; then
  echo "❌ Tras el rollback las tablas viejas no quedaron con las mismas columnas:" >&2
  diff <(printf '%s\n' "${ANTES[@]}") <(printf '%s\n' "${DESPUES[@]}") | sed 's/^/   /' >&2 || true
  exit 1
fi
sobran=0
for t in "${NUEVAS[@]}"; do
  [ "$(psql "$DB_URL" -Atqc "select to_regclass('public.$t') is not null")" = "f" ] || { echo "  ✗ sigue existiendo $t" >&2; sobran=$((sobran + 1)); }
done
[ "$sobran" = "0" ] || { echo "❌ El rollback dejó tablas nuevas." >&2; exit 1; }
echo "  ✓ las tablas viejas quedaron con las mismas columnas y los mismos datos; las nuevas desaparecieron"

echo "▶ 6/6 Adelante otra vez (atrás y adelante)…"
migrar
comparar "al migrar de nuevo"
echo "  ✓ migrar → volver atrás → migrar funciona y no pierde nada"

echo "✅ Ensayo de migración: sin pérdida de datos, con vuelta atrás verificada."
