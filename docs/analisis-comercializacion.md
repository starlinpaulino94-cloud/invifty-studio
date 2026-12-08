# Análisis: qué hay hoy y qué falta para vender en volumen

Fecha: 2026-12-02. Hecho leyendo el código de este repositorio, no de memoria.
Donde algo no se pudo comprobar desde aquí (producción, Supabase, Vercel), se dice.

## 0. Estado al 2026-12-04: qué se construyó desde este análisis

Decisiones tomadas por el propietario: padrinos, avisos, sobre de apertura y preguntas
extra de la confirmación van **desde Popular**; las secciones fuera de plan se dan como
**cortesía (regalo o cobrada)**; el catálogo de modelos es **público** para mandarlo al
cliente; ante las contradicciones **manda el catálogo** (el formulario se deriva de él);
**todos los tipos de evento** tienen formulario propio.

| Punto del análisis | Estado |
|---|---|
| §2 El plan no gobernaba la invitación | ✅ Catálogo de secciones (`src/lib/secciones.ts`); la invitación nace con las de su plan; el servidor rechaza encender lo que el pedido no tiene |
| §2 Cortesías | ✅ Regalo o cobrada, con monto, nota, auditoría y permiso; se encienden al momento |
| §4 Nueve contradicciones formulario ↔ catálogo | ✅ Resueltas: el formulario se deriva de las secciones. Prueba automática que las separa si vuelven a divergir |
| §4 Solo cuatro tipos de evento | ✅ Diez, cada uno con su formulario (se sumaron primera comunión y aniversario) |
| §3 Cuatro bloques por debajo del diseño que se vende (mapa, vestimenta, regalos, cierre) | ✅ Hechos para las 12 plantillas; la mesa de regalos la elige el cliente (lista, cuenta o las dos) |
| §5 Plantillas HTML sin ficha ni demo | ✅ Ficha (tipos de evento), secciones ligadas al plan y publicación en el catálogo público con datos de ejemplo |
| §7 QR por invitación y revisiones por plan | ✅ QR activo y reservado a Premium y Luxury (validado en pantalla, hoja de QR y API de la puerta); revisiones sin tope anunciado, pero contadas por pedido |
| §7 Cuentas de cobro vacías, pago en línea | ⏳ Pendiente (datos tuyos: las llenas tú en `src/config/cobro.ts`) |
| §7 Respaldos | ✅ Automático semanal y cifrado de la base (a un repositorio privado) + copia incremental de fotos; **falta que lo actives** (secretos, ver `docs/backups-y-recuperacion.md`) |
| §7 Monitoreo de errores | ✅ Monitor propio en `/panel/errores` (servidor y navegador, agrupado, con aviso por correo), latido del repaso diario y `/api/salud`; **falta** el vigilante externo de `/api/salud` y correr la migración (`docs/observabilidad.md`) |
| §7 Entorno de pruebas (staging) | ✅ El código está: CI que prueba esquema y migraciones en una base limpia, datos de prueba inventados, etiqueta y freno contra producción; **falta montarlo** (segundo proyecto de Supabase y variables de Preview en Vercel: `docs/entorno-de-pruebas.md`) |

Hallazgos nuevos al construirlo:

- **Luxury no incluía los recordatorios ni el QR que Premium sí tiene** (un plan superior
  con menos que el inferior). Corregido; hay una prueba que impide que se repita.
- El empresarial ya **no pregunta el QR** (no existe el pase individual) ni la agenda en
  Esencial (el itinerario es de Premium).
- Solo **9 de las 25 fotos de muestra** tienen licencia verificada; el catálogo público
  usa solo esas, así que graduación y empresarial se muestran sin fotos.

---

## 1. La conclusión en corto

El sistema **ya sabe qué incluye cada plan** (`src/lib/planes.ts`) y **congela ese
contrato en cada pedido** (`capacidades_contratadas`). Lo que no hace es **usar ese
contrato para construir la invitación**: las secciones se encienden según lo que el
cliente llenó y lo que el equipo marque a mano, sea cual sea el plan.

