# Demos personalizadas para agencias

Una invitación de muestra que se le regala a cada agencia. Es una plantilla del
catálogo con los datos de ejemplo de siempre y, **al final de todo** (nunca en
la portada), una sección discreta de créditos: «ORGANIZACIÓN Y COORDINACIÓN»,
logo, nombre, botón de WhatsApp, teléfono y, si los hay, Instagram y zona.

Se ve en `/demo/<slug>` (pública para quien tiene el enlace, sin índice en
buscadores). No lleva barra del catálogo, aviso de borrador ni la firma de la
plataforma: no nombra a Invifty. Las confirmaciones que se envíen NO se guardan.

## Añadir una agencia

1. **Logo**: guárdalo en `public/agencias/` como PNG **negro sobre fondo
   transparente** (~360 px de ancho). Si viene en negro sobre blanco, conviértelo
   (lo oscuro pasa a ser opacidad). El logo se pinta con el color de texto de la
   paleta del diseño, así que también se lee sobre plantillas oscuras.
2. **Datos**: agrega una entrada en `src/config/demos-agencias.ts`. Instagram y
   zona son opcionales: si no los tienen, no pongas el campo y la línea no sale
   (nunca se inventan).
3. Comparte `/demo/<slug>`. Para enseñar otro diseño o evento sin tocar código:
   `?plantilla=editorial` o `?evento=xv_anos`.

`npm test` comprueba que la plantilla, el logo y el WhatsApp existan y que
ningún texto de la demo mencione a Invifty.

## Límites conocidos

- Los diseños de **código propio** (HTML pegado a mano) no pasan por el marco
  común y no muestran esta sección.
- El enlace «Política de privacidad» del formulario de confirmación apunta a la
  web de Invifty (es un requisito legal del formulario, no texto de la
  invitación).
