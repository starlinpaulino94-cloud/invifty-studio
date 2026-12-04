# Portal de la agencia (Fase 6, v1: ver y controlar)

Cada agencia tiene su propio espacio en `/agencia`: sus invitaciones vendidas, cuántos cupos le quedan de cada plan, sus ganancias, su enlace con QR y su estado de cuenta. **La v1 es de solo lectura**: lo único que la agencia hace es pedir más cupos (un aviso al equipo; no toca el libro).

Migración: `supabase/migrations/20261213090000_portal-agencia.sql`. Lógica pura: `src/lib/portal-agencia.ts`. Pantallas: `src/components/agencia/`. Prueba de aislamiento: `supabase/probar-agencias.sql` (corre en el CI).

## Cómo entra una agencia

1. El equipo abre la ficha de la agencia (`/panel/agencias/<id>`) → «Acceso de la agencia a su portal» → escribe el correo de la agencia → **Crear acceso**.
2. Copia el mensaje de WhatsApp con el enlace de activación (`/activar/<token>`: de un solo uso, vence a los 7 días).
3. La agencia abre el enlace y **elige su propia contraseña**. Nunca se genera ni se manda una contraseña.
4. Entra por `/agencia/entrar`. Si pierde la contraseña, el equipo genera un enlace de recuperación (vence en 24 horas, un solo uso).
5. **Suspender** cierra por dos puertas a la vez: la cuenta pasa a «suspendida» (no ve nada) y el usuario queda baneado en el login. Reactivar abre las dos. No se borra nada.

## Qué ve la agencia (decisión 0.5: «lo mínimo útil»)

| Ve | No ve (la base no se lo entrega) |
|---|---|
| Nombre del cliente, tipo y fecha del evento, plan | Respuestas del formulario, fotos y videos |
| Estado del pedido **en palabras simples** y su línea de tiempo | Lista de invitados y confirmaciones |
| Enlace de la invitación publicada | Pagos del cliente a Invifty |
| Su precio de venta, el costo de su cupo y su ganancia | Notas internas del equipo y motivos de autorizaciones |
| Su libro de cupos, paquetes y abonos | Teléfono y correo del cliente |
| — | Cualquier dato de otra agencia, anuncios o ganancias por canal |

**Teléfono del cliente:** la matriz 0.5 dice «solo si la agencia lo registró ella». En la v1 las agencias no registran nada, así que **no se muestra**. Queda pendiente la decisión del propietario si lo quiere siempre visible.

## Cómo se garantiza (no es solo ocultar botones)

- La agencia **no tiene ninguna política** sobre las tablas base (`pedidos`, `clientes`, `pagos`, `formularios`…). Lo único que puede leer son **6 vistas** (`v_mi_agencia`, `v_pedidos_agencia`, `v_cupos_agencia`, `v_paquetes_agencia`, `v_abonos_agencia`, `v_historial_agencia`) que filtran por `mi_agencia_id()` (la agencia del usuario firmado) y solo tienen las columnas permitidas. Las columnas prohibidas no existen en ningún objeto que pueda leer.
- Las vistas son `security_barrier` (el filtro por agencia se aplica antes que cualquier condición que la persona agregue) y están cerradas a `anon`.
- `mi_agencia_id()` devuelve `null` si la cuenta no está activa, si la agencia está en pausa, o si la sesión es de un cliente o del equipo.
- Todo es de lectura: tampoco se puede escribir a través de las vistas.
- `supabase/probar-agencias.sql` (28 comprobaciones, en cada CI) se hace pasar por cada usuario (`set role authenticated` + claims) y comprueba: A solo ve lo suyo y B lo suyo; **ninguna** tabla base devuelve filas a una agencia; ninguna columna prohibida está en las vistas; no puede escribir ni cambiar su propia cuenta; suspendida/en pausa/cliente/equipo no entran por esa puerta; `anon` no lee nada. Se verificó que **detecta una fuga** (se le agregó a propósito una política abierta y la prueba falló).

## Las pantallas

Resumen · Invitaciones (con filtros y detalle con línea de tiempo) · Cupos (con «Solicitar más cupos») · Ganancias (por mes y por plan, CSV para Excel) · Mi enlace (copiar, QR PNG/SVG, mensaje de WhatsApp y variante por tipo de evento) · Estado de cuenta (imprimir / guardar como PDF) · Ayuda.

Las cifras salen de las **mismas funciones puras** que la ficha del equipo (`economiaDeAgencia`, `desglosePorPlan`); una prueba comprueba que el portal y la ficha no pueden discrepar.

## «Entrar como la agencia» (soporte, solo lectura)

Botón en la ficha de la agencia → `/agencia/ver/<id>`. Muestra las mismas pantallas con los mismos números, leyendo con la sesión del propio equipo (no se suplanta a nadie), **sin botones que escriben ni descargas**, con una **franja fija** «Estás viendo el portal como X» que no se puede ocultar. Exige el permiso `gestionar_cuentas` en el servidor y cada uso queda en la auditoría (`agencia:entrar_como`: quién, a qué agencia, cuándo; una fila por persona y agencia cada 30 minutos).

## Lo que NO está en esta fase

- **Colaboradores de la agencia (6.11):** opcional y depende de la decisión 0.6; las tablas ya tienen `rol` y `permisos` para añadirlos sin cambiar ninguna política. No se construyó.
- **El acuerdo de uso con aceptación registrada (0.5 / 8.3):** está en borrador a la espera de revisión legal. El portal **no** lo exige todavía para entrar.
- **Número de WhatsApp de soporte:** `src/config/contacto.ts` está vacío a propósito (lo pone el propietario); mientras tanto el portal dice «el WhatsApp con el que te contactamos».
- **PDF del estado de cuenta:** se genera con «Imprimir / Guardar como PDF» del navegador (misma pantalla, sin menú), no con un PDF generado en el servidor.
