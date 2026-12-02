#!/usr/bin/env bash
# VERIFICAR QUE UN RESPALDO SIRVE
# ================================
# Un respaldo que no se puede leer, o al que le faltan las tablas del
# negocio, es peor que no tenerlo: da la falsa seguridad de que se puede
# volver. Este script mira el volcado SIN cifrar (.sql o .sql.gz) y falla,
# en voz alta, si no es un respaldo de verdad.
#
# Uso:  scripts/verificar-respaldo.sh respaldo.sql.gz
# Sale con 0 si todo está, y con 1 si falta algo.
set -uo pipefail

archivo="${1:-}"
if [ -z "$archivo" ] || [ ! -f "$archivo" ]; then
  echo "❌ Uso: scripts/verificar-respaldo.sh <respaldo.sql.gz>" >&2
  exit 2
fi

# Las tablas sin las que el negocio no puede volver a abrir.
TABLAS=(equipo clientes pedidos pagos formularios invitaciones invitados confirmaciones hogares)
MINIMO_BYTES=2000

leer() {
  case "$archivo" in
    *.gz) gzip -dc -- "$archivo" ;;
    *) cat -- "$archivo" ;;
  esac
}

# Se descomprime a un archivo temporal (no a una variable): un respaldo grande
# no tiene por qué caber en la memoria.
tmp="$(mktemp)"
trap 'rm -f "$tmp"' EXIT
if ! leer >"$tmp" 2>/dev/null; then
  echo "❌ No se pudo leer el archivo (¿está corrupto o es otro formato?)." >&2
  exit 1
fi

bytes="$(wc -c <"$tmp")"
if [ "$bytes" -lt "$MINIMO_BYTES" ]; then
  echo "❌ El volcado es demasiado pequeño ($bytes bytes): no parece una base completa." >&2
  exit 1
fi

faltan=()
for t in "${TABLAS[@]}"; do
  # Tabla definida (esquema) …
  if ! grep -q "^CREATE TABLE public\.${t} " "$tmp"; then faltan+=("${t} (estructura)"); fi
  # … y su sección de datos presente (aunque esté vacía, pg_dump la escribe).
  if ! grep -q "^COPY public\.${t} " "$tmp"; then faltan+=("${t} (datos)"); fi
done

# Un volcado interrumpido no trae su cierre. Se mira el FINAL del archivo: el
# respaldo lleva dos volcados seguidos y el primero también cierra.
if ! tail -n 5 "$tmp" | grep -q "PostgreSQL database dump complete"; then
  faltan+=("el cierre del volcado (se cortó a medias)")
fi

if [ "${#faltan[@]}" -gt 0 ]; then
  echo "❌ El respaldo está incompleto. Falta:" >&2
  printf '   - %s\n' "${faltan[@]}" >&2
  exit 1
fi

lineas="$(wc -l <"$tmp")"
echo "✅ Respaldo legible: ${bytes} bytes, ${lineas} líneas, ${#TABLAS[@]} tablas del negocio presentes."
