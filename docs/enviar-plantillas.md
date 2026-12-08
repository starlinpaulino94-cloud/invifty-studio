# Enviar una plantilla para que la vean

Cada plantilla se puede mandar a alguien para que **vea el diseño** con datos de
ejemplo. Está en **Panel → Plantillas → (abrir una plantilla) → «6 · Enviar este
diseño»**, o con el botón del avión en la lista de plantillas.

Hay dos maneras, según quieras que la vea cualquiera o solo una persona.

## 1. Enlace del catálogo público

`/modelos/a/<id de la plantilla>`

- **Solo funciona si la plantilla está publicada** en el catálogo (se publica en
  «Catálogo público y gestión»). Si no lo está, el panel lo dice en vez de darte un
  enlace que no abriría.
- Quien lo abre ve el catálogo completo y puede **elegir** la plantilla.
- Puedes elegir el **ejemplo de evento** y la **agencia**: con una agencia, el
  enlace lleva su código (`?ag=…`) y lo que elijan queda atribuido a ella.

## 2. Enlace privado (uno por persona o agencia)

`/modelos/v/<token>`

- **No hace falta publicar la plantilla.** El token es el permiso de ver.
- Se crea con un nombre («Eventos Soleil», «Marta, la socia»), una agencia
  opcional y el ejemplo de evento. Necesita una plantilla ya convertida en
  editable y guardada: si no, el diseño se vería vacío.
- Quien lo abre ve el diseño con datos de ejemplo y **todas sus secciones**, solo
  para mirar: **sin catálogo, sin botón de elegir y sin precios**. No se indexa en
  buscadores.
- Cuenta **cuántas veces lo abrieron** y cuándo fue la última. Una apertura por
  pestaña (recargar no suma). **No cuentan** los rastreadores ni las vistas previas
  de WhatsApp, ni el equipo con la sesión iniciada, así que «Sin abrir» es de fiar.
- Se **revoca** con un botón: deja de funcionar en el acto (quien lo abra verá «no
  encontrado») y no se puede deshacer, pero puedes crear otro.

## Enviar

Cada enlace tiene **Copiar enlace**, **Enviar por WhatsApp** (abre WhatsApp con un
mensaje listo y eliges el contacto) y **Abrir**.

## Antes de mandar

- Guarda la plantilla: el enlace muestra la última versión **guardada**, no lo que
  estás editando. El panel avisa si hay cambios sin guardar.
- Comprueba que el diseño no trae nombres, fechas, teléfonos ni fotos de ningún
  cliente. Un enlace privado es tan visible como lo sea para quien lo reciba y lo
  reenvíe.
- Si cambias el diseño después de mandarlo, el destinatario ve el cambio (el enlace
  apunta a la plantilla, no a una copia).

## Quién puede

Crear y revocar enlaces: permiso **`marcar_demos`** (propietario, admin y
operaciones), comprobado en el servidor. Ver la lista de enlaces: cualquiera del
equipo que pueda abrir plantillas.

## Instalación

Corre `supabase/migrations/20261220090000_enlaces-plantilla.sql` en el SQL Editor
de Supabase (o `supabase/schema.sql` en una instalación nueva). Es repetible. Sin la
migración, el bloque de enlaces privados no aparece y el resto del panel sigue igual.
**Vuelta atrás:** `supabase/rollback/20261220090000_enlaces-plantilla.sql` (los enlaces
ya mandados dejan de funcionar).

## Seguridad

- El token tiene 192 bits al azar (32 caracteres): no se puede adivinar. Un token mal
  formado ni siquiera consulta la base.
- La tabla solo la ve el equipo (RLS), y una agencia no puede leer sus enlaces ni los
  de otra (probado en `supabase/probar-agencias.sql`).
- Sumar una apertura solo lo puede hacer el servidor: la función no se puede ejecutar
  desde el navegador ni con la clave pública.
- La auditoría guarda solo ids (qué plantilla y qué enlace), nunca para quién era.
