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
- **Número de WhatsApp de soporte:** `src/config/contacto.ts` usa el mismo WhatsApp comercial de la web (+1 809 613 4260). Si algún día se deja vacío, el portal vuelve a decir «el WhatsApp con el que te contactamos».
- **PDF del estado de cuenta:** se genera con «Imprimir / Guardar como PDF» del navegador (misma pantalla, sin menú), no con un PDF generado en el servidor.

---

# Fase 7: ventas desde el portal y avisos

Migración: `supabase/migrations/20261214090000_ventas-portal-agencia.sql`. Reglas puras: `src/lib/venta-agencia.ts`. Acciones: `src/lib/acciones-venta-agencia.ts`.

**Regla de oro (no cambió):** la agencia **no escribe nunca en la base directamente**. Cada acción comprueba quién es con `mi_agencia_id()` usando SU sesión, valida, y escribe con la clave del servidor solo sobre lo de SU agencia. Las acciones no reciben la agencia del navegador (una prueba lo exige). Un pedido de otra agencia responde «no encontrado», igual que si no existiera.

## «Nueva venta» (7.1)

`/agencia/nueva-venta`: nombre y WhatsApp del cliente, tipo de evento, plan (solo los que tienen cupo, el resto sale deshabilitado), plantilla, fecha y precio de venta (opcionales). Al enviar, en este orden:

1. idempotencia (la misma clave por intento: el doble clic devuelve el mismo enlace y no cobra otro cupo);
2. comprueba el cupo **antes** de crear nada (sin cupo del plan no se puede enviar; si la agencia es de comisión no gasta cupos);
3. crea cliente + pedido (`origen = portal_agencia`, canal agencia) + formulario;
4. gasta el cupo; **si falla, todo se deshace** (la agencia no queda cobrada sin pedido);
5. avisa al equipo (novedad en el panel y correo) y devuelve el enlace del formulario con el mensaje de WhatsApp listo.

Decisiones que tomé donde el plan no era del todo claro:
- **Sin cupo no se crea el pedido** (como dice la tarjeta). Es distinto del flujo del equipo, donde un pedido sin cupo queda «pendiente de aprobación»: en el portal la salida es «Solicitar cupos».
- **El cupo se gasta al registrar la venta**, que es el momento en que se le entrega el formulario al cliente (misma regla de siempre: cupo al enviar el formulario).
- **Un WhatsApp que ya es de otra persona de Invifty no se reutiliza ni se revela de quién es**: la agencia vería un nombre que ella no escribió. Responde «escríbenos y lo asociamos». Solo se reutiliza la ficha si ya tenía pedidos de esa misma agencia.
- Hay freno de 40 acciones cada 10 minutos por agencia.

## Editar el precio de venta (7.2)

En el detalle de cada invitación. Rechaza lo absurdo (cero, negativo, no numérico, o más de **100 veces** el precio de lista del plan: `LIMITE_PRECIO_VENTA_VECES_LISTA` en `src/config/mayorista.ts`) y **marca** (sin bloquear) vender por debajo del costo del cupo. La ganancia se actualiza al instante. Cada cambio queda en `precios_venta_historial` (quién, cuándo, de cuánto a cuánto; solo se agrega) y el equipo lo ve en la ficha del pedido. Solo pedidos propios y no cancelados.

⚠️ Los límites de precio (tarjeta 0.6) siguen sin decidir; el tope de 100× es de cordura, no comercial.

## Solicitar cupos y aprobación (7.4)

La agencia pide plan + cantidad → fila en `solicitudes_cupos` (una **pendiente** por agencia y plan; un índice único lo garantiza) y novedad para el equipo. En la ficha de la agencia, el equipo **aprueba** (se convierte en paquete con el precio por invitación que escriba y suma los cupos al libro) o **rechaza con motivo** (la agencia lo ve). Aprobar «reclama» la solicitud primero: dos personas aprobando a la vez no crean dos paquetes, y si el paquete falla la solicitud vuelve a pendiente. Todo el ciclo queda en auditoría. La agencia ve el estado de sus solicitudes en «Cupos».

## Avisos por correo a la agencia (7.3)

Cuando su cliente completa el formulario, cuando su invitación se publica (solo la primera vez) y cuando le quedan 3 cupos o menos de un plan. Salen por la **misma bandeja `avisos`** (con reintentos), con tipo `agencia_*`, y el destinatario es **siempre el correo de la cuenta de esa agencia**, buscado por su `agencia_id`. El correo solo dice lo que el portal ya muestra (nombre del cliente, plan, estado): nunca respuestas del formulario, teléfonos, correos ni el enlace del formulario del cliente.

La agencia apaga cada aviso en «Avisos» (todos encendidos por defecto). No se manda si la cuenta no está activa, si apagó ese aviso o si el envío no está configurado: en ese caso **no falla nada**.

Diferencias con la tarjeta, a propósito:
- **«Cupo por vencer» no existe**: los cupos no caducan.
- **Sin correo configurado, el aviso no queda en «Novedades»**: Novedades es la bandeja del equipo y llenarla con avisos de la agencia sería ruido. La agencia ve lo mismo en «Lo que requiere tu atención» de su Resumen.
- El envío usa la configuración actual (`RESEND_API_KEY` y `NOTIFICACIONES_EMAIL`): igual que el equipo.

## El recorrido completo (7.5)

`supabase/probar-recorrido-agencias.sql` (en cada CI, 18 comprobaciones) recorre en una base real, con dos agencias a la vez: compra de cupos → venta desde el portal → formulario → diseño → publicación → cancelación antes de diseñar (el cupo vuelve) → solicitud de cupos y aprobación. Comprueba **cero cruces** (cada agencia ve solo lo suyo), **cuadre en 0** (libro = comprado − vendido + devuelto; ganancia del portal = ganancia del equipo; un cupo como máximo por pedido), que la agencia ve su invitación **publicada con su enlace** y que repetir una venta no duplica ni cobra dos veces. Una prueba en memoria (`pruebas/venta-agencia.prueba.ts`) hace lo mismo con las funciones puras.

**Lo que esa prueba NO es:** un recorrido real con la aplicación, Supabase de verdad y un celular. Para eso está `docs/recorrido-de-prueba-agencias.md`, que es la **puerta de la Fase 7** y la tienes que hacer tú (o una persona de confianza).

## Diseño para el celular y para la PC

La agencia lleva el control desde su teléfono, así que el portal se diseña **primero para el celular** y se adapta a la PC:

- **Celular (menos de 768 px):** barra fija abajo, al alcance del pulgar: Resumen, Invitaciones, **Vender (+)** al centro, Cupos y «Más» (hoja con Ganancias, Mi enlace, Estado de cuenta, Avisos, Ayuda). Respeta la zona segura del iPhone. Botones de acción a todo el ancho, campos de 16 px (si no, el iPhone hace zoom al tocarlos) y cifras de dinero que se achican en vez de partirse en dos renglones.
- **PC y tablet:** pestañas arriba con todo a la vista, contenido centrado con el mismo ancho que la cabecera y la lista de invitaciones en dos columnas.
- Verificado con capturas a 360 px, 390 px y 1280 px (sin desborde horizontal en ninguna pantalla) y probado el menú «Más» (abre, cierra con Escape o al navegar). No se probó en teléfonos reales: abre el portal en el tuyo y dime qué se siente raro.
- Las cortesías se ven como «🎁 Regalo de Invifty» (Resumen, Cupos y el detalle de la invitación); la razón interna no se muestra (la vista de la agencia ni siquiera trae la nota).
