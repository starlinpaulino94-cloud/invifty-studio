# Cómo reciben las confirmaciones los clientes (WhatsApp o panel con PIN)

En su formulario, justo en la pregunta de confirmación de asistencia (RSVP), el cliente elige **una** de dos vías:

| Vía | Qué escribe el cliente | Qué pasa con los invitados |
|---|---|---|
| 💬 **Por WhatsApp** | Solo su número (se le ofrece el que ya tenemos) | Al confirmar, la confirmación queda guardada **y** se les ofrece avisar por WhatsApp a ese número |
| 📲 **En mi panel de Invifty** | Un **usuario**, su **teléfono** y un **PIN de 4 o 6 números** (lo repite) | Al confirmar queda guardada; no se abre WhatsApp. El cliente las ve en su panel |

Solo aparece si el plan del pedido incluye la sección de confirmación (RSVP), igual que antes. Un formulario de antes de esta opción
sigue funcionando como siempre (se usa el WhatsApp del pedido).

## Dónde entra el cliente

`/anfitrion` → usuario + PIN → lo lleva a su panel de confirmaciones de siempre (`/lista/<token>`: quién viene, quién no, mesas, recepción…).
No es una cuenta de correo ni el portal de clientes (`/portal`, con correo y contraseña): es una puerta aparte, pensada para ser fácil.
El enlace secreto `/lista/<token>` sigue valiendo igual y es lo que se le manda si olvida su PIN.

## Por qué un PIN corto es aceptable aquí (y qué lo sostiene)

Un PIN de 4 dígitos se adivina probando 10 000 combinaciones, así que lo que protege no es el PIN sino que **probar sea lento**:

- **Cada intento se cuenta antes de comparar** (función SQL `intentar_acceso_anfitrion`, atómica: cien intentos a la vez no se saltan el tope).
  **5 fallos seguidos bloquean** el usuario 15 min; el siguiente bloqueo, 30; luego 60… hasta 24 h. Entrar bien lo borra todo.
- **Un freno por conexión** (15 intentos cada 10 min) y otro al crear el acceso desde el formulario.
- **Mismo mensaje para todo fallo** (usuario que no existe, PIN malo, bloqueado): no se puede ir descubriendo qué usuarios existen.
- **El PIN solo existe como hash** (scrypt con sal) mezclado con una clave que vive en el servidor y no en la base (`ANFITRION_PIN_CLAVE`,
  o `SUPABASE_SECRET_KEY` si no está). Quien solo se llevara la tabla no puede probar los 10 000 PIN por su cuenta.
- Se rechazan los PIN que cualquiera prueba primero (`0000`, `1111`, `1234`, `4321`, `123456`…). Los demás, aunque sean fáciles de recordar, valen.
- Lo único que abre es la lista de confirmaciones de **un** evento: nombres y respuestas de los invitados que confirmaron.
- El PIN **no viaja** en las respuestas del formulario (que el equipo lee y que van a los respaldos): va por su ruta
  (`POST /api/formulario/<token>/acceso`) y el servidor limpia cualquier clave extra de `config_rsvp`.

Lo que **no** protege: alguien que tenga a la vez la base y la clave del servidor (ahí manda el freno, no el hash).

## Qué ve y hace el equipo (ficha del pedido → «Cómo recibe las confirmaciones»)

- Si eligió WhatsApp o panel, su usuario, su teléfono, la dirección de entrada y cuándo entró por última vez. **Nunca el PIN.**
- Si se quedó **bloqueado**, el botón **Desbloquear** (permiso `gestionar_cuentas`, queda en la auditoría).
- Si olvidó el PIN: mándale el enlace secreto de su panel (tarjeta «Panel de confirmaciones del cliente», más abajo).

## Qué pasa en la invitación

- Eligió **panel** → `datos.rsvp.whatsapp = ""` y `datos.rsvp.canal = "panel"`: el formulario de confirmación se ve igual, guarda la
  confirmación y **no ofrece** el botón de WhatsApp.
- Eligió **WhatsApp** → `datos.rsvp.whatsapp` = el número que puso (puede ser distinto al del pedido).
- Sin elección (formularios de antes) → el WhatsApp del pedido, como siempre.
- Si más tarde cambia de WhatsApp a panel (o al revés) y la invitación ya está generada, se corrige en la tarjeta RSVP del editor.

## Base de datos

Migración `20261222090000_acceso-anfitrion.sql` (también en `schema.sql` y `verificar-instalacion.sql`; vuelta atrás en `supabase/rollback/`):
tabla `accesos_anfitrion` (sin políticas RLS: solo el servidor), funciones `intentar_acceso_anfitrion`, `acceso_anfitrion_correcto` y
`desbloquear_acceso_anfitrion` (solo `service_role`). `supabase/probar-acceso-anfitrion.sql` comprueba contra la base real los permisos,
el tope de intentos, la escalada del bloqueo y las restricciones (se corre en el CI, paso 9).

## Qué queda pendiente (honesto)

- **Aviso al cliente cuando llega una confirmación:** con el panel, nadie le avisa por WhatsApp; tiene que entrar a verlo. Un aviso por
  correo o push sería el siguiente paso.
- **Recuperar el PIN solo:** hoy lo resuelve el equipo mandando el enlace del panel. Un «olvidé mi PIN» con código por SMS exigiría un proveedor de SMS.
- Cambiar de vía después de enviar el formulario se hace desde el editor de la invitación; no hay pantalla de autoservicio para el cliente.
