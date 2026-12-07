# Agencias: manual del equipo (tarjeta 8.4)

Para quien atiende el panel. Las reglas de fondo están en `docs/cupos-de-agencias.md` y
`docs/portal-de-agencias.md`; aquí, **qué hacer y cuándo**.

## Dar de alta una agencia
1. `Panel → Agencias → Nueva`: nombre, **código** (va en su enlace `?ag=código`; no se cambia después),
   contacto. Elige su **modelo**: *cupos prepagados*, *crédito* (puede gastar sin saldo hasta un
   límite) o *comisión* (no gasta cupos).
2. En su ficha, **Acceso al portal → crear cuenta** con su correo: le llega un enlace para poner su
   contraseña (caduca; se puede reenviar). Mientras no lo use, la cuenta está «pendiente».
3. Registra su **primer paquete** (o una cortesía). *Sin ningún movimiento en el libro la agencia
   no gasta cupos ni puede vender desde el portal.*

## Venderle un paquete
Ficha de la agencia → **Registrar paquete**: plan, cantidad, precio unitario (el sugerido sale de
`src/config/mayorista.ts`; el mínimo sugerido es 10). Luego **Registrar abono** cuando pague. El
estado de cuenta (lo que ella ve) sale de paquetes y abonos.
- Un error se corrige **anulando** (el libro nunca se edita), no borrando.
- **Ajustar cupos** (regalo, corrección) exige motivo y queda en el historial.

## Regalar invitaciones (cortesías)
Para agradecer su trabajo, dar el enganche inicial, compensar un problema o una promoción:
`Agencias → [agencia] → 🎁 Regalar invitaciones`. Eliges plan, cuántas (1 a 100 por regalo) y la **razón**
(«Otra razón» exige explicarla). Solo el propietario o un admin puede (permiso «anular pagos»).
- Suma cupos al libro como **cortesía**: no es una compra, no suma deuda y no aparece en su estado de cuenta.
- **Se gastan primero y le salen gratis** (costo 0): cuando vende una, toda la venta es ganancia suya.
- Ella ve «🎁 Regalo de Invifty» en sus cupos y un aviso en su resumen, y recibe un correo (si no lo apagó).
  **La razón que escribiste es solo interna** (libro y auditoría): ella no la ve.
- En su ficha ves cuántas le has regalado y cuánto valen a precio de lista.
- Un regalo no se puede «quitar»: si fue un error, hazlo con un **Ajuste** negativo y su motivo.

## Cupos: cuándo se gastan
Se gasta **1 cupo** del plan cuando se envía el formulario al cliente (o cuando la agencia registra
la venta en el portal). Se devuelve solo si el pedido se cancela **antes del diseño**. Si cambia de
plan, el cupo se mueve. Un pedido nunca gasta más de uno.
Si una agencia se queda sin cupos, su pedido queda **pendiente de aprobación**: tú autorizas con
motivo (queda anotado) o le pides que compre.

## Solicitudes de cupos
Cuando la agencia pide cupos desde el portal te llega un aviso: `Agencias → [agencia] → Solicitudes`.
**Aprobar** registra el paquete al precio que tú pongas; **Rechazar** pide un motivo y se lo avisamos.
No se aprueba sin tener el pago o el acuerdo de pago.

## Disputas de atribución («¿de quién es este cliente?»)
- El canal sale del **primer contacto** y se puede corregir a mano en el pedido (queda en el
  historial con quién y por qué).
- Si un cliente ya existente llega por el enlace de una agencia, el sistema **no se lo atribuye**
  y lo anota en el pedido: confirma con la agencia y, si corresponde, asígnaselo tú desde «Canal».
- Si un pedido ya gastó cupo, el sistema **no deja cambiarle la agencia**: se corrige con un ajuste
  del libro (motivo obligatorio).
- Todo esto se ve en `Agencias → [agencia] → Historial` y en la sección «Cambios de canal, cupo y
  precio» del pedido.

## Suspender y reactivar
`Acceso al portal → Suspender`: la agencia deja de ver datos al instante (la base lo impide; el bloqueo
de la cuenta es el segundo cerrojo). **No revoca sesiones abiertas** de inmediato. Reactivar la deja
como estaba. Para olvidos de contraseña: **Generar enlace de recuperación** (no hay «olvidé mi
contraseña» público a propósito) y mándaselo por WhatsApp.

## Entrar como la agencia (soporte)
`Agencias → [agencia] → Entrar como`: ves **exactamente** lo que ella ve, en solo lectura. Queda
registrado quién entró y cuándo. Úsalo para responder «no me sale X», no para vender por ella.

## Lo que la agencia NO ve
Teléfono, correo ni notas del cliente, pagos del cliente, respuestas del formulario, fotos, notas
internas, otras agencias. Si alguna vez ves lo contrario, **suspende y avísanos**.

## Cada mes (15 minutos)
Ver `docs/piloto-y-lanzamiento-agencias.md` → «Rutina mensual».
