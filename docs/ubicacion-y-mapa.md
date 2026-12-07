# Ubicación del evento y mapa de la invitación

**Regla del dueño:** el mapa solo aparece si el cliente pegó el enlace de Google Maps de ese lugar. Sin enlace, la invitación
muestra únicamente la dirección que escribió: ni mapa, ni botones «Google Maps» / «Waze».

## Lo que ve y hace el cliente (formulario)
Cada lugar (ceremonia, recepción, misa, fiesta, celebración, evento…) se pregunta en **dos pasos**:
1. **Nombre y dirección escritos** — «primero el NOMBRE del lugar y, en la línea de abajo, su DIRECCIÓN». La primera línea sale como título
   del lugar y el resto como su dirección.
2. **Enlace de Google Maps** (opcional) — «abre Google Maps, busca el lugar, toca Compartir → Copiar enlace y pégalo aquí. Si no lo pegas,
   tu invitación mostrará solo la dirección, sin mapa». Mientras escribe, el formulario le dice al momento si el enlace sirve («✓ tu invitación
   mostrará el mapa») o no («no parece de Google Maps…»).

Se agrega solo a **todos** los eventos (`conMapas` en `src/config/formularios.ts`): la respuesta `mapa_x` va justo después de `lugar_x`.

## Cómo se decide (src/lib/mapa.ts)
- Se acepta solo `https` y dominios de Google Maps (`maps.app.goo.gl`, `goo.gl/maps`, `google.<país>/maps…`, `maps.google.<país>`). Se extrae el
  enlace aunque pegue un texto con más palabras. Cualquier otra cosa (otro sitio, `javascript:`, dominios parecidos) se descarta.
- El mapa incrustado **nunca** usa el texto pegado: se arma una URL de Google propia con las **coordenadas** del enlace (si es largo) o, si es un
  enlace corto (`maps.app.goo.gl`, que no trae coordenadas), con la **dirección escrita**. El botón «Google Maps» abre exactamente el enlace del
  cliente; «Waze» va a las mismas coordenadas o a la dirección.
- Se valida **al mostrar**, así un valor guardado a mano en la base tampoco puede colar nada.

## Para el equipo
En el editor de la invitación → «Lugares» hay un campo «Enlace de Google Maps»: pegarlo ahí activa el mapa de ese lugar; borrarlo lo quita.

## Cambio importante en invitaciones que ya existían
Antes el mapa se armaba solo a partir de la dirección. Con esta regla, **las invitaciones ya creadas que no tienen enlace dejan de mostrar el
mapa** (solo la dirección). Para devolvérselo a una, pegar el enlace en «Lugares» desde el editor. Las demos de la galería llevan enlaces de
ejemplo para que enseñen cómo luce el mapa.
