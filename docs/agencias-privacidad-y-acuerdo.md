# Agencias: privacidad, aviso al cliente y acuerdo de uso

**Estado: BORRADOR para aprobación del propietario** (tarjeta 0.5 del
tablero «Invifty · Canales, métricas y portal de agencias»). Nada de esto
está activo en el sistema todavía: el portal de agencias aún no existe. Los
textos legales deben revisarlos un abogado antes de ponerse en uso.

Decisión ya tomada (2026-12-04): **la agencia ve lo mínimo útil** de los
clientes que ella trajo. Este documento la convierte en cuatro piezas:

1. Matriz de qué ve cada rol.
2. Aviso al cliente final.
3. Acuerdo de uso con la agencia.
4. Retención de datos para agencias.

---

## 1. Matriz: qué ve cada rol

Leyenda: ✅ ve · ✏️ ve y puede cambiar · ⛔ no ve · 🔸 solo si ella lo registró.

| Dato | Equipo Invifty | Agencia (propietario) | Colaborador de agencia* | Cliente final |
|---|---|---|---|---|
| Nombre del cliente | ✏️ | ✅ (solo de SUS clientes) | ✅ | ✅ (el suyo) |
| Tipo de evento, fecha, plan | ✏️ | ✅ | ✅ | ✅ |
| Estado del pedido (en palabras simples) | ✏️ | ✅ | ✅ | ✅ |
| Enlace de la invitación publicada | ✏️ | ✅ | ✅ | ✅ |
| Teléfono / correo del cliente | ✏️ | 🔸 | 🔸 | ✅ |
| Respuestas del formulario (historia, nombres, lugares) | ✏️ | ⛔ | ⛔ | ✅ |
| Fotos y vídeos del cliente | ✏️ | ⛔ | ⛔ | ✅ |
| Lista de invitados y confirmaciones (RSVP) | ✏️ | ⛔ | ⛔ | ✅ |
| Pagos del cliente al estudio | ✏️ | ⛔ | ⛔ | ✅ (los suyos) |
| Notas internas del equipo, comentarios de revisión | ✏️ | ⛔ | ⛔ | ⛔ |
| **Su precio de venta** de cada invitación | ✅ | ✏️ (v2; en v1 lo registra el equipo) | opcional | ⛔ |
| **Sus cupos** (comprados, usados, disponibles) | ✏️ | ✅ | opcional | ⛔ |
| **Sus ganancias** | ✅ | ✅ | opcional | ⛔ |
| Estado de cuenta con Invifty (compras y abonos) | ✏️ | ✅ | ⛔ | ⛔ |
| Datos de OTRA agencia (clientes, cupos, precios) | ✅ | ⛔ | ⛔ | ⛔ |
| Cuánto paga Invifty en anuncios, ganancias por canal | ✅ | ⛔ | ⛔ | ⛔ |

\* Los colaboradores son opcionales (Fase 6, tarjeta 6.11). Si se activan,
el propietario decide casilla a casilla qué ve cada uno; por defecto, un
colaborador **no** ve ganancias ni estado de cuenta.

**Cómo se garantiza (cuando se construya):** no es solo ocultar botones.
Cada agencia accede a sus datos mediante reglas en la base de datos (RLS) y
vistas con columnas limitadas, y una prueba automática demuestra que la
agencia A no puede leer nada de la agencia B (tarjetas 6.2 y 8.1).

**Excepción de soporte:** el equipo puede «entrar como» una agencia para
ayudarla, en solo lectura y con aviso visible. Cada uso queda en
auditoría (tarjeta 6.10).

### Decisión pendiente dentro de la matriz

- **Teléfono del cliente.** Por defecto la agencia solo lo ve si ella misma
  lo escribió al crear la venta. Alternativa: que siempre lo vea (mejor
  seguimiento, mayor riesgo de que se lleve al cliente). Recomendado: dejar
  el defecto.

---

## 2. Aviso al cliente final

Debe mostrarse cuando el cliente elige una plantilla desde el enlace de una
agencia (es decir, cuando el pedido nace con una agencia asociada) y quedar
disponible en el formulario. Dos versiones: corta (junto al botón) y
completa (enlace «Más información»).

