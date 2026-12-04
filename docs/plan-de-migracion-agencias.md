# Plan de migración a producción (tarjeta 8.5)

Qué correr, en qué orden, cómo comprobarlo y cómo volver atrás. Probado de punta a punta en una base
desechable con datos previos (`supabase/ci/ensayo-migracion.sh`, también en el CI): migrar → volver
atrás → migrar, sin perder un solo dato de lo que ya existía.

## Antes de empezar

1. **Respaldo**: confirma que el último respaldo automático es de hoy (`docs/backups-y-recuperacion.md`)
   y haz uno manual desde Supabase (Database → Backups) justo antes.
2. Hazlo fuera de horas de uso. Ninguna migración tarda más de unos segundos con el volumen de hoy.
3. Cada migración es **repetible** (`if not exists`, `create or replace`): si se corta, se vuelve a correr.

## Orden (SQL Editor de Supabase, una por una, en este orden)

| # | Migración | Qué trae |
|---|---|---|
| 1 | `20261208090000_canal-de-origen` | canal, UTM y primer contacto en pedidos y leads |
| 2 | `20261208100000_canal-clasificar-historico` | clasifica el histórico (no toca `actualizado_en`) |
| 3 | `20261209090000_visitas-espacio-y-embudo` | embudo del espacio de plantillas |
| 3b | `20261210090000_gastos-canal` | gastos por canal |
| 3c | `20261211090000_alertas-control` | memoria de las alertas de control |
| 4 | `20261212090000_agencias-cupos` | libro de cupos, paquetes, abonos, precios |
| 5 | `20261213090000_portal-agencia` | cuentas, miembros, vistas del portal |
| 6 | `20261214090000_ventas-portal-agencia` | solicitudes, historial de precio, avisos |
| 7 | `20261215090000_acuerdo-agencias` | aceptación del acuerdo (apagado) |
| 8 | `20261216090000_historial-precios-borrado` | permite borrar datos con historial de precios |

(La lista exacta y el estado de cada una está en `docs/migraciones.md`; las ya corridas se saltan.)

## Verificar después de CADA una

- Pega `supabase/verificar-instalacion.sql`: todo debe salir ✅.
- Tras la 5 y la 6: pega `supabase/probar-agencias.sql` y `supabase/probar-recorrido-agencias.sql`
  (hacen `rollback` al final; no dejan datos). Todas las líneas deben decir ✅.
- Abre el panel: el Tablero, Pedidos y Canales deben cargar. Los pedidos viejos aparecen con canal
  «sin clasificar» si no se pudo deducir (es esperado, se corrige a mano).

## Si algo sale mal: vuelta atrás

`supabase/rollback/<misma-migración>.sql`, **en orden inverso** al de arriba. Cada uno deja las tablas
viejas como estaban y elimina solo lo nuevo. Aviso honesto: si ya hay datos reales en las tablas
nuevas (cupos, ventas del portal), volver atrás **los borra**; en ese caso restaura el respaldo y no
el rollback.

## Despliegue del código

El código nuevo tolera que falte una migración (las pantallas dicen «falta correr…»), pero no al
revés: **primero la base, luego el código**. Tras desplegar: probar `/api/salud` y entrar a `/agencia/entrar`
con una cuenta de prueba.
