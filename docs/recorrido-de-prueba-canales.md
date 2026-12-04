# Recorrido de prueba de punta a punta (canales y embudo)

Tarjeta 2.6 del tablero. Se hace **una vez** después de correr las migraciones
`20261208090000`, `20261208100000` y `20261209090000`, y se repite cada vez que
se toque la atribución. Los números se miran en **Embudo por canal**
(`/panel/canales/embudo`).

Hazlo con un celular de verdad, no con el navegador del escritorio: el
objetivo es descubrir lo que falla en un teléfono (cookies, previsualizaciones
de WhatsApp, Safari).

## Antes de empezar

1. Cierra la sesión del panel en el navegador que vas a usar (el equipo con la
   sesión iniciada **no cuenta** como visita). Lo mejor: el celular.
2. Anota el embudo actual de los últimos 7 días (captura de pantalla).
3. Crea **tres enlaces** en **Enlaces de campaña** (`/panel/canales/enlaces`):

   | Enlace | Tipo | Plataforma | Campaña |
   |---|---|---|---|
   | A | Anuncio pagado | instagram | prueba-embudo |
   | B | (el de una agencia de prueba, en **Agencias**) | — | — |
   | C | Referido | whatsapp | prueba-referido |

## El recorrido (por cada enlace)

Envíate el enlace **por WhatsApp** y ábrelo desde ahí (es como llegan los
clientes de verdad).

| # | Qué haces | Qué debe pasar |
|---|---|---|
| 1 | Abrir el enlace desde WhatsApp | Carga el espacio de plantillas |
| 2 | Abrir una plantilla | Se ve la plantilla; hay botones «Copiar enlace» y «Elegir» |
| 3 | «Elegir» con un nombre y WhatsApp de prueba | Pantalla «¡Recibimos tu elección!» (no abre el formulario) |
| 4 | En el panel, abrir el pedido nuevo | Insignia de canal correcta (Anuncio · instagram · prueba-embudo / Agencia · … / Referido) |
| 5 | Registrar un pago de prueba y pulsar «Enviar formulario» | El pedido pasa a «formulario enviado» |
| 6 | Llenar el formulario y completarlo | Pasa a «formulario completado» |
| 7 | Mirar **Embudo por canal** | Ver «Qué debe sumar 1» abajo |

### Qué debe sumar 1

En la fila del canal del enlace (y de la agencia, en el enlace B):
**Visitas 1 · Vieron una plantilla 1 · Eligieron 1 · Pedidos 1 · Pagaron 1 ·
Formulario completo 1**. «Entregados» queda en 0 hasta entregar.

## Comprobaciones que hay que hacer

- [ ] **Chrome de Android**, **Safari de iOS** y **desde WhatsApp**: las 3
      suman 1 en el canal correcto.
- [ ] **Cookie bloqueada** (modo privado con «bloquear todas las cookies»):
      el enlace de agencia sigue atribuyendo (la agencia viaja en la solicitud);
      un enlace con solo UTM puede caer en «Directo» — es lo esperado.
- [ ] **Primer contacto gana**: abre el enlace A, y luego (sin borrar cookies)
      el enlace B y elige. El pedido debe quedar en **Anuncio**, no en Agencia.
- [ ] **Recargar 20 veces** la misma plantilla: «Vieron una plantilla» sigue en 1.
- [ ] **Compartir el enlace por WhatsApp** (solo enviarlo, sin abrirlo) no suma
      ninguna visita.
- [ ] **Entrar al espacio con la sesión del panel iniciada** no suma visitas.
- [ ] **Agencia pausada**: pausa la agencia de prueba y abre su enlace: entra
      como «Directo», no como agencia.
- [ ] **Corregir el canal** de un pedido con un motivo: el embudo lo mueve de
      canal de inmediato.

## Si algo no cuadra

- Visitas en 0 pero el espacio carga: ¿corriste `20261209090000`? ¿hay un
  bloqueador de anuncios en el celular? (puede bloquear el conteo)
- Pedido «Sin clasificar»: ¿corriste `20261208090000` **antes** de elegir?
- Todo cae en «Directo»: ¿el enlace llegó sin `?ag=` ni `utm_*`? (WhatsApp a
  veces recorta enlaces largos: compara con el enlace original).

**Puerta de la Fase 2:** no se construyen los reportes bonitos (Fase 4) hasta
que este recorrido cuadre en Chrome de Android, Safari de iOS y WhatsApp.