Ese es el hueco central, y de él salen los demás síntomas (tiempo perdido al armar,
planes que se parecen entre sí, cortesías sin registro).

## 2. Secciones y planes: lo que hay construido

### Dónde SÍ manda el plan

| Punto | Cómo | Archivo |
|---|---|---|
| Formulario del cliente | Cada bloque de preguntas tiene `desdePlan` | `src/config/formularios.ts` |
| Límite de fotos | 1 / 5 / 10 / sin límite (desde 2026-12-08; antes 0 / 15 / sin límite / sin límite) | `src/lib/planes.ts` |
| Vigencia | 3 / 6 / 9 / 12 meses | `src/lib/planes.ts` |
| Galería colaborativa, mesa de regalos (página), recordatorios | Consultan el contrato en el servidor | `src/lib/capacidades.ts` y sus rutas |

### Dónde NO manda el plan

| Punto | Qué pasa hoy | Evidencia |
|---|---|---|
| Generar la invitación | El plan llega como `_plan` y **no se usa**. `rsvp` y `galeria` nacen encendidas en todos los planes, también en Esencial | `derivarDatosInvitacion`, `src/lib/invitacion.ts` |
| Editor | Los 7 interruptores de sección se ofrecen igual en todos los planes; el editor no consulta el contrato | `src/components/panel/EditorInvitacion.tsx` |
| Invitación publicada | Cada bloque solo mira `datos.secciones.*`; no mira el contrato | `src/components/invitacion/base/Secciones.tsx` |
| Cortesías | No existe el concepto. Encender una sección fuera del plan es un clic sin registro; no queda dicho que fue un regalo | búsqueda de «cortesía» en `src/`: 0 resultados |
| Invitaciones HTML | Sus secciones son las que traiga el HTML; no están ligadas al plan | `src/lib/plantilla-html.ts` |

### Lo que el catálogo ya dice (y por tanto no hay que inventar)

| Sección | Esencial | Popular | Premium | Luxury |
|---|:-:|:-:|:-:|:-:|
| Portada (nombres, fecha, frase) | ✅ | ✅ | ✅ | ✅ |
| Cuenta regresiva | ✅ | ✅ | ✅ | ✅ |
| Detalles y ubicación (Maps/Waze) | ✅ | ✅ | ✅ | ✅ |
| Código de vestimenta | ✅ | ✅ | ✅ | ✅ |
| Guardar la fecha (calendario) | ✅ | ✅ | ✅ | ✅ |
| Confirmación de asistencia (RSVP) | — | ✅ | ✅ | ✅ |
| Historia | — | ✅ | ✅ | ✅ |
| Música | — | ✅ | ✅ | ✅ |
| Fotos | 1 imagen principal | 5 fotos | 10 fotos | sin límite |
| Cronograma / programa del día | — | — | ✅ | ✅ |
| Regalos y cuentas | — | — | ✅ | ✅ |
| Video de portada | — | — | — | ✅ |

### Lo que el catálogo NO dice (decisión comercial pendiente)

Estas secciones existen en el sistema pero ningún plan las nombra. No se asignan
aquí: son decisión del negocio.

- Padrinos / corte de honor / ponentes
- Notas y avisos (parqueo, niños, hospedaje)
- Sobre de apertura («Abrir invitación»)
- Preguntas extra en el RSVP («¿Eres invitado de la novia o del novio?»)
- Enlaces personales por hogar

Las dos que seguían abiertas se resolvieron el 2026-12-03: el **QR** pasó a ser real
(un QR por invitación u hogar, con registro de entrada en la puerta; solo Premium y Luxury)
y las **revisiones** quedan sin tope anunciado (`revisiones: null`), pero el panel cuenta las
rondas de cambios que pide el cliente en cada pedido.

## 3. Las secciones de las capturas frente a los bloques del sistema

Las capturas son de una invitación HTML. Las 12 plantillas propias comparten un
cuerpo común (`CuerpoEstandar`) con estos bloques, en este orden: contador, historia,
lugares, vestimenta, cronograma, padrinos, galería, regalos, notas, RSVP, cierre.

