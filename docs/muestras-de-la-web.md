# Las muestras de la web, como plantillas de Studio

Las 12 invitaciones de muestra de **invifty.com** viven en el código de la web (React). Para que también
existan en Studio, cada una se convirtió en un **HTML autocontenido** (`src/config/plantillas-web/<slug>.ts`)
que se importa a **Plantillas → Mis plantillas HTML** con un botón.

## Para el equipo

1. Entra a **Plantillas → Mis plantillas HTML**.
2. Pulsa **Importar las 12 muestras**. Es seguro repetirlo: las que ya existen (mismo nombre) se saltan y no se
   pisa lo que hayas editado.
3. Entran como **listas** y **sin publicar**. Abre cada una, revísala y, si te convence, publícala en el catálogo.

Cada plantilla se detecta igual que las que haces tú: colores, tipografías, textos, imágenes, enlaces y secciones
quedan editables. La confirmación de asistencia usa el puente de Studio (`<form data-invifty-rsvp>`).

## Qué trae cada una y qué no

- Trae **todas sus secciones** (las mismas de la muestra de la web) y su diseño tal cual.
- La **cuenta regresiva** cuenta hacia la fecha de la muestra; si esa fecha pasa, se corre de año en año para que
  nunca marque ceros. Al usar la plantilla en un pedido real hay que poner la fecha real (texto y cuenta).
- No traen: el sobre de entrada animado, la música de fondo, el cambio ES/EN, la vista ampliada de la galería ni
  la barra superior de la web. Eso era comportamiento de React que no existe en un HTML estático.
- Las fotos de muestra son enlaces externos; la foto de portada de dos de ellas va incrustada y Studio la aloja
  la primera vez que se guarda la plantilla en el editor.

## Para quien mantenga esto

- `scripts/muestras-web/convertir.mjs` genera el HTML a partir de la web en marcha (Playwright): toma el DOM ya
  abierto, le pone el CSS, un guion mínimo (menú, cuenta regresiva, copiar cuenta, .ics) y cablea la confirmación.
- `src/lib/importar-muestras.ts` (lógica pura) y `src/lib/acciones-importar-muestras.ts` (acción del botón).
- `pruebas/importar-muestras.prueba.ts` comprueba que cada muestra se convierte en plantilla editable, conserva
  todas sus secciones y no arrastra nada de la web.
- Los archivos de `plantillas-web/` son **generados**: no se editan a mano, se vuelven a generar.
