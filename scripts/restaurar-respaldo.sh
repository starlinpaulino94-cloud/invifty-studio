#!/usr/bin/env bash
# RESTAURAR UN RESPALDO EN UNA BASE VACÍA
# ========================================
# Descifra un respaldo y lo carga en OTRA base de datos (un proyecto de
# Supabase nuevo o el de pruebas). NO restaura sobre una base con datos:
# se niega si el esquema `public` ya tiene tablas, para que nadie pise por
# error la base viva.
#
# Variables:
#   DESTINO_DB_URL   cadena de conexión de la base NUEVA y VACÍA
#   AGE_IDENTITY     ruta del archivo con tu clave PRIVADA de age
#
# Uso:  scripts/restaurar-respaldo.sh respaldo-bd-AAAAMMDD-HHMM.sql.gz.age
set -euo pipefail
set +x

archivo="${1:-}"
if [ -z "$archivo" ] || [ ! -f "$archivo" ]; then echo "❌ Uso: scripts/restaurar-respaldo.sh <respaldo.sql.gz.age>" >&2; exit 2; fi
if [ -z "${DESTINO_DB_URL:-}" ]; then echo "❌ Falta DESTINO_DB_URL (la base nueva y vacía)." >&2; exit 2; fi
if [ -z "${AGE_IDENTITY:-}" ] || [ ! -f "$AGE_IDENTITY" ]; then echo "❌ Falta AGE_IDENTITY (el archivo con tu clave privada)." >&2; exit 2; fi

aqui="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
umask 077
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

echo "▶ Descifrando…"
age -d -i "$AGE_IDENTITY" -o "$tmp/respaldo.sql.gz" "$archivo"

echo "▶ Comprobando el respaldo…"
"$aqui/verificar-respaldo.sh" "$tmp/respaldo.sql.gz"

echo "▶ Comprobando que el destino está vacío…"
tablas="$(psql "$DESTINO_DB_URL" -Atqc "select count(*) from information_schema.tables where table_schema = 'public'")"
usuarios="$(psql "$DESTINO_DB_URL" -Atqc "select count(*) from auth.users")"
if [ "$tablas" != "0" ] || [ "$usuarios" != "0" ]; then
  echo "❌ El destino no está vacío ($tablas tablas en «public», $usuarios usuarios de acceso)." >&2
  echo "   No se restaura sobre una base con datos. Usa un proyecto NUEVO, sin haber creado" >&2
  echo "   ningún usuario en él, y vuelve a intentarlo." >&2
  exit 1
fi

# Todo o nada: si algo falla a la mitad, no queda una base a medio cargar.
# (`public` ya existe en Supabase: se quita el CREATE SCHEMA que trae el volcado.)
echo "▶ Restaurando (una sola transacción)…"
gzip -dc "$tmp/respaldo.sql.gz" \
  | sed 's/^CREATE SCHEMA public;$/-- (el esquema public ya existe)/' \
  | psql "$DESTINO_DB_URL" --single-transaction -v ON_ERROR_STOP=1 -q -o /dev/null

echo "✅ Restaurado. Ahora corre supabase/verificar-instalacion.sql en el destino."
