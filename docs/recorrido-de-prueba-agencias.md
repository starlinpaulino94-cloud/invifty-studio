# Recorrido de prueba con dos agencias (puerta de la Fase 7)

Lo hace una persona en el sistema real (o en un entorno de pruebas conectado a un Supabase de pruebas), con **dos agencias de prueba** y un celular. Marca cada paso. Si algo falla, anótalo con una captura.

**Antes de empezar:** las migraciones `20261212`, `20261213` y `20261214` corridas; `supabase/probar-agencias.sql` y `supabase/probar-recorrido-agencias.sql` pegados en el SQL Editor con todo en ✅; `NOTIFICACIONES_EMAIL` y `RESEND_API_KEY` configurados (si quieres probar los correos).

## Preparación

- [ ] Crea **Agencia A** y **Agencia B** en el panel (`/panel/agencias`), cada una con un correo tuyo distinto.
- [ ] En la ficha de cada una: **Crear acceso**, copia el enlace de activación y actívalas en dos navegadores (o uno normal y uno privado). Cada una elige su contraseña.
- [ ] A cada una regístrale un **paquete** de plan Popular: A con 3 cupos, B con 1 cupo.

## Venta desde el portal

- [ ] Entra como A → «Nueva venta». Registra a **Ana** (tu propio WhatsApp), boda, plan Popular, precio 2500. Debe darte el enlace del formulario.
- [ ] Pulsa el botón dos veces rápido o recarga y repite: **no** debe crear dos pedidos ni gastar dos cupos (A debe tener 2 cupos, no 1).
- [ ] En el panel del equipo aparece la novedad «Venta de agencia» y el pedido en «Formulario enviado».
- [ ] Entra como B y registra a **Carla** (Popular, 2000): funciona. Intenta registrar a una segunda persona: debe decirte que **no tienes cupos**.
- [ ] Como B, pulsa «Solicitar cupos» (Popular, 5). En la ficha de B (equipo) aparece la solicitud: **apruébala** con un precio. B ve «Aprobada» y sus cupos suben.
- [ ] Pide otra vez lo mismo antes de que se resuelva: debe decir que ya tienes una solicitud en revisión. Prueba también **rechazar** otra con motivo: B ve el motivo.

## Cliente y equipo

- [ ] Abre el enlace del formulario de Ana desde tu celular y llénalo. Como A debes recibir el correo «ya llenó su formulario» (y el equipo su aviso). Ana pasa a «En cola de diseño» en el portal de A.
- [ ] El equipo diseña y **publica** la invitación de Ana. A recibe el correo «ya está publicada» y, en su portal, la invitación aparece como **Publicada con su enlace**.
- [ ] En el portal de A, entra a la invitación de Ana y **cambia el precio de venta** a 3000: la ganancia sube al instante. Prueba 0, -5 y 99999999: los rechaza. En el pedido (panel del equipo) aparece el historial del precio.
- [ ] Cancela el pedido de Carla (B) **antes de diseñar**: B recupera el cupo.

## Cero cruces y cuadre

- [ ] Como A: no ves nada de Carla ni de B en ninguna pantalla (Invitaciones, Cupos, Ganancias, Estado de cuenta). Pega a mano en la barra la dirección del detalle de la invitación de Carla: debe decir «no encontrada».
- [ ] Como B: lo mismo con Ana.
- [ ] Compara en la ficha de cada agencia (equipo) con su portal: cupos disponibles, ganancia, comprado/abonado. **Deben ser idénticos.** Usa «Entrar como la agencia» y comprueba que ves lo mismo, sin botones que escriben.
- [ ] En «Avisos», apaga «Cuando se publica una de mis invitaciones» en A, publica otra invitación de A y comprueba que **no** llega el correo.

## Móvil

- [ ] Todo lo anterior desde el celular con el portal de la agencia: ninguna pantalla se corta hacia los lados, los botones se tocan bien, el QR de «Mi enlace» abre el espacio de plantillas.

**La puerta se cierra cuando:** cero cruces entre agencias, el cuadre da 0 y la agencia ve su invitación publicada con su enlace.
