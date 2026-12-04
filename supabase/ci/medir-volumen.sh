#!/usr/bin/env bash
# MEDIR EL RENDIMIENTO CON VOLUMEN (tarjeta 8.8)
# ================================================
# Siembra una base desechable con el volumen de la tarjeta (≥ 100.000 visitas, 20.000 pedidos,
# 100 agencias, una agencia grande con 500 invitaciones y 2 años de movimientos) y mide, una a una,
# las consultas con las que cargan los reportes del equipo y las pantallas del portal. Falla si
# alguna pasa del límite (2 s por defecto, LIMITE_MS).
#
# No corre en el CI (los tiempos de una máquina compartida son ruido): se corre a mano antes de un
# lanzamiento o tras cambiar una consulta.
#   DB_URL=postgresql://postgres:clave@localhost:5432/volumen supabase/ci/medir-volumen.sh
set -euo pipefail
set +x
if [ -z "${DB_URL:-}" ]; then echo "❌ Falta DB_URL (una base VACÍA y desechable)." >&2; exit 2; fi
cd "$(dirname "${BASH_SOURCE[0]}")/../.."
LIMITE_MS="${LIMITE_MS:-2000}"
sql() { psql "$DB_URL" -v ON_ERROR_STOP=1 -q "$@"; }
existentes="$(psql "$DB_URL" -Atqc "select count(*) from information_schema.tables where table_schema = 'public'")"
if [ "$existentes" != "0" ]; then echo "❌ La base no está vacía. Esto es para una base desechable." >&2; exit 1; fi

echo "▶ Esquema…"
sql -f supabase/ci/stubs-supabase.sql -o /dev/null
sql -f supabase/schema.sql -o /dev/null 2>/dev/null
for f in supabase/migrations/202612*.sql; do sql -f "$f" -o /dev/null 2>/dev/null || true; done

echo "▶ Sembrando el volumen (puede tardar un minuto)…"
sql -o /dev/null <<'SQL'
set session_replication_role = replica;  -- se siembra sin disparadores (los del libro recalcularían cada fila)

