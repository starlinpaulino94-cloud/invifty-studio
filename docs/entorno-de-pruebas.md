# Entorno de pruebas (staging)

Un lugar donde romper cosas sin tocar a los clientes. Hasta ahora no existía:
había **un solo proyecto de Supabase**, y las migraciones y los cambios se
probaban en producción, con los datos de verdad dentro.

## Qué es cada cosa

| | Producción | Pruebas |
|---|---|---|
| Supabase | el proyecto de siempre | **otro proyecto**, aparte |
| Datos | los de los clientes | **inventados** (nunca una copia de producción) |
| Vercel | el despliegue de `main` | las **vistas previas** de cada pull request |
| Correos | a tu equipo y a quien corresponda | a ti, con `[PRUEBAS]` en el asunto, o ninguno |
| Cron (repaso diario) | corre | no corre (Vercel solo lo ejecuta en producción) |

**La regla que no se rompe: no se copia producción a pruebas.** Esa base tiene
nombres y teléfonos de clientes reales; un entorno de pruebas no es el sitio
para ellos. Por eso los datos de prueba se generan, no se exportan.

## Lo que ya está hecho en el código

- **El CI prueba el esquema en una base limpia** (job `base-de-datos`): en cada
  cambio aplica `schema.sql`, **todas las migraciones dos veces** (cada una debe
  ser repetible), verifica que cada tabla tenga sus columnas, índices y
  políticas de seguridad, y carga los datos de prueba. Si una migración nueva no
  es repetible, o `schema.sql` y las migraciones se contradicen, se rompe el CI
  y no una migración a las 11 de la noche en producción. Se puede correr a mano
  contra un PostgreSQL desechable: `DB_URL=… supabase/ci/probar-esquema.sh`.
- **Datos de prueba** (`supabase/datos-de-prueba.sql`, generado con
  `npm run datos-de-prueba`): 10 clientes inventados, uno por tipo de evento,
  con planes y estados variados, formularios por llenar y completados,
  invitaciones en borrador y publicadas, y hogares para probar la lista y la
  puerta. Es repetible y **se niega a correr si la base tiene algún cliente que
  no sea de prueba**: si se pega por error en producción, no hace nada.
- **Etiqueta «ENTORNO DE PRUEBAS»** en todas las páginas cuando
  `NEXT_PUBLIC_ENTORNO=pruebas`, para no confundir un sitio con el otro. Los
  correos de aviso llevan `[PRUEBAS]` en el asunto. Los enlaces se arman con la
  URL del despliegue de pruebas, no con el dominio de producción.
- **Freno contra el error más caro**: si el entorno se declara de pruebas pero
  la URL de Supabase es la de producción, el servidor se niega a conectarse
  (variable `SUPABASE_PROYECTO_PRODUCCION`). Nunca repite el identificador en el
  mensaje.

## Montarlo (una sola vez, ~40 minutos, lo haces tú)

> Ninguna clave se pega en el chat ni en el código: se escriben en los sitios
> que se indican.

### 1. Un segundo proyecto de Supabase

1. En Supabase, crea un proyecto **nuevo** (por ejemplo `invifty-studio-pruebas`;
   el plan gratuito sirve) en la misma región.
2. **SQL Editor** → pega `supabase/schema.sql` completo y ejecútalo. Es la
   instalación nueva: **no corras las migraciones**, `schema.sql` ya las incluye.
3. Pega `supabase/datos-de-prueba.sql` y ejecútalo. Debe terminar con tres
   filas «✅ OK».
4. **Authentication → Users → Add user**: crea tu usuario (correo y contraseña).
   Luego, en el SQL Editor, dale acceso al panel (ver el comentario
   «INSTALACIÓN NUEVA» de `schema.sql`):
   ```sql
   insert into public.equipo (usuario_id, email)
   select id, email from auth.users;
   ```
5. `supabase/verificar-instalacion.sql` → todas las tablas en OK (la fila de
   la lista del equipo debe decir cuántos hay).

### 2. Vercel: las vistas previas como entorno de pruebas

Cada pull request ya genera una vista previa. Se convierten en el entorno de
pruebas dándoles **sus propias variables**, distintas de las de producción.

En Vercel → proyecto de Studio → Settings → **Environment Variables**, añade
estas con **Environment = Preview** (y *solo* Preview):

| Variable | Valor |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | la URL del proyecto de **pruebas** |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | la clave anon del proyecto de pruebas |
| `SUPABASE_SECRET_KEY` | la clave secreta del proyecto de **pruebas** |
| `NEXT_PUBLIC_ENTORNO` | `pruebas` |
| `SUPABASE_PROYECTO_PRODUCCION` | el identificador del proyecto de **producción** (la parte de `https://<esto>.supabase.co`): es el freno contra conectarse a él por error |
| `NOTIFICACIONES_EMAIL` | tu correo, o no pongas `RESEND_API_KEY` para que no salga ningún correo |

