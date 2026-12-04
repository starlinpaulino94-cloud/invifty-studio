# Revisión de seguridad del portal de agencias (tarjeta 8.1)

Hecha en la Fase 8 sobre el código y las migraciones del repositorio. Dos pasadas:

1. **Mía**, mientras construía (cada ruta y acción: ¿de dónde sale la agencia?, ¿qué ve?).
2. **Independiente**: un revisor aparte, sin mis conclusiones, que solo leyó el código y los `.sql`
   (no ejecutó nada ni consultó la base real).

> **Lo que esta revisión NO es.** No hubo prueba de penetración, ni se consultó el Supabase real: lo
> dicho sobre vistas, permisos y políticas sale de los `.sql` y de las pruebas contra un Postgres
> local desechable. Si la base real se desvió de las migraciones, esto no lo ve. Para cerrar esa
> brecha, haz las 4 comprobaciones de la última sección contra la base real.

## Lo que se comprobó que está bien

- Las agencias **no tienen políticas** sobre las tablas base; leen siete vistas `v_*_agencia`
  (`security_barrier`, filtradas por `mi_agencia_id()`, solo lectura, sin notas, teléfonos, pagos del
  cliente ni respuestas). Excepción conocida: dos políticas de lectura sobre `cuentas_agencia` y
  `miembros_agencia` (su propia cuenta).
- Ninguna política usa `using (true)`; toda tabla creada tiene RLS.
- Toda escritura de la agencia pasa por una acción de servidor que saca la agencia de la **sesión**
  (`mi_agencia_id()`), nunca de un parámetro del navegador; un id de otra agencia responde «no
  encontrada». La carrera por el último cupo está cerrada en la base (bloqueo + índice único).
- Activación/recuperación: token aleatorio de 122 bits, caducidad, un solo uso (se quema con un
  `update` condicional), reenviar invalida el anterior, mensaje de entrada genérico (sin enumerar cuentas).
- «Entrar como la agencia»: solo lectura, con permiso `gestionar_cuentas`, con auditoría.
- Sin `dangerouslySetInnerHTML`, sin filtros `.or()`/`.ilike()` armados con texto del usuario; el CSV
  neutraliza fórmulas (`= + - @`).
- Pruebas contra Postgres real en el CI: 35 comprobaciones de aislamiento entre agencias + recorrido
  de dos agencias con cero cruces.

## Hallazgos de la revisión independiente y qué se hizo

