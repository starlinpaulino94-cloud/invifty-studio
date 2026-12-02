# Observabilidad

Qué se puede ver cuando algo falla, dónde mirarlo, y qué falta por conectar.

## Lo que existe hoy

**Logs del servidor** — `src/lib/registro.ts`. Los errores de las rutas API
se registran con ámbito y contexto (`[rsvp] ... slug=boda-x codigo=23505`) y
salen por la salida estándar, que en producción es **Vercel → proyecto →
Logs** y en local la terminal. Antes de esto, un 500 en el RSVP o en la
lista de invitados era indiagnosticable: la ruta devolvía "no se pudo
guardar" y tiraba el error real.

Regla de oro, probada en `pruebas/registro.prueba.ts`: **al log no entran
datos personales ni secretos**. El redactor tapa JWT, claves `sb_*` y
tokens hex antes de escribir, y los puntos de llamada solo pasan slug,
código de error y paso — nunca nombres, teléfonos ni notas de invitados.

**Dónde está cableado:**

| Ámbito | Qué cubre |
|---|---|
| `rsvp` | Fallos al guardar/actualizar confirmaciones |
| `lista-invitados` | Fallos al guardar o quitar nombres del anfitrión |
| (directo) | Derivados de imagen (`imagenes.ts`), Resend (`notificaciones.ts`) |

**Señales que ya existen fuera del log:**

- El cron de vencimientos (`vercel.json`, 13:00 UTC diario) — si falla,
  Vercel lo marca en Logs → Cron.
- Emails de Resend al completarse un formulario y al acercarse vencimientos.
- CI en GitHub Actions: lint, tipos, 220 pruebas y build en cada push.

## El monitor de errores (`/panel/errores`)

Los errores ya no se quedan solo en el log de Vercel. Entran a un monitor
propio, sin cuenta ni clave externa, que los **agrupa** (el mismo fallo
repetido 200 veces es una fila con «200 veces»), los enseña en el panel y te
**avisa por correo** cuando aparece uno nuevo.

**De dónde vienen:**

| Origen | Cómo entra |
|---|---|
| Rutas y acciones del servidor | `registrarError(ámbito, error, contexto)`: además de escribir al log, lo manda al monitor (después de responder, sin frenar al usuario) |
| Páginas y rutas que revientan sin que nadie las atrape | `src/instrumentation.ts` (`onRequestError`, de Next): las ve el monitor aunque no pasen por `registrarError` |
| El navegador: el teléfono de un invitado, el editor del panel | `ReportadorDeErrores` (errores de script y promesas rechazadas) y las pantallas `error.tsx` / `global-error.tsx`, que además le enseñan al visitante «Algo no salió bien» con un botón para reintentar. Mandan a `POST /api/errores` |

**Qué se guarda y qué no.** Del error se guarda *qué* se rompió y *dónde*, nunca
*quién* lo usaba (`src/lib/errores.ts`, probado): la ruta se reduce a su forma
genérica (`/f/<token>` → `/f/[id]`, el slug de una invitación → `[id]`), y del
mensaje se quitan correos, teléfonos, claves, tokens y los parámetros de las
URLs. Del navegador solo se guarda la familia («iOS Safari»), no la cadena
completa. Se descarta el ruido que no es nuestro: extensiones del navegador,
teléfonos sin señal, `ResizeObserver`.

**Cuándo avisa por correo** (usa la bandeja de avisos que ya existía; llega a
`NOTIFICACIONES_EMAIL`):

- un error **nuevo**;
- uno que se había dado por resuelto y **vuelve** (una regresión);
- uno viejo que **se multiplica**: al llegar a 10, 100, 1000 repeticiones y no
  más de una vez por hora;
- con un tope de **5 correos por hora** en total, para que un fallo en cascada
  no inunde el correo. El monitor lo registra igual; el panel lo muestra todo.

**Se defiende solo.** `POST /api/errores` es pública (los invitados no tienen
cuenta): solo acepta peticiones de una página nuestra, tiene freno por IP,
limita el tamaño, y la base acepta como máximo 60 errores *nuevos* del
navegador por hora, así que un script no puede llenar la tabla inventando
mensajes. Responde siempre 204, sin explicar nada. Los errores sin actividad
en 90 días se borran solos (los barre el repaso diario).