### 2.1 Versión corta (junto al botón «Elegir»)

> Esta invitación la gestiona **Invifty Studio** para **{nombre de la
> agencia}**. Tu agencia podrá ver el nombre, la fecha y el avance de tu
> pedido, pero **no** tus fotos, las respuestas de tu formulario ni tus
> pagos a Invifty.

### 2.2 Versión completa («Más información»)

> **¿Quién verá mis datos?**
>
> Invifty Studio diseña y publica tu invitación digital. Llegaste por el
> enlace de **{nombre de la agencia}**, que forma parte del servicio que
> contrataste, por lo que compartimos con ella lo necesario para atenderte:
>
> - tu nombre, el tipo y la fecha de tu evento, el plan elegido y el estado
>   de tu pedido (por ejemplo «en diseño» o «publicada»);
> - el enlace de tu invitación una vez publicada;
> - tu teléfono o correo **solo si la propia agencia nos los dio al
>   registrarte**.
>
> **Lo que la agencia no ve:** las respuestas de tu formulario, tus fotos y
> vídeos, la lista de tus invitados y sus confirmaciones, ni los pagos que
> hagas a Invifty.
>
> **Para qué usamos tus datos:** diseñar, publicar y darte soporte con tu
> invitación, y llevar el control de nuestras ventas.
>
> **Tus derechos:** puedes pedirnos ver, corregir o eliminar tus datos en
> cualquier momento escribiendo a **{correo de contacto de Invifty}** o por
> WhatsApp al **{número}**. Si pides eliminar, tus datos desaparecen del
> sistema de inmediato y de las copias de seguridad en unas 12 semanas.
>
> **Cuánto tiempo los guardamos:** mientras dure tu plan y un periodo de
> gracia de 3 meses; los datos de pagos se conservan por obligación fiscal.

### 2.3 Clientes que llegan sin agencia

No ven este aviso. La política general de privacidad no cambia.

### Dónde se coloca en el sistema (para la Fase 1/6)

- En la vitrina `/modelos`, en la pantalla donde el cliente deja nombre y
  WhatsApp, solo cuando hay agencia asociada.
- En el formulario (pie de página), solo si el pedido tiene agencia.
- Se guarda **cuándo** se mostró el aviso (marca de tiempo en el pedido).

---

## 3. Acuerdo de uso con la agencia

La agencia debe aceptarlo al activar su acceso al portal; sin aceptarlo no
entra. Se registra versión y fecha de aceptación.

> **ACUERDO DE USO DEL PORTAL DE AGENCIAS — Invifty Studio**
> *Versión 0.1 — borrador*
>
> **1. Qué es.** Invifty Studio le da a **{nombre de la agencia}** («la
> Agencia») acceso a un portal para ver y controlar las invitaciones
> digitales que vende con apoyo de Invifty Studio («Invifty»).
>
> **2. Cupos y precios.** La Agencia compra paquetes de invitaciones por
> plan al precio acordado con Invifty. Cada invitación gasta un cupo del
> plan correspondiente cuando Invifty confirma el pago del cliente y envía
> el formulario. La Agencia fija libremente el precio al que vende a sus
> clientes; Invifty lo registra solo para calcular sus ganancias. Los
> cupos no caducan. Un cupo se devuelve solo si el pedido se cancela antes
> de que Invifty empiece el diseño.
>
> **3. Datos de los clientes finales.** La Agencia solo verá los datos
> indicados en el portal (nombre, evento, fecha, plan, estado y enlace de
> la invitación). Se compromete a:
> a) usar esos datos únicamente para atender y dar seguimiento a sus
>    propios clientes de Invifty;
> b) no copiarlos, venderlos, cederlos ni usarlos para otros fines;
> c) no contactar, para ofrecerles servicios propios o de terceros, a
>    clientes que llegaron por otra agencia o directamente a Invifty;
> d) no intentar acceder a datos de otras agencias ni a información que el
>    portal no le muestre.
>
> **4. Confidencialidad.** Los precios, condiciones comerciales, informes y
> cualquier información del portal son confidenciales, también después de
> terminar la relación.
>
> **5. Accesos.** Las credenciales son personales. La Agencia responde por
> el uso que hagan sus colaboradores y debe avisar de inmediato si sospecha
> que alguien ajeno entró a su cuenta. Invifty puede suspender un acceso
> por seguridad.
>
> **6. Soporte.** Para ayudarla, el equipo de Invifty puede ver el portal
> tal como lo ve la Agencia, en solo lectura. Estos accesos quedan
> registrados.
>
> **7. Aviso a los clientes.** La Agencia entiende que Invifty informa a
> cada cliente final que la Agencia verá el avance de su pedido.
>
> **8. Terminación.** Cualquiera de las partes puede terminar la relación
> con aviso por escrito. Al terminar: (a) el acceso al portal se desactiva
> en la fecha acordada; (b) la Agencia deja de ver datos de clientes; (c) los
> cupos pagados y no usados se resuelven según lo que las partes acuerden
> por escrito {*completar: devolución, uso durante X días o pérdida*};
> (d) los pedidos en curso se terminan y entregan.
>
> **9. Cambios.** Invifty puede actualizar este acuerdo avisando por
> escrito con anticipación; seguir usando el portal significa aceptar la
> nueva versión.
>
> **10. Ley aplicable.** República Dominicana. {*completar tribunales o
> arbitraje con el abogado*}.
>
> Al marcar «Acepto» la Agencia declara haber leído y aceptar este acuerdo.

