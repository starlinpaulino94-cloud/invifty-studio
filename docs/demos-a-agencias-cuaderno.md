# Demos a agencias — el cuaderno de control

Antes de que una agencia compre, el equipo le prepara una **demo** (una plantilla
o invitación de muestra) y se la manda. Esta sección, **Panel → Demos a agencias**
(`/panel/demos-agencia`), es el cuaderno donde se lleva el control de cada una:
a quién se la hicieron, qué se le mostró, en qué quedó y cuándo hay que volver a
escribirle.

No confundir con **Demos** (`/panel/demos`), que son las invitaciones publicadas
que la web enseña de muestra a cualquier visitante, ni con las demos públicas por
agencia de `/demo/<agencia>` (ver `docs/demos-agencias.md`).

## El recorrido de una demo

```
Preparando → Enviada → La vio → En seguimiento → Ganada | Perdida
```

- **Ganada**: la agencia ya vende con nosotros. **Perdida**: no siguió; el motivo
  es **obligatorio** (de ahí se aprende).
- No hace falta pasar por todos los estados: se puede ganar una demo sin pasar por
  «En seguimiento».
- Las que no están ni ganadas ni perdidas están **abiertas**, y son las que piden
  atención.
- Al pasar a **Enviada** sin fecha de envío se pone la de hoy; al cerrar una demo
  (ganada o perdida) se quita el «volver a escribirle», porque ya no hay nada que
  perseguir.

## Qué se anota de cada demo

| Dato | Para qué |
|---|---|
| Qué demo es | Un nombre que se reconozca («Demo XV años rosa») |
| Agencia | Una dada de alta, o el nombre escrito a mano si **todavía no existe** (prospecto) |
| Tipo de evento, plantilla, enlace | Qué se le mostró: una plantilla de la biblioteca, un enlace, o ambos |
| Cómo se la mandaste, con quién hablas | WhatsApp, correo, llamada, en persona; el nombre del contacto |
| Fecha de envío | No puede ser futura: si aún no la mandas, déjala vacía |
| Volver a escribirle el | La fecha del próximo contacto |
| Notas | Lo que haga falta recordar |

Cada cambio de estado, cada contacto («Hablé con ellos») y cada nota queda en la
**bitácora** de la demo con la fecha, la hora y quién lo anotó.

## Lo que la pantalla avisa

- **Seguimiento vencido**: la demo está abierta y la fecha de «volver a escribirle»
  ya pasó. Salen primero en la lista.
- **Escribirles hoy**: le toca hoy.
- **Nadie las mueve**: abierta, sin cambios hace 7 días o más y **sin** un próximo
  contacto agendado en el futuro. Es el aviso de las demos olvidadas.
- **Tasa de cierre**: ganadas entre las ya cerradas (ganadas + perdidas). Sin
  ninguna cerrada se muestra «—», no 0 %.
- **Por agencia**: una línea por agencia con cuántas demos lleva y cómo van.

En la **ficha de cada agencia** (`/panel/agencias/<id>`) aparece el bloque «Demos a
esta agencia» con las últimas y la puerta al cuaderno.

## Quién puede

Con el permiso **`marcar_demos`**, el mismo de las agencias y las demos públicas
(propietario, admin y operaciones). Se comprueba en el servidor. Leerlo solo
exige ser del equipo.

## Instalación

Corre `supabase/migrations/20261219090000_demos-agencia.sql` en el SQL Editor de
Supabase (o `supabase/schema.sql` en una instalación nueva). Es repetible. Sin la
migración, la pantalla lo dice en rojo en vez de romperse, y la ficha de la agencia
simplemente no muestra el bloque de demos.

**Vuelta atrás:** `supabase/rollback/20261219090000_demos-agencia.sql`. Borra lo
anotado (no toca agencias, plantillas ni invitaciones): exporta antes si quieres
conservarlo.

## Privacidad

Las tablas guardan nombres de agencias y de contactos, y notas internas. Solo el
equipo las ve. Una agencia no puede leerlas, ni siquiera las suyas (comprobado en
`supabase/probar-agencias.sql`). La auditoría general guarda solo datos técnicos
(estados y ids), nunca el texto de las notas.