**Cada fila** muestra origen, ámbito, ruta, navegador, cuántas veces, primera
y última vez, y el detalle técnico (la pila, sin direcciones completas).
«Marcar resuelto» necesita el permiso de mantenimiento y queda en la
auditoría. El menú del panel lleva una insignia con los errores abiertos de la
última semana.

Requiere la migración `20261206090000_errores-y-latidos.sql` (ver
`docs/migraciones.md`). Sin ella, el panel avisa de que falta y el sistema
sigue funcionando igual: el monitor jamás rompe lo que monitorea.

## El repaso diario ya avisa si se para

El cron anota cada vez que corre (`latidos`). Si lleva más de un día y medio
sin correr, `/panel/errores` lo dice en rojo y `/api/salud` lo reporta. Hoy
nadie se enteraba de que el cron se había parado.

## Saber si el sistema está vivo: `/api/salud`

`GET /api/salud` responde 200 con `{ ok, base, repaso, version }` si la base
responde, y 503 si no. Es pública a propósito y sin datos de nadie.

**Es lo único que se entera de una caída TOTAL**: si Vercel o Supabase se
caen, el propio sistema no puede mandarte un correo. Hace falta un vigilante
externo (lo haces tú, ~5 minutos):

1. Crea una cuenta gratis en un servicio de monitoreo (UptimeRobot, Better
   Stack u otro).
2. Añade un monitor HTTP a `https://<tu-dominio-de-studio>/api/salud`, cada
   5 minutos, que alerte si no devuelve 200.
3. Pon como canal de alerta tu correo y, si lo ofrece, la notificación al
   celular.

## Cómo se mira un problema (runbook corto)

0. **Cualquier cosa rara** → primero `/panel/errores`: ahí está agrupado, con cuántas veces
   y desde cuándo. Si hace falta más detalle, el log.
1. **"Un invitado dice que no pudo confirmar"** → Vercel → Logs → buscar
   `[rsvp]`. El contexto trae slug y código Postgres del fallo.
2. **"El panel del anfitrión no guarda la lista"** → buscar `[lista-invitados]`.
3. **"No llegaron los avisos de vencimiento"** → Logs → Cron: ¿corrió a las
   13:00 UTC? ¿Devolvió 401? (CRON_SECRET mal puesto) ¿500? (buscar el error).
4. **"No llegan los emails"** → buscar `Notificación Resend` en los logs; el
   fallo trae el status de Resend.

## Lo que falta (pendiente, por orden de valor)

1. **El vigilante externo de `/api/salud`** — es de ti (arriba): sin él, una
   caída total no avisa a nadie.
2. **Alertas de Vercel** — Settings → Notifications: aviso si falla un
   *deployment*. Es un toggle.
3. **Sentry (o similar), si algún día hace falta** — el monitor propio cubre
   errores, agrupación, avisos y el navegador sin cuenta externa. Sentry
   añadiría cosas que este no tiene (mapas de código fuente en las pilas,
   seguimiento de rendimiento, repetición de sesiones). Si se conecta: el DSN va
   en variable de entorno, `beforeSend` debe tapar lo mismo que `limpiarTexto`,
   y el punto de entrada sigue siendo `registrarError`.
4. **Web Vitals de invitaciones** — LCP/INP/CLS reales de los invitados.
   Vercel Speed Insights lo da con un toggle + paquete; decisión pendiente
   porque añade un script a las invitaciones.

## Reglas para añadir registro nuevo

- Siempre por `registrarError(ambito, error, contexto)` — nunca
  `console.error` a mano en rutas: el redactor solo protege a quien pasa
  por él.
- Al contexto van identificadores técnicos (slug, código, paso, tabla).
  Nombres, teléfonos, notas, tokens y URLs firmadas NO — ni "recortados".
- El ámbito es el sustantivo de la ruta (`rsvp`, `fotos`, `cron`), estable,
  porque es la clave de búsqueda en el log.
