# Cupos de agencias: libro, paquetes, abonos y estado de cuenta (Fase 5)

Modelo decidido en la Fase 0 (tarjeta 0.1, 2026-12-04): **cupos prepagados por plan**. La agencia compra paquetes de invitaciones a precio mayorista; cada invitación que vende gasta un cupo de su plan.

Migración: `supabase/migrations/20261212090000_agencias-cupos.sql`. Reglas puras: `src/lib/cupos.ts`. Operaciones de servidor: `src/lib/cupos-servidor.ts`. Acciones del panel: `src/lib/acciones-cupos.ts`. Pantalla: `/panel/agencias/<id>`.

## Las piezas

| Pieza | Tabla / campo | Qué es |
|---|---|---|
| **Paquete** | `agencia_paquetes` | Lo que compró: plan, cantidad y **precio por invitación de ESE paquete**. Se anula con motivo; no se borra |
| **Libro** | `agencia_movimientos` | Cada cambio de cupos es una fila. **Solo se agrega**: un error se corrige con un movimiento contrario. Saldo de un plan = suma de sus movimientos |
| **Abono** | `agencia_pagos` | Dinero que la agencia pagó por sus paquetes. Se anula con motivo; no se borra |
| **Pedido** | `pedidos.cupo_plan`, `costo_cupo`, `precio_venta_agencia` | Qué cupo gastó, cuánto le costó (congelado) y a cuánto vendió ELLA |
| **Agencia** | `agencias.modelo`, `comision_pct`, `credito_permitido`, `limite_credito` | Cómo trabaja y si puede deber cupos |

Movimientos del libro (`motivo`): `compra` (+), `consumo` (−), `devolucion` (+), `cambio_plan` (±), `ajuste` (±), `cortesia` (+), `anulacion_paquete` (−).

## Cuándo se mueve un cupo

| Hecho | Qué pasa |
|---|---|
| El equipo confirma el pago y **envía el formulario** (o el pedido pasa a formulario enviado / completado / en diseño) | Se **gasta** un cupo del plan del pedido. Una sola vez por pedido |
| La agencia **no tiene cupo** | El pedido queda **pendiente de aprobación**: el equipo lo autoriza escribiendo un motivo (el saldo queda en negativo, marcado «autorizado») o le registra un paquete |
| El pedido se **cancela antes de empezar el diseño** (nuevo, formulario enviado, formulario completado) | El cupo **vuelve** al plan del que salió |
| Se cancela **después** de empezar el diseño | **No** se devuelve; queda anotado en la auditoría |
| Se **cambia el plan** de un pedido que ya gastó cupo | Vuelve el cupo del plan anterior y se gasta uno del nuevo. Si no hay cupo del plan nuevo (ni autorización), **el cambio se frena antes de tocar nada** |
| Se elimina un pedido que aún no empezaba a diseñarse | El cupo vuelve (como una cancelación) |
| Se intenta cambiar de agencia un pedido que ya gastó cupo | Se rechaza: cancela el pedido o ajusta los cupos de ambas agencias con motivo |

**Sin libro, sin cupos.** Una agencia empieza a gastar cupos cuando se le registra su primer movimiento (primer paquete o cortesía). Antes, sus pedidos fluyen como siempre y no se bloquean; así activar esta función no frena a las agencias que ya vendían. Las de modelo «comisión» nunca gastan cupos.

**Costo del cupo.** Es el precio por invitación del **último paquete activo del plan**; si nunca compró ese plan (cortesía o ajuste), el precio sugerido (`src/config/mayorista.ts`). Queda congelado en el pedido. **Excepción: los regalos (cortesías) se gastan primero y cuestan 0** (regalos pendientes de un plan = lo regalado − los pedidos que ya gastaron uno gratis; si el pedido se cancela y el cupo vuelve, el regalo vuelve a quedar pendiente). Dos ventas simultáneas con un solo regalo pendiente pueden salir gratis las dos: solo afecta la etiqueta de costo, nunca el saldo, que la base protege.

## Lo que garantiza la base de datos (no solo la pantalla)

Probado en cada CI con `supabase/probar-cupos.sql` contra una base real:

1. El libro **no admite UPDATE, DELETE ni TRUNCATE** (trigger).
2. El saldo de un plan **nunca baja de cero**, salvo crédito de la agencia (hasta su límite) o autorización explícita. Se comprueba **bajo candado** por agencia y plan: probado con 8 sesiones simultáneas peleando 3 cupos → exactamente 3 se gastaron, saldo final 0.
3. Un pedido consume **un cupo como máximo** y solo puede devolver lo que consumió (su neto en el libro está siempre entre −1 y 0).
4. La **clave de idempotencia** impide aplicar dos veces el mismo hecho (`consumo:<pedido>:<n>`, `compra:<paquete>`…).
5. No se borra una agencia que tiene libro (`on delete restrict`).

## Estado de cuenta

- **Comprado** = Σ cantidad × precio de los paquetes activos. **Abonado** = Σ abonos no anulados. **Por pagar** = comprado − abonado (negativo = saldo a favor).
- **Ya ganado por Invifty** (devengado) = costo de los cupos **gastados**. **Por devengar** = facturado − devengado: dinero cobrado por adelantado que todavía es un compromiso, no ganancia.
- **Ganancia de la agencia** = Σ (precio de venta − costo del cupo), solo de pedidos con precio de venta anotado. Si vendió por debajo de su costo se muestra como pérdida.
- El **precio de venta** lo declara la agencia (en la v1 lo anota el equipo desde la ficha del pedido); **no** cambia lo que Invifty cobra al cliente.

## Alertas

Cuando a una agencia le quedan **3 cupos o menos** de un plan (que alguna vez recibió), el repaso diario avisa **una vez** al equipo (se vuelve a avisar solo si se resuelve y reaparece) y el resumen semanal del lunes la lista. Con 0 cupos, sus pedidos nuevos quedan pendientes de aprobación.

## Supuestos que siguen sin confirmar (tarjeta 0.1)

Se construyó **parametrizado** para no apostar por respuestas que el propietario no ha dado. Cambiarlos no pide tocar la base:

| Supuesto | Dónde cambiarlo |
|---|---|
| Precios mayoristas sugeridos 750 / 1.500 / 2.400 / 3.900 (del mensaje de precios especiales) | `src/config/mayorista.ts` — solo es una sugerencia; cada paquete lleva su precio |
| «Personalizado» = plan **luxury** | `src/config/mayorista.ts` |
| «A partir de 10 invitaciones» es solo un **aviso** al registrar un paquete chico, no un bloqueo. La regla del **mínimo mensual** no se aplica porque no está decidida | `PAQUETE_MINIMO_SUGERIDO` |
| La agencia **paga por adelantado** (paquete → abono) | No hay forma obligatoria: el crédito se activa por agencia con límite en cupos |
| Los cupos no caducan | No hay fecha de vencimiento en el esquema (`agencia_paquetes.vence_en` existe vacío por si se decide) |