insert into public.agencias (id, nombre, codigo)
select ('a0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'Agencia ' || n, 'agencia-' || n from generate_series(1, 100) n;

insert into public.clientes (id, nombre, telefono)
select ('c0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'Cliente ' || n, '1809' || lpad(n::text, 7, '0') from generate_series(1, 20000) n;

-- 20.000 pedidos en 2 años. La agencia 1 es la grande (500); las demás se reparten otros ~5.000.
insert into public.pedidos (id, cliente_id, tipo_evento, plan, precio, estado, origen, agencia_id, canal, utm, creado_en, precio_venta_agencia, costo_cupo, cupo_plan)
select ('d0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, ('c0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
       (array['boda','xv_anos','cumpleanos','bautizo'])[1 + n % 4], (array['esencial','popular','premium','luxury'])[1 + n % 4], 2500,
       (array['nuevo','formulario_enviado','formulario_completado','en_diseno','revision_cliente','activa','vencida','cancelado'])[1 + n % 8],
       case when n <= 5500 then 'portal_agencia' else 'equipo' end,
       case when n <= 500 then 'a0000000-0000-4000-8000-000000000001'::uuid when n <= 5500 then ('a0000000-0000-4000-8000-' || lpad((2 + n % 99)::text, 12, '0'))::uuid end,
       case when n <= 5500 then 'agencia' else (array['anuncio','web','referido','directo','sin_clasificar'])[1 + n % 5] end,
       case when n % 5 = 0 then '{"source":"instagram","campaign":"bodas-dic"}'::jsonb else '{}'::jsonb end,
       now() - ((n % 730) || ' days')::interval - ((n % 24) || ' hours')::interval,
       case when n <= 5500 then 3000 end, case when n <= 5500 then 1500 end, case when n <= 5500 then 'popular' end
from generate_series(1, 20000) n;

insert into public.pagos (pedido_id, monto, tipo, metodo, fecha)
select ('d0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 1000 + n % 3000, 'pago', 'transferencia', now() - ((n % 730) || ' days')::interval from generate_series(1, 20000) n;

insert into public.leads (nombre, telefono, tipo_evento, fuente, clave_idempotencia, creado_en)
select 'Lead ' || n, '1829' || lpad(n::text, 7, '0'), 'boda', (array['web','instagram','referido'])[1 + n % 3], 'vol-' || n, now() - ((n % 730) || ' days')::interval from generate_series(1, 30000) n;

-- 120.000 visitas del espacio (la tarjeta pide ≥ 100.000), repartidas en 13 meses.
insert into public.visitas_espacio (evento, canal, agencia_id, plantilla, tipo_evento, huella, dia, creado_en)
select (array['vista_espacio','vista_plantilla','eleccion'])[1 + n % 3], (array['agencia','anuncio','web','referido','directo'])[1 + n % 5],
       case when n % 5 = 0 then ('a0000000-0000-4000-8000-' || lpad((1 + n % 100)::text, 12, '0'))::uuid end,
       'editorial', 'boda', md5(n::text) || md5((n * 7)::text), (current_date - (n % 395)), now() - ((n % 395) || ' days')::interval
from generate_series(1, 120000) n;

-- Libro de la agencia grande: compras cada mes durante 2 años y un consumo por pedido; las demás, algo más chico.
insert into public.agencia_movimientos (agencia_id, plan, delta, motivo, clave_idempotencia, creado_en)
select ('a0000000-0000-4000-8000-' || lpad(a::text, 12, '0'))::uuid, 'popular', 25, 'compra', 'vc:' || a || ':' || m, now() - (m * 30 || ' days')::interval
from generate_series(1, 100) a, generate_series(0, 23) m where a = 1 or m < 3;
insert into public.agencia_movimientos (agencia_id, plan, delta, motivo, pedido_id, clave_idempotencia, creado_en)
select p.agencia_id, 'popular', -1, 'consumo', p.id, 'vco:' || p.id, p.creado_en from public.pedidos p where p.agencia_id is not null;
insert into public.agencia_paquetes (agencia_id, plan, cantidad, precio_unitario, creado_en)
select ('a0000000-0000-4000-8000-' || lpad(a::text, 12, '0'))::uuid, 'popular', 25, 1500, now() - (m * 30 || ' days')::interval from generate_series(1, 100) a, generate_series(0, 23) m where a = 1 or m < 3;
insert into public.agencia_pagos (agencia_id, monto, creado_en)
select ('a0000000-0000-4000-8000-' || lpad(a::text, 12, '0'))::uuid, 37500, now() - (m * 30 || ' days')::interval from generate_series(1, 100) a, generate_series(0, 23) m where a = 1 or m < 3;

insert into public.historial_estados (entidad, entidad_id, estado_anterior, estado_nuevo, creado_en)
select 'pedido', p.id, 'nuevo', 'formulario_enviado', p.creado_en from public.pedidos p;
insert into public.auditoria (accion, entidad, entidad_id, usuario_email, detalles, creado_en)
select 'cupo:consumir', 'pedido', p.id, 'equipo@ejemplo.test', '{}'::jsonb, p.creado_en from public.pedidos p;

-- El portal: la agencia 1 con su usuario.
insert into auth.users (id, email) values ('aa000000-0000-4000-8000-0000000000a1', 'grande@volumen.test');
insert into public.cuentas_agencia (agencia_id, usuario_id, email, estado) values ('a0000000-0000-4000-8000-000000000001', 'aa000000-0000-4000-8000-0000000000a1', 'grande@volumen.test', 'activa');
insert into public.miembros_agencia (cuenta_id, usuario_id, email) select id, usuario_id, email from public.cuentas_agencia;
set session_replication_role = origin;
analyze;
SQL
resumen="$(psql "$DB_URL" -Atq -c "select (select count(*) from pedidos) || ' pedidos, ' || (select count(*) from visitas_espacio) || ' visitas, ' || (select count(*) from agencias) || ' agencias, ' || (select count(*) from agencia_movimientos) || ' movimientos de cupos, ' || (select count(*) from auditoria) || ' auditorías'")"
echo "  ✓ $resumen"

fallos=0
medir() { # etiqueta, consulta [, rol]
  local rol="${3:-}" prefijo=""
  [ -n "$rol" ] && prefijo="set local role authenticated; select set_config('request.jwt.claim.sub','aa000000-0000-4000-8000-0000000000a1',true); "
  local ms
  ms="$(\
        python3 - "$DB_URL" "$prefijo" "$2" <<'PY'
import subprocess, sys, time
db, prefijo, consulta = sys.argv[1], sys.argv[2], sys.argv[3]
mejor = None
for _ in range(3):  # el mejor de 3: la primera vez llena la caché
    t = time.perf_counter()
    r = subprocess.run(["psql", db, "-Atq", "-v", "ON_ERROR_STOP=1", "-c", f"begin; {prefijo} select count(*) from ({consulta}) t; commit;"], capture_output=True, text=True)
    d = (time.perf_counter() - t) * 1000
    if r.returncode != 0:
        print("ERROR " + r.stderr.strip().splitlines()[-1]); sys.exit(0)
    mejor = d if mejor is None else min(mejor, d)
print(int(mejor))
PY
)"
  if [[ "$ms" == ERROR* ]]; then printf '  ✗ %-58s %s\n' "$1" "$ms" >&2; fallos=$((fallos + 1)); return; fi
  local marca="✓"; if [ "$ms" -gt "$LIMITE_MS" ]; then marca="✗ LENTA"; fallos=$((fallos + 1)); fi
  printf '  %s %-58s %6s ms\n' "$marca" "$1" "$ms"
}

echo "▶ Midiendo (mejor de 3, incluye ~40 ms de arranque de psql)…"
echo "  — Reportes del equipo (lo que cargarDatosDeReporte pide) —"
medir "pedidos: los 5.000 más recientes" "select id, cliente_id, canal, agencia_id, estado, plan, tipo_evento, origen, precio, utm, creado_en from pedidos order by creado_en desc limit 5000"
medir "pagos: los 5.000 más recientes" "select pedido_id, monto, tipo, anulado_en, fecha from pagos order by fecha desc limit 5000"
medir "leads: los 5.000 más recientes" "select fuente, estado, creado_en from leads order by creado_en desc limit 5000"
medir "embudo por canal, último año" "select * from embudo_canales(now() - interval '365 days', now())"
medir "embudo por canal, últimos 30 días" "select * from embudo_canales(now() - interval '30 days', now())"
echo "  — Ficha de agencia (equipo) —"
medir "pedidos de la agencia grande (500)" "select id, plan, estado, cupo_plan, costo_cupo, precio_venta_agencia from pedidos where agencia_id = 'a0000000-0000-4000-8000-000000000001'"
medir "su libro de cupos completo" "select plan, delta, motivo, pedido_id, creado_en from agencia_movimientos where agencia_id = 'a0000000-0000-4000-8000-000000000001' order by creado_en desc"
medir "su historial: auditoría de sus 500 pedidos" "select accion, detalles, creado_en from auditoria where entidad = 'pedido' and entidad_id in (select id from pedidos where agencia_id = 'a0000000-0000-4000-8000-000000000001') order by creado_en desc limit 300"
echo "  — Portal de la agencia grande (con su sesión: las vistas) —"
for v in v_mi_agencia v_pedidos_agencia v_cupos_agencia v_paquetes_agencia v_abonos_agencia v_historial_agencia v_solicitudes_agencia; do
  medir "portal: $v" "select * from public.$v" authenticated
done
echo
if [ "$fallos" != "0" ]; then echo "❌ $fallos consulta(s) pasaron del límite de ${LIMITE_MS} ms (o fallaron)." >&2; exit 1; fi
echo "✅ Todas las consultas están por debajo de ${LIMITE_MS} ms con este volumen."