| Sección de la captura | En las plantillas propias | Diferencia |
|---|---|---|
| Sobre «Abrir invitación» | ✅ `SobreApertura` | — |
| Portada con foto y frase | ✅ | — |
| Cuenta regresiva | ✅ | — |
| Detalles (lugar / fecha / hora en tarjetas) | ⚠️ `BloqueLugares` | Lista de lugares; no hay tarjetas separadas de fecha y hora |
| Programa del día | ✅ `BloqueCronograma` | — |
| Ubicación con mapa | ⚠️ | Solo botones a Maps y Waze; **no hay mapa incrustado** |
| Dress code con paleta sugerida y figuras | ⚠️ `BloqueDressCode` | Solo el texto del código; sin paleta, sin «evita tal color», sin figuras |
| Lluvia de regalos con tarjetas de banco | ⚠️ `BloqueRegalos` | Título, detalle y copiar; sin tarjeta por banco ni titular |
| Agregar al calendario | ✅ `BotonCalendario` | No es sección propia: va dentro de otra |
| RSVP | ✅ | La pregunta «invitado de» se arma con preguntas extra |
| Cierre con foto | ⚠️ `BloqueMensajeFinal` | Texto; sin foto de fondo |

Lectura: el diseño de las capturas es **más rico** que los bloques propios en cuatro
secciones. Hoy ese nivel solo se alcanza con HTML a medida.

## 4. Formularios del cliente: por plan y por tipo de evento

El formulario **ya se arma distinto** según las dos cosas
(`construirFormulario(tipoEvento, plan)` en `src/config/formularios.ts`). Bloques de
preguntas que recibe cada cliente hoy:

| Tipo de evento | Esencial | Popular | Premium | Luxury |
|---|:-:|:-:|:-:|:-:|
| Boda | 3 | 8 | 11 | 12 |
| Cumpleaños | 3 | 7 | 9 | 10 |
| Empresarial | 5 | 6 | 8 | 9 |
| Otro | 3 | 6 | 7 | 8 |

Lo que falla no es el mecanismo, sino que **el formulario y el catálogo se escribieron
por separado y no coinciden**. Contradicciones encontradas:

| # | Contradicción | Detalle |
|---|---|---|
| 1 | Empresarial **Esencial** pregunta la agenda del evento | El catálogo da el cronograma desde Premium |
| 2 | Empresarial **Esencial** pregunta el registro de asistentes | El catálogo da la confirmación desde Popular |
| 3 | Cumpleaños y Otro en **Popular** no preguntan la historia | El catálogo la incluye en Popular |
| 4 | Otro en **Popular** no pregunta la música | El catálogo la incluye en Popular |
| 5 | Otro en **Premium** no pregunta los regalos | El catálogo los incluye en Premium |
| 6 | Cumpleaños y Otro en **Premium** no preguntan el recordatorio | El catálogo lo incluye en Premium |
| 7 | Empresarial no pregunta fotos, música ni regalos en ningún plan | El catálogo los incluye desde Popular / Premium |
| 8 | Empresarial **Premium** pregunta «¿usarás QR?», y si dice sí la invitación promete «un pase con código QR» | El catálogo marca el QR individual como vendido sin implementar |
| 9 | Padrinos se pregunta desde **Popular** | El catálogo no nombra esa sección en ningún plan |

No las corrijo por mi cuenta: en cada una hay que decidir quién tiene razón, el
formulario o el catálogo (por ejemplo, puede que un evento empresarial Esencial sí deba
llevar agenda). Con el catálogo único de secciones de §6 dejan de poder ocurrir: el
formulario se deriva de las secciones del plan, no se escribe aparte.

**Tipos de evento.** Solo existen cuatro: boda, cumpleaños, empresarial y otro. Unos XV
años entran como cumpleaños; un baby shower, un bautizo o una graduación caen en «otro»,
con el formulario más corto y genérico. Si vendes esos eventos con frecuencia, merecen
tipo propio con sus preguntas.

## 5. Plantillas: lo que hay y lo que falta

