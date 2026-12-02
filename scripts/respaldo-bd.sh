#!/usr/bin/env bash
# RESPALDO DE LA BASE DE DATOS (cifrado)
# =======================================
# Hace una copia completa de lo que importa de Supabase, comprueba que sirve
# y la deja CIFRADA. Lo usa el flujo semanal de GitHub (.github/workflows/
# respaldo.yml) y también se puede correr a mano antes de una migración.
#
# Qué incluye:
#   · el esquema `public` completo: estructura y datos (clientes, pedidos,
#     formularios, invitaciones, confirmaciones…);
#   · los usuarios de acceso (`auth.users` y `auth.identities`), SOLO datos,
#     para que al restaurar sigan existiendo el equipo y las cuentas.
#
# Variables (nunca en el código ni en el chat):
#   SUPABASE_DB_URL     cadena de conexión de la base (Supabase → Connect →
#                       «Session pooler»; la directa solo funciona con IPv6)
#   AGE_RECIPIENT       tu clave PÚBLICA de age (empieza por «age1…»). La
#                       privada nunca sale de tu computadora.
#
# Uso:  scripts/respaldo-bd.sh <carpeta-de-salida>
# Deja:  <carpeta>/respaldo-bd-AAAAMMDD-HHMM.sql.gz.age
#
# El volcado SIN cifrar existe solo un momento, dentro de una carpeta
# temporal con permisos 700, y se borra siempre (aunque algo falle).
set -euo pipefail
set +x # que ninguna cadena de conexión salga por el registro

salida="${1:-}"
if [ -z "$salida" ]; then echo "❌ Uso: scripts/respaldo-bd.sh <carpeta-de-salida>" >&2; exit 2; fi
if [ -z "${SUPABASE_DB_URL:-}" ]; then echo "❌ Falta SUPABASE_DB_URL." >&2; exit 2; fi
if [ -z "${AGE_RECIPIENT:-}" ]; then echo "❌ Falta AGE_RECIPIENT (tu clave pública de age)." >&2; exit 2; fi
case "$AGE_RECIPIENT" in age1*) ;; *) echo "❌ AGE_RECIPIENT no parece una clave pública de age (debe empezar por «age1»)." >&2; exit 2;; esac

aqui="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
umask 077
mkdir -p "$salida"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

sello="$(date -u +%Y%m%d-%H%M)"
plano="$tmp/respaldo.sql.gz"

echo "▶ Volcando la base…"
{
  # Primero los usuarios de acceso: las tablas de `public` los referencian.
  pg_dump "$SUPABASE_DB_URL" --data-only --no-owner --no-privileges \
    --table=auth.users --table=auth.identities
  pg_dump "$SUPABASE_DB_URL" --schema=public --no-owner --no-privileges
} | gzip -9 >"$plano"

echo "▶ Comprobando que el respaldo sirve…"
"$aqui/verificar-respaldo.sh" "$plano"

echo "▶ Cifrando…"
age -r "$AGE_RECIPIENT" -o "$salida/respaldo-bd-$sello.sql.gz.age" "$plano"

tam="$(wc -c <"$salida/respaldo-bd-$sello.sql.gz.age")"
echo "✅ Listo: respaldo-bd-$sello.sql.gz.age (${tam} bytes, cifrado)."
