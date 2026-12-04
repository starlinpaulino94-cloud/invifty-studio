# Piloto, lanzamiento y rutina mensual (tarjetas 8.6 y 8.7)

> **Estado honesto:** esto es un **plan**. El piloto y el lanzamiento son trabajo de operación con
> agencias reales; el código solo los hace posible. Nada de esto se ha ejecutado.

## Antes de arrancar (puertas)
- [ ] Migraciones 20261213/14/15/16 corridas y verificadas (`docs/plan-de-migracion-agencias.md`).
- [ ] **Recorrido manual** hecho de punta a punta (`docs/recorrido-de-prueba-agencias.md`).
- [ ] Registro público de Supabase Auth **desactivado** (`docs/revision-de-seguridad-agencias.md`).
- [ ] Decididos precios y condiciones (tarjeta 0.1) y datos de contacto reales en `src/config/contacto.ts`.
- [ ] Acuerdo de uso revisado por un abogado y bandera encendida (si se quiere exigir); si no, se arranca sin él y se dice.

## Piloto (8.6)
- **Quiénes:** 2 agencias, elegidas por cercanía (que respondan rápido y toleren fallos).
- **Cuánto:** 2 semanas, ~10 cupos mezclados de planes por agencia (regalo o precio de piloto).
- **Cómo:** onboarding de 20 min por videollamada (acceso, Nueva venta, Cupos, Mi enlace); canal directo de WhatsApp para dudas.
- **Reunión semanal de 20 min** con cada una: qué se trabó, qué le sobra, qué falta.
- **5 criterios de éxito** (se miden al final de las 2 semanas):
  1. El 100 % de los pedidos tiene canal.
  2. El reporte por canal coincide con lo que muestra el panel.
  3. La agencia entiende el portal sin ayuda (la usa sola desde el día 3).
  4. Cero cruces de datos entre agencias.
  5. El equipo deja de preguntar «¿de dónde vino este cliente?».
- **Si falla** un criterio: se anota, se corrige, y se repite la semana. Si hay un cruce de datos: se suspende el portal (suspender a las agencias) hasta entender la causa.

## Lanzamiento (8.7)
Solo si el piloto cumple los 5 criterios.
1. Alta por tandas (3–5 agencias por semana), con el mismo onboarding.
2. **Mensaje de bienvenida** (WhatsApp): saludo, enlace de acceso, `docs/guia-de-la-agencia.md`, cómo pedir cupos y a quién escribir.
3. Anuncio al resto de la cartera cuando haya 5 agencias activas sin incidentes.

## Rutina mensual (≈15 min, primer lunes)
1. **Reporte de canales** (`Panel → Canales`, periodo «mes anterior»): ¿algún canal cae? ¿ganancia por canal razonable? Exportar el CSV y archivarlo.
2. **Estados de cuenta**: ¿alguna agencia debe más que su límite o lleva tiempo sin abonar?
3. **Cupos bajos**: ¿a qué agencias avisar? (el repaso diario ya les escribe; confirma que lo recibieron).
4. **% sin clasificar** (`Canales → Sin clasificar`): debe ser casi 0; corrige los que queden.
5. **Cuentas**: suspender las que dejaron de operar; revisar quién entró «como la agencia» (historial).
6. **Cada trimestre**: revisar las reglas (precios, mínimos, topes, ventana de atribución de 30 días) con los números reales.
