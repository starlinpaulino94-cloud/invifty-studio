# El portal del cliente: ¿se lleva el control total desde el celular? (auditoría)

Revisado contra el código. **Veredicto honesto:** desde el celular el cliente ya lleva el control **de sus invitados, sus
mesas, la puerta y el seguimiento de confirmaciones**; **no** controla el diseño, la fecha, el lugar ni el horario de la
invitación, y eso es una decisión del producto, no un olvido (ver «Lo que a propósito NO puede hacer»).

## Antes de esta revisión (lo que encontré)

| Quería | Cómo estaba | Problema |
|---|---|---|
| Listado de participantes | Solo **nombres** sueltos («A quién invitaste»), sin editar | No se podía anotar cuántas personas son, un teléfono, una nota, un grupo; ni editar un nombre |
| Mesas con número e invitados | Mesas con **nombre libre** y solo se asignaban **hogares** (familias) | No había «Mesa 1, 2, 3…», ni sentar a un invitado concreto, ni ver sillas libres |
| Administrar desde el celular | El portal (`/portal`) solo **enlazaba** a `/lista/<token>`, otra pantalla sin menú, larga y de un solo scroll | No había una app: ni barra de abajo, ni secciones, ni hojas para editar |
| Instalarlo | No existía (sin manifiesto, sin íconos) | No se podía poner en la pantalla de inicio |

## Lo que hay ahora

**Instalable (PWA).** Dos apps: **Invifty** (clientes, `/portal`) e **Invifty Agencias** (`/agencia`), cada una con su ícono,
a pantalla completa. Android/Chrome: botón «Instalar». iPhone: se explica Compartir → «Añadir a pantalla de inicio».
El service worker solo muestra «sin conexión»: **no guarda datos** (nada de tu lista queda en el teléfono).

**Portal del cliente como app móvil** (`/portal/pedidos/<id>/…`, barra fija abajo en el celular, pestañas en PC):

| Pantalla | Qué se hace |
|---|---|
| **Resumen** | Estado, plan, pagos, enlaces, cifras de confirmaciones |
| **Invitados** | Personas / vienen / sin responder / no vienen; buscar; filtrar (incl. «sin mesa»); tocar para editar (nombre, **personas**, **teléfono**, **grupo**, **nota**, **mesa**); **recordar por WhatsApp** a quien no ha respondido (con su teléfono); agregar de uno en uno o **pegando una lista** («Familia Pérez x4», «Juan (3)», «María +2»); **descargar en Excel** |
| **Mesas** | Crear mesas (varias de una vez, **numeradas solas**); sentar **hogares** e **invitados sueltos** (uno por uno o varios a la vez); sillas ocupadas/libres con aviso de **sobrecupo**; levantar a alguien; renombrar / cambiar número y sillas; «por sentar»; **copiar, mandar por WhatsApp o imprimir** el plano |
| **Puerta** | Familias (hogares) con su enlace y código QR; registro de entrada el día del evento (Premium/Luxury) |
| **Más** | Textos de la invitación, plan y pagos, personas con acceso, recordatorios, mesa de regalos, galería, pedir un cambio al equipo, instalar la app |

Las mismas pantallas siguen en el enlace secreto `/lista/<token>` (para el anfitrión sin cuenta): usan los mismos componentes y la
misma carga de datos (`src/lib/cargar-lista.ts`), así que nunca muestran cosas distintas.

### Reglas que conviene saber
- Las sillas cuentan **personas de verdad**: lo que confirmó si ya respondió (0 si no viene) y, si no ha respondido, su reserva
  (personas de la fila o cupo del hogar): mejor sobrar silla que faltar.
- Un invitado que pertenece a un **hogar** se sienta con su hogar (la mesa del hogar manda).
- Quien dijo que **no viene** no necesita mesa y no aparece en «por sentar».
- Borrar una mesa **no borra** a nadie: quienes estaban ahí quedan «sin mesa».
- El teléfono de un invitado es dato personal del cliente: solo lo ve él y el equipo (ver `docs/privacidad-y-retencion.md`).

## Lo que a propósito NO puede hacer (decisión de producto existente)
`src/lib/edicion.ts` lo dice: el cliente edita **textos** (título, subtítulo, frase, historia, vestimenta, hashtag, despedida) y solo
**mientras la invitación no esté aprobada**. **No** edita: la plantilla, la paleta, las fotos, la **fecha**, el **lugar**, el **horario**
ni el cronograma — mueven coordinación y vencimientos, y se piden al equipo. Desde «Más» hay un botón que abre WhatsApp con el mensaje
de «quiero pedir un cambio» ya escrito.
**Si quieres «control total» de verdad**, el siguiente paso sería dejar que el cliente edite fecha, hora y lugar con un aviso al equipo
y auditoría; es una decisión tuya (afecta vencimientos y a los invitados que ya recibieron la invitación), por eso no lo cambié.

## Lo que no se pudo verificar
- No lo probé en un teléfono real ni con tu Supabase: lo vi en capturas a 390 px y 1280 px con datos de ejemplo y con pruebas del código.
- El instalador depende del navegador (en Chrome Android aparece el botón; en iPhone son pasos manuales; algunos navegadores no lo ofrecen).
- La migración `20261217090000_invitados-y-mesas` debe correrse; hasta entonces el código sigue funcionando pero guarda a los invitados
  sin personas/teléfono/mesa y las mesas se numeran solo en pantalla.
