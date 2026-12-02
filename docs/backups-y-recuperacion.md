# Backups y recuperación

Qué se pierde si Supabase amanece vacío, y cómo evitarlo. El dato que no
tiene copia es el trabajo de los clientes: pedidos, formularios contestados,
invitaciones diseñadas, confirmaciones de asistencia y fotos.

## Qué hay que respaldar

| Qué | Dónde vive | Cómo se respalda | Cuánto duele perderlo |
|---|---|---|---|
| Base de datos (todas las tablas de `public`) y usuarios de acceso | Supabase Postgres | **Automático, cada domingo**, cifrado, a un repositorio privado | 🔴 El negocio entero |
| Fotos y videos de clientes (originales) | Supabase Storage, bucket `fotos-pedidos` | `npm run respaldo:fotos`, **a mano**, incremental | 🔴 Irrecuperable: son SUS archivos |
| Fotos reducidas (web y miniatura) | Storage, carpetas `derivados/` | No se respaldan: se regeneran con `scripts/generar-derivados.mts` | 🟢 |
| Esquema | `supabase/schema.sql` en Git | Ya versionado | 🟢 |
| Código | GitHub | Ya versionado | 🟢 |
| Variables de entorno | Vercel | Apunta los nombres (están en `.env.example`) | 🟡 Reconstruibles |

## Lo que Supabase hace solo (y sus límites)

- **Plan gratuito:** NO hay backups automáticos de Postgres. Sin lo de abajo,
  hoy no existe ninguna copia.
- **Plan Pro:** backups diarios con 7 días de retención, restauración desde
  el dashboard (Database → Backups). Es un buen complemento (baja la pérdida
  a 24 h), pero el Storage **no entra** en esos backups y las copias viven en
  el mismo proveedor que la base.

## El respaldo automático de la base de datos

`.github/workflows/respaldo.yml` corre **cada domingo** (y a mano cuando
quieras): vuelca la base, **comprueba que el volcado sirve**, lo **cifra** con
tu clave pública de `age` y lo guarda como un *release* en un repositorio
**privado** aparte. Conserva las últimas 12 copias (≈ 3 meses) y borra las
anteriores de verdad.

Qué trae cada copia: todo el esquema `public` (estructura y datos) y los
usuarios de acceso (`auth.users` y `auth.identities`), para que al restaurar
sigan existiendo el equipo y las cuentas de clientes.

Dos decisiones que importan:

- **Va a un repositorio privado, no a los «artefactos» de este.** Este
  repositorio es público, y los artefactos de un repositorio público los
  puede descargar cualquiera con una cuenta de GitHub. Aunque vayan cifrados,
  los datos de los clientes no se publican.
- **Se cifra con una clave que solo tienes tú.** El flujo usa la clave
  *pública*; la *privada* nunca sale de tu computadora. Quien tenga acceso al
  repositorio de respaldos, o a una copia suelta del archivo, no puede leerlo.

### Dejarlo funcionando (una sola vez, ~20 minutos, lo haces tú)

> Ninguno de estos valores se pega en el chat ni en el código: se escriben
> directamente en los sitios que se indican.

1. **Repositorio privado.** En GitHub, crea un repositorio **privado** nuevo
   (por ejemplo `invifty-respaldos`) y márcalo con «Add a README»: un
   repositorio vacío no admite *releases*.