| | Plantillas propias (12) | Plantillas HTML (biblioteca) |
|---|---|---|
| Listas para usar | ✅ | ✅ tras convertir y guardar (pendiente de fusionar, ver §7) |
| Datos de ejemplo | ✅ `src/config/muestra.ts`, `/muestra/<id>` | ❌ guarda los textos del cliente original |
| Muestra para enseñar al cliente | ⚠️ `/muestra` exige sesión del equipo | ❌ |
| Secciones ligadas al plan | ❌ | ❌ |
| Ficha (tipo de evento, plan mínimo, qué secciones trae) | ⚠️ solo «ideal para» | ❌ solo nombre y descripción |

Lo que pediste —«una invitación con diseño nuevo debe generar su plantilla con
información demo»— **no existe todavía**: la biblioteca guarda el diseño, pero con los
datos reales del cliente de origen y sin versión de muestra.

## 6. Propuesta de estructura

1. **Un catálogo único de secciones** (`src/lib/secciones.ts`): id, nombre, orden y la
   capacidad del plan que la habilita. El formulario, el generador, el editor y la
   invitación publicada leen de ahí. Hoy esa relación está repartida y a medias.
   El formulario deja de llevar su propio `desdePlan`: cada bloque de preguntas
   pertenece a una sección y sale si el plan (o una cortesía) la incluye. Una prueba
   automática impide que vuelvan a separarse.
2. **La invitación nace con las secciones de su plan.** Al generarla se toman del
   contrato congelado del pedido y quedan encendidas. Las que el plan no trae no
   aparecen como interruptor.
3. **Cortesía como acción propia.** «Añadir sección de cortesía» en el editor: la
   sección se habilita y se muestra al momento, queda guardada en el pedido y firmada
   en auditoría (quién y cuándo). No cambia el plan ni el precio.
4. **El editor ordenado en tres grupos:** incluidas en el plan · cortesías · no
   incluidas (con el plan que las trae, para ofrecer la mejora).
5. **El servidor lo hace cumplir** al guardar y al publicar. Ocultar el interruptor no
   es la protección.
6. **Plantillas HTML con secciones declaradas** (`data-seccion="regalos"`), para que el
   plan las muestre u oculte igual que en las propias.
7. **Plantilla demo automática:** al guardar un diseño nuevo en la biblioteca se genera
   su versión con datos de ejemplo por tipo de evento, con enlace de muestra.
8. **Ficha de plantilla:** tipo de evento, plan mínimo, secciones que trae y portada,
   para elegir en segundos.

Regla que se respeta: **nada retroactivo.** Las invitaciones ya creadas con secciones
fuera de su plan no se apagan solas; ver la decisión B.

## 7. Qué falta para vender en volumen

### Bloquea vender con claridad

| # | Qué | Estado |
|---|---|---|
| 1 | Secciones gobernadas por el plan + cortesías | No existe (§2, §6) |
| 1b | Formulario y catálogo se contradicen en 9 puntos | El cliente llena datos que su plan no incluye, o no se le pide lo que sí pagó (§4) |
| 2 | Cuentas de cobro | `src/config/cobro.ts` está **vacío**: la página de pago no enseña cuentas |
| 3 | QR por invitación | ✅ Real desde 2026-12-03: hoja imprimible por hogar y registro de entrada. Premium y Luxury. No es un QR por persona |
| 4 | Revisiones incluidas por plan | ✅ Sin tope anunciado; el panel cuenta las rondas de cambios por pedido. Si más adelante pones un tope, `revisiones` en `planes.ts` y el aviso ya funcionan |
| 5 | Plantillas editables | Subidas a la rama, **sin fusionar**; requiere la migración `20261202090000_plantillas-html.sql` |
| 6 | Pasos manuales de `docs/informe-final.md` | Rotar la clave histórica, correr migraciones, `CRON_SECRET`. No puedo comprobar desde aquí cuáles ya hiciste |

### Limita el volumen

