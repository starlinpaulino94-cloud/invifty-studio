# Demos personalizadas para agencias

La invitación de muestra que se le regala a cada agencia. Es una **invitación
de boda a medida, hecha para impresionar**: sobre que se abre (con música o en
silencio), portada con pétalos, cuenta regresiva viva, historia, mapa, programa
desplegable, paleta de vestimenta, galería con visor, mesa de regalos,
confirmación con confeti y música sintetizada. Y **al final de todo** (nunca en
la portada), una sección discreta de créditos de la agencia: «ORGANIZACIÓN Y
COORDINACIÓN», logo, nombre, botón de WhatsApp, teléfono y, si los hay,
Instagram y zona.

Se ve en `/demo/<slug>` (pública para quien tiene el enlace, sin índice en
buscadores). No lleva barra del catálogo ni aviso de borrador, y no nombra a
la plataforma en nada visible. Las confirmaciones que se envíen NO se guardan.

## Personalizarla para un invitado

`/demo/<slug>?para=Familia Pérez` pone el nombre en el sobre, en la portada y
en el formulario de confirmación. Es lo que más impresiona en una llamada:
se la mandas a la agencia con SU nombre, o con el de un cliente suyo.

## Dónde vive

- `src/lib/demo-lujo/` — la invitación: `estilos.ts`, `cuerpo.ts`, `guion.ts` y
  `index.ts` (que arma el HTML, calcula la fecha y escribe los créditos). Es un
  solo HTML autocontenido que corre en el iframe aislado de la plataforma, como
  cualquier invitación de código propio. La fecha es siempre un sábado a unos
  4 meses vista: la cuenta regresiva nunca está vencida.
- `src/config/demos-agencias.ts` — una entrada por agencia.
- Las fotos son las 7 de boda con licencia verificada de `public/muestra/`.

## Añadir una agencia

1. **Logo**: `node scripts/logo-agencia.mjs <imagen> <slug>`. Vuelve transparente
   lo blanco, recorta y deja el PNG en `public/agencias/<slug>.png` y el mismo
   PNG como data URI en `src/config/logos-agencias/<slug>.ts` (así la demo lo
   lleva dentro, sin depender de rutas). El logo se pinta con el color de texto
   de la paleta, así que se lee igual sobre fondo claro u oscuro.
2. **Datos**: agrega una entrada en `src/config/demos-agencias.ts` con
   `diseno: "lujo"` e importa el logo del paso anterior. Instagram y zona son
   opcionales: si no los tienen, no pongas el campo y la línea no sale (nunca
   se inventan).
3. Comparte `/demo/<slug>` (o con `?para=`).

`diseno: "plantilla"` arma la demo con una plantilla del catálogo
(`?plantilla=`, `?evento=`): más sencilla, útil para enseñar otro diseño.

`npm test` comprueba que los créditos sean lo último, que lo que falte se
omita, que el nombre del enlace no pueda inyectar nada, que no se nombre a la
plataforma y que las fotos sean las verificadas.

## Límites conocidos

- Los atributos `data-invifty-rsvp` / `data-invifty-mensaje` del formulario
  existen en el código fuente: son el contrato que hace que la confirmación
  llegue al panel. No se ven en la invitación.
- El enlace «Política de privacidad» del formulario de las plantillas del
  catálogo apunta a la web de la plataforma (requisito legal). El diseño "lujo"
  no lo lleva: sus confirmaciones no se guardan.
- La música es sintetizada en el navegador (una caja de música). Con una
  canción real, la invitación de código propio admite la suya.

## Diseño «navidad» — `/demo/concierto-navideno`

Invitación de código propio para un **Gran Concierto Navideño y Cena de Fin de Año** (jueves 10 de diciembre, 6:30 pm, Hotel Matum, Salón Imperial). Replica el tema del afiche del evento: verde esmeralda y dorado, luces navideñas, cinta dorada y tipografía Montserrat + Kaushan Script.

- **Sin créditos de agencia**: esa agencia no entregó datos, así que la entrada no lleva `creditos`.
- **Sin rostro, nombre ni lema de nadie en el código.** La foto del anfitrión entra por el marcador `{{PORTADA}}`: la plataforma lo sustituye por la **primera foto subida al pedido**. Sin foto se ve un marco «Foto del anfitrión». Solo se sube con el permiso de la persona.
- **Fecha fija** (10 dic 2026, -04:00): la cuenta regresiva termina ese día y luego muestra «¡Hoy es el gran día!» / «¡Gracias por acompañarnos!». Pasada la fecha, el enlace queda desactualizado.
- **Mapa**: el botón «Cómo llegar» abre el enlace de Google Maps entregado; el mapa embebido busca «Hotel Matum, Santiago de los Caballeros» (la ciudad se dedujo del afiche).
- **Sin sonido**: la invitación no reproduce música ni efectos (a pedido del cliente). El sobre se abre con un solo botón, «Abrir invitación».

Para publicarla como invitación real (con la foto del anfitrión):

```bash
npm run demo:html -- concierto-navideno
```

Pega `salida-demo/concierto-navideno.html` en el editor «Código propio» del panel y sube la foto como primera foto del pedido.