2. **Tu par de claves de age.** En TU computadora (instala `age` si no lo
   tienes: <https://github.com/FiloSottile/age>):
   ```bash
   age-keygen -o clave-age.txt
   ```
   Imprime una clave pública que empieza por `age1…`: esa es la que va a
   GitHub. **El archivo `clave-age.txt` es la clave privada: guárdalo en tu
   gestor de contraseñas y en una segunda copia aparte, fuera de GitHub.
   Si lo pierdes, los respaldos no se pueden abrir nunca más.**
3. **Un token para escribir en el repositorio privado.** GitHub → Settings →
   Developer settings → Personal access tokens → *Fine-grained tokens* →
   «Generate new token»: acceso **solo** al repositorio de respaldos, permiso
   *Contents: Read and write*. Ponle una caducidad (máximo 1 año) y apunta en
   tu calendario la fecha de renovarlo: cuando caduque, el respaldo falla.
4. **La cadena de conexión de la base.** Supabase → *Connect* → **Session
   pooler** (la conexión directa solo funciona con IPv6 y GitHub no la tiene).
   Sustituye `[YOUR-PASSWORD]` por la contraseña de la base.
5. **Los cuatro secretos.** En el repositorio de Studio → Settings → Secrets
   and variables → Actions → *New repository secret*:

   | Nombre | Valor |
   |---|---|
   | `SUPABASE_DB_URL` | la cadena del paso 4 |
   | `BACKUP_AGE_PUBLIC_KEY` | la clave pública `age1…` del paso 2 |
   | `BACKUP_REPO` | `tu-usuario/invifty-respaldos` |
   | `BACKUP_REPO_TOKEN` | el token del paso 3 |

6. **Primera corrida.** Actions → *Respaldo* → *Run workflow*. Debe terminar
   en verde y aparecer un *release* `respaldo-bd-AAAAMMDD-HHMM` en el
   repositorio privado. Si falta algún secreto, el primer paso dice cuál.
7. **La prueba de restauración (no te la saltes):** baja ese archivo y
   restáuralo en un proyecto de prueba, como se explica abajo. Un respaldo que
   nunca se ha restaurado no es un respaldo.

Si una corrida semanal falla, GitHub te avisa por correo. Un fallo habitual es
el token caducado o la contraseña de la base cambiada.

## Las fotos y los videos

```bash
npm run respaldo:fotos:simular   # ver qué bajaría, sin bajar nada
npm run respaldo:fotos           # copiar a ./respaldo-fotos
```

Necesita el `.env.local` con las claves del proyecto. Es **incremental**: la
primera vez baja todo; después solo lo nuevo, así que se puede correr seguido
sin gastar el cupo de datos de Supabase. No baja los `derivados/` (se
regeneran) y **nunca borra** de la copia lo que ya no está en la nube.

La carpeta tiene archivos de clientes: guárdala fuera del repositorio (ya está
en `.gitignore`) y en un disco o una nube cifrados. **Frecuencia:** una vez al
mes y después de cada tanda de eventos. Esto es manual a propósito: son
archivos pesados, y bajarlos todos cada semana desde GitHub gastaría el cupo
de datos de Supabase. Si algún día pesan demasiado, lo siguiente es un
*bucket* externo (R2 o Backblaze), que ya sí admitiría automatizarlo.

## Un respaldo manual, antes de una migración

Antes de correr una migración en Supabase, haz una copia fresca (misma
herramienta que usa el flujo semanal):

```bash
SUPABASE_DB_URL="<la cadena Session pooler>" \
AGE_RECIPIENT="<tu clave pública age1…>" \
scripts/respaldo-bd.sh ./respaldos
```

Necesita `pg_dump` (de la misma versión que la base) y `age`. Deja un
`respaldo-bd-AAAAMMDD-HHMM.sql.gz.age` en `./respaldos` (ya ignorado por Git).

## Restauración

Se restaura **siempre en un proyecto de Supabase nuevo y vacío** (o el de
pruebas vaciado). El script se niega a cargar sobre una base con datos, y si
algo falla a la mitad no deja nada a medias: todo o nada.

1. **Crea el proyecto nuevo** y NO crees ningún usuario en él: los usuarios
   vienen en el respaldo.
2. **Baja el respaldo** (el *release* del repositorio privado).
3. **Restaura la base:**
   ```bash
   DESTINO_DB_URL="<cadena del proyecto NUEVO>" \
   AGE_IDENTITY=./clave-age.txt \
   scripts/restaurar-respaldo.sh respaldo-bd-AAAAMMDD-HHMM.sql.gz.age
   ```
   Descifra, comprueba el respaldo, comprueba que el destino esté vacío y lo
   carga en una sola transacción.
4. **Recrea el Storage.** El volcado no trae la configuración de Storage: corre
   en el SQL Editor la parte «Storage» de `supabase/schema.sql` (crea el
   bucket `fotos-pedidos` y sus políticas).
5. **Sube las fotos** de tu copia al bucket nuevo (Dashboard, o
   `supabase storage cp -r ./respaldo-fotos/ ss:///fotos-pedidos --experimental`).
6. **Regenera las versiones reducidas:** `scripts/generar-derivados.mts`.
7. **Apunta Vercel** al proyecto nuevo (`NEXT_PUBLIC_SUPABASE_URL` y las
   claves) y redespliega.
8. **Comprueba:** `supabase/verificar-instalacion.sql` → todo OK, y entra al
   panel con tu usuario de siempre.

### Cómo se probó

El flujo (respaldar → comprobar → cifrar → descifrar → restaurar) se ensayó
de punta a punta contra un PostgreSQL local con el esquema real de Studio:
mismos datos (con acentos y JSON), mismos usuarios y las mismas 54 políticas
de seguridad en el destino; se negó a restaurar sobre una base con datos; y
un fallo a mitad de la carga no dejó nada cargado. **No se ha probado contra
un proyecto de Supabase real**, porque desde donde se construyó no hay acceso
a ninguno: por eso el paso 7 de la configuración (restaurar de verdad en un
proyecto de prueba) es obligatorio la primera vez, sobre todo por la carga de
`auth.users`, que depende de la versión de Auth de Supabase.

## Cada trimestre

La prueba de restauración es el paso que todo el mundo se salta, y el único
que convierte «tenemos backups» en «podemos volver».

- [ ] Baja el último respaldo y restáuralo en un proyecto de prueba.
- [ ] Comprueba que abre el panel y que los pedidos y las fotos están.
- [ ] Renueva el token de respaldo si caduca en los próximos 3 meses.
- [ ] Confirma que `clave-age.txt` sigue en sus dos sitios.

## Objetivos honestos

- **RPO** (cuánto trabajo se puede perder): una semana en la base (la última
  copia), y lo que haya pasado desde la última copia de fotos. Con el plan Pro
  de Supabase como complemento, la base baja a 24 h.
- **RTO** (cuánto se tarda en volver): medio día siguiendo la restauración de
  arriba, si la prueba de restauración se ha hecho alguna vez.
- **Responsable:** el propietario del proyecto de Supabase. Un backup sin
  dueño con nombre no existe.

## Privacidad

Los respaldos contienen datos personales de clientes (nombres, teléfonos,
respuestas). Por eso van cifrados, a un repositorio privado y con una
retención corta. Una eliminación a petición del cliente NO reescribe copias
pasadas: **desaparece del sistema ya; de los respaldos de la base, en unas 12
semanas** (cuando la copia más vieja que lo contenía se rota), y de la copia
de fotos cuando la borres a mano de tu carpeta. Es lo que hay que decirle al
cliente que pida borrar (ver `docs/privacidad-y-retencion.md`).

## Qué NO cubre esto

- Los tokens de sesión del equipo (se regeneran al entrar de nuevo).
- Deployments de Vercel (se reconstruyen desde Git).
- La configuración del proyecto de Supabase fuera de la base (proveedores de
  Auth, plantillas de correo, claves): anótala aparte; está en el dashboard.
- Las fotos que se suban después de tu última copia de fotos.
- El historial de Git de GitHub (considera un mirror si el repo se vuelve
  crítico).
