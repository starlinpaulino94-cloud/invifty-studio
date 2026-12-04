# Canales y métricas: diccionario

Qué significa cada número de los reportes de canales, de dónde sale y qué NO
incluye. Es lo que se lee cuando alguien dice «este número no me cuadra».

Definiciones aprobadas el 2026-12-04 (tarjeta 0.3 del tablero). El código vive
en `src/lib/canales.ts`, `src/lib/gastos.ts`, `src/lib/ganancias.ts` y
`src/lib/embudo.ts`, con pruebas; cada fórmula de abajo tiene su cuenta hecha
a mano en `pruebas/ganancias.prueba.ts`.

## Los canales

| Canal | Qué es | Cómo se detecta |
|---|---|---|
| **Agencia** | Llegó por el enlace de una agencia **activa** | `?ag=<código>`; se guarda cuál agencia |
| **Anuncio** | Anuncio pagado | `utm_medium` de pago (`cpc`, `paid_social`, `ads`…); plataforma = `utm_source`, más la campaña |
| **Página web** | Formulario de contacto de la web, sin señal de pago | Lead de la web sin UTM de pago |
| **Referido** | Recomendado por alguien | UTM de referido, o elegido a mano con «¿quién?» |
| **Directo** | Llegó sin enlace de campaña (WhatsApp, llamada, orgánico) | Por defecto en el espacio de plantillas |
| **Sin clasificar** | No se sabe | Histórico sin canal; se limpia en `/panel/canales/sin-clasificar` |

**Primer contacto gana**, 30 días. Una agencia pausada o inexistente no atribuye.
`canal` (de dónde vino) no es `origen` (quién creó el pedido).

## Dinero

Todo en pesos dominicanos (RD$).

### Ingreso (neto)
- **Fórmula:** pagos y ajustes − reembolsos, de los pedidos del canal, **en el mes en que el dinero entra o se devuelve** (fecha del pago).
- **Fuente:** `pagos` (+ `pedidos.canal`). Es el mismo criterio que `cobradoNeto` y `/panel/metricas`.
- **Incluye:** extras y cortesías cobradas (van al canal del pedido). **No incluye:** pagos anulados.
- **Ejemplo:** cobró 3.000 en noviembre; en diciembre devolvió 1.000 → noviembre +3.000, diciembre −1.000.
- **Control:** la suma de los canales **tiene que ser igual** al cobrado neto del panel. Se comprueba en `/panel/canales/cuadre` y en una prueba automática.

### Costo del canal
- **Fórmula:** Σ gasto del canal prorrateado a los días del periodo.
- **Fuente:** `gastos_canal` (carga manual o CSV). Un gasto en dólares se convierte **una sola vez** con la tasa guardada en el propio gasto.
- **Incluye:** anuncios y otros costos propios del canal; las comisiones a agencias (modelo de comisión). **No incluye:** el descuento mayorista de una agencia (el mayorista ya es el ingreso) ni el costo de producción.
- **Ejemplo:** 6.200 de gasto del 1 dic al 31 ene (62 días): diciembre lleva 31/62 → 3.100.
- Un gasto no se borra: se **anula** con motivo y no cuenta.

### Ganancia del canal («antes de producción»)
- **Fórmula:** ingreso − costo.
- **No resta** el trabajo de diseño (horas × tarifa). Por eso se llama *ganancia antes de producción*: es un margen de contribución.
- **Ejemplo:** ingreso 7.000 − costo 2.000 = 5.000.

### Ticket promedio
- **Fórmula:** ingreso ÷ pedidos pagados del periodo (pedidos con dinero neto > 0 ese mes). «—» si no hay.
- **Ejemplo:** 7.000 ÷ 3 = 2.333,33.

### Clientes nuevos
- Clientes cuyo **primer pago de la vida** cayó en el periodo. Se acreditan al canal de *ese* pedido. Una recompra no es un cliente nuevo.

### CAC (costo de adquisición)
- **Fórmula:** costo del canal ÷ clientes nuevos. **«—»** si el canal no tuvo gasto (no es 0: «gratis» sería engañoso) o no hubo clientes nuevos.
- **Ejemplo:** 2.000 ÷ 3 = 666,67.

### ROAS y ROI
- **ROAS** = ingreso ÷ costo. **ROI** = ganancia ÷ costo. «—» si no hubo gasto.
- **Ejemplo:** 7.000 ÷ 2.000 = 3,5× · 5.000 ÷ 2.000 = 2,5.

### Ciclo de venta
- **Fórmula:** mediana de días entre el primer contacto (`primer_contacto_en`, o la creación del pedido) y el primer pago, de los pedidos que cobraron por primera vez en el periodo.

### Recompradores
- Clientes con pago en el periodo que tienen **2 o más pedidos pagados** en su historia.

## Agencias

La ficha de cada agencia (`/panel/agencias/<id>`) ya muestra estas cuentas con datos reales (Fase 5); el portal de la propia agencia llega en la Fase 6. Las reglas del libro de cupos están en [`cupos-de-agencias.md`](./cupos-de-agencias.md). Las cuentas viven en `economiaDeAgencia` (`lib/ganancias.ts`).

| Métrica | Fórmula |
|---|---|
| Cupos comprados / usados / disponibles | Σ paquetes / cupos gastados / comprados − usados |
| **Facturado** a la agencia (caja) | Σ cantidad × precio unitario de sus paquetes |
| **Devengado** (ingreso de Invifty) | Σ costo del cupo **ya consumido** |
| Por devengar | facturado − devengado (cobrado por adelantado, aún no ganado) |
| Ventas declaradas | Σ precio al que ELLA vendió (dato que ella declara) |
| **Ganancia de la agencia** | Σ (precio de venta − costo del cupo). Una venta por debajo del costo es pérdida y se muestra |
| Ganancia para Invifty | devengado − comisiones pagadas |