| # | Gravedad | Hallazgo | Estado |
|---|---|---|---|
| 1 | Alta | `/api/public/elegir` reutilizaba la ficha de un cliente existente por teléfono y le ponía la agencia que mandara quien llamara: la agencia veía en su portal el **nombre real** del dueño de cualquier número. | **Arreglado.** Si el WhatsApp ya es de un cliente, el pedido no se atribuye a la agencia; se anota en el pedido para que el equipo decida. Queda: el freno por IP falla abierto (ver «Aceptado»). |
| 2 | Media | La agencia recibe el enlace `/f/<token>` del formulario del cliente, y ese token lee/reescribe respuestas y fotos. | **Aceptado, decisión del dueño.** Es el enlace del cliente y la agencia se lo reenvía a propósito. No se cerró porque el `POST` tras completar es necesario para las ampliaciones por cortesía. Opción si se quiere endurecer: que Invifty envíe el enlace y la agencia nunca lo reciba. |
| 3 | Media | `firmante()` daba rol «admin» a cualquier usuario con sesión que no estuviera en `equipo` (una agencia, o quien se registre). Los permisos no frenaban nada; la RLS salvaba casi todo. | **Arreglado.** Sin fila en `equipo` → error; solo «tabla/columna aún no existe» cede (igual que `decidirAcceso`). **Pendiente tuyo:** desactivar el registro público en Supabase Auth. |
| 4 | Media | Un borrador de invitación (`/i/<slug>`) lo veía cualquier usuario con sesión (una agencia incluida); la vista de la agencia entregaba el `slug` de todas. | **Arreglado** en la página (exige ser del equipo). El `slug` en la vista queda: ya no abre nada. |
| 5a | Media | Modelo `comision`: sin cupo, sin pago confirmado, sin tope diario. | **Abierto — decisión del dueño** (tope diario de ventas por agencia comisionista). |
| 5b | Media | Crédito permitido + libro vacío: se podían registrar ventas que no gastaban cupo ni quedaban como deuda. | **Arreglado**: sin ningún movimiento en el libro, la venta del portal no pasa. |
| 6 | Baja | «Ese WhatsApp ya está registrado» confirma si un número es cliente. | **Aceptado**: 40 intentos/10 min por agencia; el mensaje es lo que le sirve a la agencia legítima. |
| 7 | Baja | `/agencia`, `/activar`, `/recuperar` sin `X-Frame-Options` ni `no-store`; el token va en la ruta. | **Arreglado** (cabeceras y `Referrer-Policy: no-referrer`). |
| 8 | Baja | La agencia lee `cuentas_agencia` con todas sus columnas (incluye el correo de quien la creó). | **Pendiente** (baja): sustituir por una vista con solo `estado` y `avisos`. |
| 9 | Baja | Suspender no revoca sesiones; si el bloqueo falla solo se registra; un enlace de recuperación emitido antes de suspender sigue canjeándose. | **Pendiente** (baja). La RLS ya deja a una cuenta suspendida sin datos; el bloqueo de Auth es el segundo cerrojo. |
| 10 | Sospecha | Alguien podría registrar antes el correo de la agencia y bloquear su activación. | Se cierra al **desactivar el registro público** (misma acción pendiente que el #3). |
| 11 | Baja | `agencia_paquetes` y `agencia_pagos` no son «solo se agrega» (el libro de movimientos sí). | **Pendiente**: el estado de cuenta sale de ellas; añadir el mismo disparador. |
| 12 | Funcional | El historial de precios bloqueaba el borrado en cascada: no se podía eliminar un pedido ni una agencia con historial (impide cumplir un borrado de datos). | **Arreglado** con la migración `20261216090000_historial-precios-borrado` (+ 3 pruebas SQL). |

### Aceptado, a sabiendas

- **Freno de peticiones que falla abierto** (`limitarCompartido`): si el almacén de límites cae, las
  rutas públicas siguen abiertas en vez de cerrarse. Es una decisión de disponibilidad; el daño del
  #1 ya no depende de él.
- **Acuerdo de uso**: se exige en el layout, las acciones y el CSV, no en las vistas/API REST. Es una
  barrera de experiencia, no jurídica; el registro de aceptación sí es real. Y sigue **apagado** hasta
  la revisión legal.
- **Colaboradores** (tarjeta 6.11): `mi_agencia_id()` ignora `rol`; cuando existan, todos verán lo
  mismo que el propietario hasta que se implemente.
- `precio_venta_agencia` lo declara la agencia; nada paga comisión a partir de él. Si algún día se
  usa para pagar, es manipulable y habrá que validarlo.

## Otros defectos hallados en la Fase 8 (no de seguridad)

- Supabase recorta **en silencio** a «Max rows» (1000 por defecto) aunque se pida `.limit(20000)`:
  una suma de dinero o cupos con filas perdidas parece correcta. Todas las lecturas que suman ahora
  leen de mil en mil (`src/lib/paginar.ts`, con pruebas) y las listas largas de ids se parten en
  trozos. Quedan con tope fijo solo conteos de uso sin dinero (usos de plantillas, visitas de una
  invitación).
- El ensayo de migración con datos halló que el relleno de canal modificaba `pedidos.actualizado_en`
  (corregido en la migración; **en una base donde ya corrió, no se arregla hacia atrás**).

## Qué hacer tú (no se puede desde el código)

1. En Supabase Auth: **desactivar el registro público** («Allow new users to sign up» apagado) y
   revisar cuánto dura el JWT.
2. Contra la base real, con la sesión de una agencia de prueba: `GET /rest/v1/pedidos`, `/clientes`,
   `/pagos` y `/formularios` deben devolver `[]`.
3. `select has_table_privilege('authenticated','public.v_pedidos_agencia','UPDATE')` debe dar `false`
   para las siete vistas.
4. Correr los avisos de seguridad de Supabase (Advisors) y revisar que no haya tablas sin RLS.
5. Decidir los puntos 5a (tope de comisionistas) y 2 (quién envía el formulario).