### Puntos que el abogado debe decidir o revisar

- La cláusula 3(c) (no contactar clientes de otra agencia o directos) y su
  duración después de terminar la relación: ¿cuántos meses? ¿hay penalidad?
- La cláusula 8(c): qué pasa con cupos pagados y no usados al terminar.
  Hoy no hay política; hay que elegir una (devolución parcial, uso dentro de
  un plazo, o pérdida).
- Encaje con la **Ley 172-13 de protección de datos personales** de
  República Dominicana: roles de Invifty y de la agencia respecto a los datos
  del cliente final, base legal y obligaciones de aviso. *Mencionada como
  referencia para el abogado; no es asesoría legal.*
- Si el acuerdo se firma con aceptación en pantalla o también se pide firma
  física a las agencias grandes.

---

## 4. Retención de datos para agencias

Se suma a la tabla de `docs/privacidad-y-retencion.md`. **Propuesta.**

| Dato | Retención propuesta | Motivo |
|---|---|---|
| Acceso de la agencia a SUS clientes antiguos | Mientras el plan del cliente esté vigente + 3 meses; después deja de verlos en el portal (los datos siguen en el sistema del estudio) | Coincide con la retención del cliente; evita que la agencia acumule datos que ya no necesita |
| Cuenta de la agencia terminada | Acceso se desactiva en la fecha de terminación; los datos de la agencia (cupos, pagos, auditoría) se conservan | Registro financiero y trazabilidad |
| Movimientos de cupos (`agencia_movimientos`) | 10 años, nunca se borran | Son registro financiero, como los pagos |
| Pagos de la agencia (`agencia_pagos`) | 10 años, se anulan, no se borran | Obligación fiscal |
| Auditoría de «entrar como», cambios de cupos y precios | 5 años | Igual que la auditoría actual |
| Visitas por agencia | 12 meses | Igual que `visitas`; sin IP |
| Canal y UTM del cliente | Mientras exista el pedido | Es parte del origen comercial |

**Derecho de eliminación del cliente final:** si un cliente pide borrar sus
datos, desaparece también del portal de la agencia de inmediato. El
registro del cupo gastado se conserva **sin datos personales** (solo plan,
fecha y monto) por ser registro financiero de la agencia.

---

## 5. Qué falta para cerrar la tarjeta 0.5

1. El propietario revisa y aprueba la matriz (sección 1) y la decisión del
   teléfono.
2. El propietario aprueba o ajusta los plazos de la sección 4.
3. Un abogado revisa el acuerdo (sección 3) y el aviso (sección 2),
   resuelve los puntos marcados y completa los campos entre llaves
   `{...}`.
4. Datos de contacto reales para el aviso: correo y WhatsApp de
   privacidad/soporte.

Cuando esté aprobado: los textos se vuelven componentes en la Fase 1/6
(aviso) y 8.3 (acuerdo con aceptación registrada), y la matriz pasa a
`docs/roles-y-permisos.md`.