**Ejemplo:** compra 10 cupos a 1.500 (15.000) y vende 4 a 2.500, 2.500, 3.000 y 2.000 (10.000). Devengado 4 × 1.500 = **6.000**, por devengar **9.000**, ganancia de la agencia 10.000 − 6.000 = **4.000** (margen 40 %).

> Regla 0.3: para el reporte de canales, el ingreso de una agencia es **devengado** (cuando se usa el cupo); el estado de cuenta de la agencia usa lo **cobrado** (caja).

## Embudo

Dos tramos de fuentes distintas, que no se encadenan (una visita no rastreada, un pedido que arma el equipo o un navegador que bloquea el conteo no tienen visita):

| Etapa | Qué cuenta |
|---|---|
| Visitas al espacio | Dispositivos distintos **por día** que abrieron el espacio (hash diario, sin IP) |
| Vieron una plantilla | …de esos, los que abrieron alguna plantilla |
| Eligieron | …de esos, los que pulsaron «Elegir» |
| Pedidos | Pedidos creados en el periodo (sin cancelados) |
| Pagaron | Pedidos con dinero neto en caja, **o** ya entregados |
| Formulario completo | Pedidos con formulario completado o más avanzados |
| Entregados | Pedidos entregados, activos o vencidos |

Las etapas se fuerzan a ser monótonas (nunca más pagados que pedidos). Un ajuste es una pista: una etapa se midió peor de lo esperado.

## Calidad del dato

- **% sin clasificar** (meta < 5 %): `/panel/canales/sin-clasificar`.
- **Pedidos con canal corregido a mano:** firmados (quién, cuándo, por qué) en el pedido y en la auditoría.
- **Cuadre:** `/panel/canales/cuadre`. Si no cuadra, el reporte no merece confianza.
- Los reportes leen los **5.000 pedidos y pagos más recientes** (igual que `/panel/metricas`); un pago de un pedido más viejo se cuenta como «sin clasificar» y el cuadre lo avisa.

## Reportes y control (Fase 4)

| Pantalla | Qué responde |
|---|---|
| `/panel/canales` | ¿Cómo nos va en cada canal? Una tarjeta por canal (ingreso, costo, ganancia, clientes nuevos, visita → pago, y cuánto cambió contra el periodo anterior) y la tabla comparativa ordenable. Exportable a CSV |
| `/panel/canales/embudo` | ¿Dónde se pierde la gente? Barras proporcionales por etapa, % de paso entre etapas, el paso con más fuga y dos canales lado a lado |
| `/panel/canales/[canal]` | Detalle: tendencia de 12 meses, planes/eventos/plantillas más pedidos, por campaña (anuncios), leads por fuente (web) y los **pedidos que componen el ingreso**, con enlace a cada uno |
| `/panel/agencias` y `/panel/agencias/[id]` | Ranking de agencias (pedidos, cobrado, con formulario, sin avanzar, último pedido, inactiva) y la ficha de cada una |
| `/panel/canales/cuadre` | ¿Los canales suman lo que dice el panel? |
| Tablero → «Canales este mes» | De un vistazo: más clientes, más ingreso, más ganancia y pedidos sin clasificar |

**Periodos:** hoy, 7 días, este mes, mes anterior, trimestre, año o un rango. Todos en días UTC (igual que `/panel/metricas`). Cada uno se compara con el periodo anterior **de la misma duración** (p. ej. «este mes» a 10 días se compara con los 10 días previos).

**Variación %:** (actual − anterior) ÷ |anterior|. Si el periodo anterior es 0 no hay base y se dice «sin base de comparación» (no un porcentaje inventado).

**Visita → pago:** pedidos creados en el periodo que ya cobraron ÷ visitas del espacio de plantillas del mismo canal. Es una tasa orientativa: los canales sin visita rastreada (web, equipo) muestran «—».

**Sin avanzar (agencia):** pedidos de la agencia que llevan más de 7 días en «nuevo» o «formulario enviado», sobre sus pedidos totales.

**Agencia inactiva:** su último pedido fue hace más de 30 días.

### Alertas de control (repaso diario)

Cada alerta avisa **una sola vez por causa**: salta cuando la causa aparece, no se repite mientras siga (aunque la novedad ya esté vista), se resuelve cuando desaparece y vuelve a avisar si reaparece. La memoria vive en `alertas_control`.

| Alerta | Cuándo salta |
|---|---|
| Sin clasificar | Más del 5 % de los pedidos sin canal (con al menos 5 pedidos) |
| Agencia inactiva | Una agencia activa que ya tuvo pedidos lleva más de 30 días sin uno nuevo |
| Gasto sin clientes | Un canal gasta 30 % o más que en los 30 días anteriores (y al menos RD$ 1.000) y no trae más clientes nuevos |
| No cuadra | Los canales no suman lo del panel este mes |
| Cupos bajos | A una agencia le quedan 3 o menos cupos de un plan (regla lista; se conecta al libro de cupos en la Fase 5) |

### Resumen semanal

Los lunes (o martes/miércoles si el lunes falló) el repaso diario deja en Novedades —y manda por correo si está configurado— un resumen: ingreso y ganancia de la semana contra la anterior, mejor y más flojo canal, cada canal, agencias sin pedidos, cupos bajos y % sin clasificar. Solo cifras: nunca nombres ni teléfonos de clientes. Una vez por semana. Se apaga con `RESUMEN_SEMANAL=off`.