| # | Qué | Por qué importa |
|---|---|---|
| 7 | Cada venta pasa por una persona | Los pedidos se crean a mano en `/panel/pedidos/nuevo` y se cobra por transferencia con comprobante. No encontré pasarela de pago ni compra autoservicio |
| 8 | Plantillas HTML sin datos demo ni ficha | No hay catálogo que enseñar al cliente (§5) |
| 9 | Cuatro bloques propios por debajo del diseño que vendes | Mapa, vestimenta, regalos, cierre (§3). O se suben los bloques, o la línea premium es siempre HTML |
| 10 | Sin respaldos, sin entorno de pruebas, sin monitoreo de errores | Así lo dejó anotado el informe; con volumen, un fallo se entera primero el cliente |
| 11 | Avisos al cliente a mano | El sistema arma los mensajes de WhatsApp; enviarlos es manual |

### Menor

- El trabajo `dependencias` de CI estaba en rojo la última vez que lo miré (avisos de
  `next` y `sharp`).
- Pruebas de extremo a extremo contra una base real: no hay.
- El arte con IA no está limitado por plan.

## 8. Lo que ya está sólido

- Catálogo comercial único y contrato congelado por pedido.
- Formulario por plan y tipo de evento; portal del cliente con activación por enlace
  de un solo uso; panel del anfitrión.
- 12 plantillas × paletas × tipografías, con muestra y vista previa en vivo.
- Código propio con archivos pesados alojados aparte; vista previa al compartir con la
  foto real; revisiones del cliente con bloqueo al aprobar.
- RSVP, hogares, mesas, galería del evento, mesa de regalos, recordatorios.
- Vencimientos automáticos, roles y permisos en servidor, auditoría inmutable, RLS con
  prueba de aislamiento, 541 pruebas automáticas.
- API pública para la web (catálogo, demos, leads) sin datos privados.

## 9. Decisiones que necesito de ti

- **A.** ¿Desde qué plan se incluyen padrinos, notas/avisos, sobre de apertura y
  preguntas extra del RSVP?
- **B.** Invitaciones ya creadas con secciones fuera de su plan: ¿se respetan como
  cortesía (recomendado) o se apagan?
- **C.** La muestra demo de una plantilla: ¿enlace público que puedas mandar al cliente,
  o solo visible para el equipo?
- **D.** Las 9 contradicciones de §4: en cada una, ¿manda el catálogo o el formulario?
- **E.** ¿Qué tipos de evento quieres con formulario propio además de boda, cumpleaños
  y empresarial (XV años, baby shower, bautizo, graduación…)?

## 10. Orden sugerido

1. Fusionar plantillas editables y correr su migración.
2. Catálogo de secciones + invitación que nace con las de su plan + cortesías + formulario derivado del mismo catálogo (§6, 1–5).
3. Plantillas HTML con secciones declaradas, ficha y demo automática (§6, 6–8).
4. Subir los cuatro bloques propios al nivel de las capturas (§3).
5. Cobro: llenar las cuentas ya; evaluar pago en línea después.
6. ~~QR individual, o quitarlo de la venta.~~ Hecho: activo para Premium y Luxury.


## Cambio de planes del 2026-12-08: fotos 1 / 5 / 10

| Plan | Antes | Ahora |
|---|---|---|
| Esencial | ninguna foto | **una imagen principal** (la portada; no es una galería) |
| Popular | 15 fotos | **5 fotos** |
| Premium | sin límite | **10 fotos** |
| Luxury | sin límite | sin límite (sin cambio) |

- **Los pedidos ya contratados no cambian.** El límite sale del contrato congelado del pedido (`capacidades_contratadas`), no del catálogo de hoy:
  un Popular de ayer sigue con 15 fotos y un Premium de ayer sigue sin límite. Un Esencial de ayer sigue sin foto (si se le quiere dar una, se hace
  una cortesía o se actualiza su contrato a mano).
- Capacidades nuevas: `foto_portada` (Esencial), `galeria_5` (Popular), `galeria_10` (Premium). `galeria_15` y `galeria_ilimitada` ya no se venden
  pero la sección de galería las sigue reconociendo.
- El formulario del cliente pregunta las fotos en todo plan con fotos (`{ fotos: true }`); con un límite de 1 dice «Sube tu imagen principal».
- `CATALOGO_ACTUALIZADO` pasó a 2026-12-08: la web (invifty.com) recibe el catálogo nuevo en su próxima lectura (caché de 5 min + ETag).