**Revisa que ninguna variable de producción esté marcada también para
Preview.** Es el riesgo real: si `NEXT_PUBLIC_SUPABASE_URL` y la clave secreta
de producción están en «All Environments», las vistas previas de cada PR usan
la base de producción. Edita cada una y deja solo **Production**. No pongas en
Preview `CRON_SECRET` ni la clave de Resend de producción.

### 3. Probar

1. Abre un pull request: Vercel genera la vista previa. Entra a ella: debe
   mostrar la etiqueta «ENTORNO DE PRUEBAS».
2. `https://<la-vista-previa>/api/salud` → `{"ok":true, …, "entorno":"pruebas"}`.
3. Entra al panel con el usuario que creaste. Verás los 10 clientes de prueba.

## Los datos de prueba

Al abrir cualquiera de estos enlaces en la vista previa (antepón su dirección):

| Evento | Plan | Pedido | Formulario | Invitación |
|---|---|---|---|---|
| Boda | Premium | `activa` | `/f/prueba-formulario-boda` | `/i/prueba-boda` |
| Aniversario | Popular | `entregada` | `/f/prueba-formulario-aniversario` | `/i/prueba-aniversario` |
| XV años | Premium | `revision_cliente` | `/f/prueba-formulario-xv-anos` | `/i/prueba-xv-anos` |
| Cumpleaños | Popular | `en_diseno` | `/f/prueba-formulario-cumpleanos` | `/i/prueba-cumpleanos` |
| Baby shower | Esencial | `formulario_completado` | `/f/prueba-formulario-baby-shower` | — |
| Bautizo | Popular | `formulario_enviado` | `/f/prueba-formulario-bautizo` | — |
| Primera comunión | Esencial | `nuevo` | `/f/prueba-formulario-comunion` | — |
| Graduación | Premium | `formulario_completado` | `/f/prueba-formulario-graduacion` | — |
| Empresarial | Luxury | `en_diseno` | `/f/prueba-formulario-empresarial` | `/i/prueba-empresarial` |
| Otro | Esencial | `vencida` | `/f/prueba-formulario-otro` | `/i/prueba-otro` |

Los hogares de la boda de prueba (para la lista de invitados, mesas y puerta)
tienen los códigos `prueba-hogar-1`, `-2` y `-3`; la lista del anfitrión de la
boda está en `/lista/prueba-lista-boda`.

Si cambias un formulario o una invitación, regenera el SQL con
`npm run datos-de-prueba` y commitea el resultado: una prueba automática falla
si olvidas hacerlo.

## El flujo de trabajo, con esto montado

**Un cambio de código:**
1. Pull request → vista previa (con la base de pruebas).
2. Pruebas el cambio ahí, con los datos de prueba.
3. Fusionas a `main` → producción.

**Una migración nueva** (así se evita probarla en producción):
1. Respaldo fresco antes de tocar nada: `scripts/respaldo-bd.sh`
   (`docs/backups-y-recuperacion.md`).
2. Córrela en el proyecto de **pruebas** y verifica con
   `verificar-instalacion.sql`.
3. Prueba la app en la vista previa del pull request.
4. Córrela en **producción** y verifica otra vez.
5. Fusiona el código. (Las migraciones son aditivas y repetibles: correrlas
   antes de fusionar es seguro; el código nuevo solo las necesita después.)

**Toda migración nueva debe ser repetible** (`if not exists`, `drop … if
exists` antes de crear una política…): el CI lo exige corriéndola dos veces.
Las tres primeras migraciones son los pasos originales de instalación y no lo
son; el script las omite y lo dice.

## Qué prueba cada cosa

| | Lo prueba |
|---|---|
| Lógica y pantallas | `npm test`, `tsc`, `eslint`, `next build` (CI) |
| Que el esquema y las migraciones encajan | job `base-de-datos` del CI, en una base limpia |
| Que Supabase real, Vercel y Resend funcionan juntos | **este entorno de pruebas**, a mano |

## Límites honestos

- El job `base-de-datos` usa PostgreSQL 17 con un Supabase imitado (roles,
  `auth`, `storage`): prueba el esquema, no el comportamiento de Supabase.
  Ese lo prueba el entorno de pruebas.
- Se ensayó contra PostgreSQL 16 en local: esquema, migraciones dos veces,
  verificación, datos de prueba y sus fallos (migración no repetible, base no
  vacía, esquema que no coincide, cliente real presente). **No se ha probado
  contra un proyecto de Supabase ni un despliegue de Vercel reales**: por eso el
  paso «Probar» de arriba es obligatorio la primera vez.
- El freno contra producción cubre la conexión con la base de datos del
  servidor. La sesión del panel (proxy) se resuelve con las mismas variables
  de Preview, así que depende de que las hayas separado como se explica arriba.
- Vercel solo ejecuta el cron en producción: el repaso diario no corre en
  pruebas, y `/api/salud` dirá «sin datos» del repaso.
