# Migraciones de la base de datos

## Las dos puertas

**Instalación nueva:** ejecuta `supabase/schema.sql` completo y ya está — es
la foto actual del esquema entero, con RLS, índices, triggers y bucket. Las
migraciones no te hacen falta.

**Instalación que ya existe:** ejecuta las migraciones de
`supabase/migrations/` que te falten, **en orden de nombre**. Empiezan por su
fecha (`AAAAMMDDHHMMSS_`), así que el orden alfabético ES el orden
cronológico. Las migraciones son repetibles: correr una que ya corriste no
rompe nada (usan `if not exists` / `drop policy if exists` donde toca), y cada
una termina con una consulta de comprobación cuyas filas deben decir OK.
**La excepción son las tres primeras** (`…_invitaciones`,
`…_rsvp-confirmaciones` y `…_visitas`): fueron los pasos originales de
instalación, crean tablas sin «si no existen» y solo valen una vez. Toda
migración NUEVA debe ser repetible, y el CI lo exige corriéndola dos veces
(`supabase/ci/probar-esquema.sh`, ver `docs/entorno-de-pruebas.md`).

Después de migrar, ejecuta `supabase/verificar-instalacion.sql`: compara
tablas, columnas, índices, RLS y políticas contra lo esperado y señala
exactamente qué falta. Esa es la verificación automatizada del esquema — no
te fíes de la memoria ni de este documento.

**Y el aislamiento se prueba, no se supone:** `supabase/probar-aislamiento.sql`
crea dos cuentas de mentira, se hace pasar por cada usuario (propietario,
colaborador sin permisos, anónimo) y comprueba que nadie ve nada ajeno —
incluida la suspensión, que debe cerrarlo todo. Al final borra lo que creó:
la base queda igual que antes. Todas las filas deben decir ✅ OK; un ❌ FUGA
significa que un cliente puede leer datos de otro por la API. Córrelo después
de cada migración que toque políticas del portal.

## La secuencia

| Migración | Qué agrega |
|---|---|
| `20260725151900_invitaciones` | Tabla `invitaciones` (slug, plantilla, datos, estado) |
| `20260725215600_rsvp-confirmaciones` | Tabla `confirmaciones` (RSVP persistente) |
| `20260726013400_visitas` | Tabla `visitas` (métrica de aperturas) |
| `20260726015600_aviso-vencimiento` | Columna `aviso_vencimiento_en` en `pedidos` |
| `20260726104800_codigo-propio` | Columna `codigo_html` (invitaciones hechas fuera) |
| `20260726123000_dominio-propio` | Columna `dominio` + índice único (dominio del cliente) |
| `20260726135300_cerrar-acceso-equipo` | Lista blanca `equipo`, `es_del_equipo()`, políticas cerradas |
| `20260803001800_panel-invitados` | `token_lista` en invitaciones + tabla `invitados` (panel del anfitrión) |
| `20260805120000_leads-y-demos` | Tablas `leads` (idempotencia, atribución) y `demos` (escaparate de la web) |
| `20260805150000_operaciones` | Columna `rol` en equipo; `historial_estados` y `auditoria` inmutables; anulación en `pagos` |
| `20260805180000_generaciones-ia` | Tabla `generaciones` (registro trazable del pipeline de IA) |
| `20260805210000_cliente-e-invitados` | `versiones`, `revisiones`, `comentarios`, `hogares`, `entradas`, `avisos`; candado `bloqueada_en`; `hogar_id` |
| `20260805230000_escala` | Tabla `frenos` + función atómica `frenar()` (rate limit compartido); índice del tablero |
| `20260806010000_pagos-completos` | `pagos`: referencia, fecha efectiva, firma, idempotencia y comprobante |
| `20260806030000_rsvp-avanzado` | `confirmaciones.respuestas` (preguntas extra configurables del RSVP) |
| `20260806050000_referencias-revision` | `comentarios.imagen_ruta` (imagen de referencia del cliente) |
| `20260814090000_portal-cuentas` | Cuentas del portal de clientes: `cuentas_cliente`, `miembros_cuenta`, snapshot `capacidades_contratadas` y RLS multicuenta de lectura |
| `20260825090000_colaboradores-recuperacion` | Colaboradores con permisos acotados (`invitaciones_cuenta`, `soy_propietario()`, `mi_permiso()`, pagos con permiso en la base) y recuperación de contraseña (`recuperaciones`) |
| `20260825150000_cuenta-visible-para-su-miembro` | Arreglo: la política "cliente ve su cuenta" comparaba `id` sin calificar (siempre falsa) y el cliente no veía su propia cuenta. Lo cazó `probar-aislamiento.sql` |
| `20260826090000_galeria-evento` | Galería colaborativa: `fotos_galeria` (fotos que suben los invitados, con moderación) e `invitaciones.galeria_abierta` (el interruptor del anfitrión) |
| `20260827090000_cobro-transferencia` | Cobro guiado: `pedidos.token_cobro` (enlace /pagar) y `pagos_reportados` (lo que el cliente dice que pagó, con comprobante, para confirmar o rechazar) |
| `20260827150000_mesas` | Organizador de mesas: tabla `mesas` y `hogares.mesa_id` (los hogares se asignan completos: las familias se sientan juntas) |
| `20260828090000_mesa-regalos` | Mesa de regalos: tabla `aportes` (la lista de agradecimientos del anfitrión) e `invitaciones.cuentas_regalo` (las cuentas del anfitrión, no las de Invifty) |
| `20261202090000_plantillas-html` | Biblioteca de plantillas HTML: tabla `plantillas_html` (invitaciones de código propio convertidas en plantilla editable, para reutilizarlas). Solo la ve el equipo; sus archivos viven en `fotos-pedidos/plantillas/<id>/` |
| `20261203090000_tipos-evento-y-cortesias` | Cuatro tipos de evento nuevos (XV años, baby shower, bautizo, graduación) en la restricción de `pedidos.tipo_evento`, y `pedidos.cortesias`: las secciones habilitadas aparte del plan (regalo o cobrada), sin tocar el contrato congelado |
| `20261204090000_plantillas-html-ficha` | Ficha de las plantillas HTML: `tipos_evento` (para qué eventos sirve) y `demo_publica` (aprobada por el equipo para el catálogo público `/modelos`) |
| `20261205090000_comunion-y-aniversario` | Dos tipos de evento más (primera comunión y aniversario) en la restricción de `pedidos.tipo_evento`. Sin ella, crear un pedido de esos tipos falla en la base |
| `20261206090000_errores-y-latidos` | Monitoreo de errores: `errores_app` (errores del servidor y del navegador, agrupados) con `registrar_error_app()`, y `latidos` (la última vez que corrió el repaso diario). Sin ella, `/panel/errores` avisa que falta y no se guarda nada |
| `20261207090000_agencias-y-eleccion` | Espacio de plantillas para agencias: `agencias` (código que viaja en el enlace), `pedidos.agencia_id` / `origen` / `plantilla_elegida` / `clave_eleccion` (de dónde vino el pedido y qué plantilla eligió el cliente) y `novedades` (el timbre del panel: lo que merece atención, haya o no correo de avisos configurado) |
| `20261208090000_canal-de-origen` | Canal de origen del cliente: `pedidos.canal` (agencia · anuncio · web · referido · directo · sin_clasificar), `canal_detalle`, `utm`, `lead_id`, `primer_contacto_en` y la firma de quien corrige el canal a mano; `leads.agencia_id` y `leads.canal`. Todo lo existente queda `sin_clasificar`: la clasificación de lo histórico es aparte |
| `20261208100000_canal-clasificar-historico` | Clasifica los pedidos que ya existían con lo que se sabe con certeza: los que tienen agencia → agencia; los de clientes que vienen de un lead de la web → su canal y su UTM; los «referido» de la ficha → referido. Lo ambiguo (p. ej. «Instagram» a mano) queda `sin_clasificar` para corregir en lote en `/panel/canales/sin-clasificar`. Repetible: no pisa lo que alguien corrigió a mano. **Correr DESPUÉS de `20261208090000_canal-de-origen`** |
| `20261209090000_visitas-espacio-y-embudo` | Visitas del espacio de plantillas por canal y agencia (`visitas_espacio`, sin IP ni datos personales: hash diario), la función `embudo_canales(desde, hasta)` (visitas → plantilla → elección → pedidos → pagados → formulario → entregados) y la retención: `visitas_espacio_resumen` + `purgar_visitas_espacio()` (13 meses crudos, luego resumen diario). Sin ella el embudo no tiene su primera mitad y la purga no corre |
| `20261210090000_gastos-canal` | Gastos por canal (`gastos_canal`): anuncios y otros costos del canal, por periodo, con moneda y tasa de cambio guardada (el gasto en pesos queda calculado), anulación con motivo en vez de borrado, e importación de CSV sin duplicados (huella única). Sin ella no se puede calcular ganancia por canal, solo ingresos |
| `20261211090000_alertas-control` | Memoria de las alertas de control del repaso diario (`alertas_control`): una alerta avisa UNA vez por causa y vuelve a avisar si la causa reaparece (pedidos sin clasificar, agencia inactiva, gasto que sube sin clientes…). También recuerda qué semanas ya tuvieron su resumen por correo. Sin ella el repaso no manda alertas ni resumen semanal |
| `20261212090000_agencias-cupos` | Economía de la agencia (modelo de cupos prepagados): `agencia_paquetes`, el LIBRO `agencia_movimientos` (solo se agrega; el saldo nunca baja de cero salvo crédito o autorización; un pedido consume un cupo como máximo; claves de idempotencia), `agencia_pagos` (abonos con anulación) y `pedidos.precio_venta_agencia` / `costo_cupo` / `cupo_plan`. Las reglas viven en la base (triggers), no solo en la pantalla. Sin ella no hay cupos ni estado de cuenta |
| `20261213090000_portal-agencia` | Portal de la agencia (v1, solo lectura): `cuentas_agencia` y `miembros_agencia` (acceso por enlace de un solo uso), `mi_agencia_id()` y 6 vistas acotadas (`v_mi_agencia`, `v_pedidos_agencia`, `v_cupos_agencia`, `v_paquetes_agencia`, `v_abonos_agencia`, `v_historial_agencia`). La agencia NO tiene política sobre ninguna tabla base: solo lee esas vistas, que no incluyen respuestas del formulario, fotos, invitados, pagos del cliente, notas internas ni datos de otra agencia. Sin ella no hay portal |
| `20261214090000_ventas-portal-agencia` | Ventas desde el portal de la agencia (Fase 7): `pedidos.origen` admite `portal_agencia`, `solicitudes_cupos` (la agencia pide, el equipo aprueba o rechaza con motivo; una pendiente por agencia y plan), `precios_venta_historial` (cada cambio del precio de venta: quién, cuándo; solo se agrega), `cuentas_agencia.avisos` (qué correos recibe) y la vista `v_solicitudes_agencia`. No agrega ninguna política de escritura para agencias: toda acción pasa por el servidor. Sin ella no hay ventas desde el portal |
| `20261215090000_acuerdo-agencias` | Aceptación registrada del acuerdo de uso de las agencias (Fase 8): `cuentas_agencia.acuerdo_version`, `acuerdo_aceptado_en` y `acuerdo_aceptado_por`. El portal solo lo exige cuando se enciende la bandera de `src/config/acuerdo-agencias.ts`, tras la revisión legal; hasta entonces las columnas quedan vacías |
| `20261216090000_historial-precios-borrado` | Hallazgo de la revisión de seguridad (Fase 8): el historial de precios de venta deja de bloquear el borrado en cascada de su pedido (y el desligue de su agencia), que impedía eliminar datos de una persona. Reescribir o borrar un precio a mano sigue bloqueado. Solo reemplaza una función: repetible, sin cambio de tablas |
| `20261218090000_invitados-y-mesas` | El cliente lleva su lista y sus mesas desde el celular: `invitados.personas`, `telefono`, `nota`, `grupo` y `mesa_id` (mesa de un invitado suelto; con hogar manda la del hogar) y `mesas.numero` único por invitación (las mesas que ya existían se numeran por orden de creación). Borrar una mesa deja a sus invitados sin mesa. Repetible; el código tolera que aún no corra (guarda sin esas columnas) |
| `20261219090000_demos-agencia` | El cuaderno de demos a agencias (`/panel/demos-agencia`): `demos_agencia` (una fila por demo: agencia o prospecto, qué se le mostró, estado, canal, contacto, fecha de envío, próximo contacto, resultado) y `demos_agencia_bitacora` (historial de cada demo). Solo el equipo las ve y las toca (RLS); una agencia no las ve ni las suyas. Borrar una plantilla o invitación deja la demo sin ese enlace; borrar la demo borra su bitácora. Repetible. Vuelta atrás: `supabase/rollback/20261219090000_demos-agencia.sql` (borra lo anotado) |
| `20261220090000_enlaces-plantilla` | Enlaces privados para mandar una plantilla (`/modelos/v/<token>`): `plantilla_enlaces` (token de 32 caracteres, para quién es, agencia opcional, tipo de evento de la muestra, revocación y contador de aperturas) y la función `registrar_vista_enlace(token)`, que solo puede ejecutar el servidor (`service_role`). Solo el equipo ve y toca los enlaces (RLS). Borrar la plantilla borra sus enlaces; borrar la agencia deja el enlace sin agencia. Repetible. Vuelta atrás: `supabase/rollback/20261220090000_enlaces-plantilla.sql` (los enlaces ya mandados dejan de funcionar) |
| `20261221090000_cliente-sin-whatsapp` | El WhatsApp del cliente deja de ser obligatorio al crear un pedido: `clientes.telefono` admite NULL. El índice único se queda (dos clientes no pueden tener el mismo número) y varios sin número conviven, porque cada NULL es distinto; por eso un cliente sin WhatsApp se guarda con NULL, nunca con '' (dos '' chocarían). Repetible. Vuelta atrás: `supabase/rollback/20261221090000_cliente-sin-whatsapp.sql` (a quien no tiene número le pone uno de mentira «0000000001…» para poder volver a exigirlo; corrígelos después en Clientes) |
| `20261222090000_acceso-anfitrion` | Acceso sencillo del anfitrión: el cliente elige en su formulario recibir las confirmaciones por WhatsApp o en su panel con **usuario + PIN de 4 o 6 dígitos**. Tabla `accesos_anfitrion` (usuario único, teléfono, el PIN solo como hash scrypt, control de intentos) sin políticas RLS (solo el servidor la toca), y las funciones `intentar_acceso_anfitrion` (cuenta el intento antes de comparar; 5 fallos seguidos bloquean 15 min, 30, 60… hasta 24 h), `acceso_anfitrion_correcto` y `desbloquear_acceso_anfitrion`, ejecutables solo por `service_role`. Borrar el pedido borra su acceso. Repetible. Vuelta atrás: `supabase/rollback/20261222090000_acceso-anfitrion.sql` (los clientes ya no podrían entrar con su PIN; el enlace `/lista/<token>` sigue valiendo)

Los archivos se movieron aquí con `git mv` desde `supabase/migracion-*.sql`:
el historial de cada uno se conserva completo (`git log --follow`).

## Reglas para la próxima migración

1. **Nombre:** `AAAAMMDDHHMMSS_que-hace.sql`, fecha de cuando se escribe.
2. **Cabecera:** qué agrega, por qué, y qué pasa con los datos existentes.
3. **Repetible:** `if not exists` para tablas/columnas/índices; para políticas,
   `drop policy if exists` + `create`. Correrla dos veces no puede dañar.
4. **RLS siempre:** toda tabla nueva nace con `enable row level security` y su
   política `es_del_equipo()` en la misma migración, no en una posterior.
5. **Comprobación al final:** una consulta que diga OK/FALTA por cada cosa
   que la migración promete. Es lo que el equipo mira tras pegar y correr.
6. **Actualiza los tres sitios:** la migración (instalaciones viejas),
   `schema.sql` (instalaciones nuevas) y `verificar-instalacion.sql` (los
   conteos esperados). Si se te olvida el segundo, una instalación nueva y
   una migrada divergen en silencio.
7. **Irreversible = dilo:** si una migración borra o transforma datos sin
   vuelta atrás, la cabecera lo declara y explica el respaldo previo. Ninguna
   de las actuales lo es.
8. **Nada de datos personales** en seeds ni ejemplos.

## Entornos

Hoy existe un solo proyecto de Supabase (producción). Para staging:

1. Crear un segundo proyecto en Supabase (gratis) — nunca clonar datos reales.
2. Ejecutar `schema.sql` allí y sembrar `equipo` con usuarios de prueba.
3. En Vercel, apuntar los deployments de preview a ese proyecto con variables
   de entorno de ámbito Preview.

Está documentado como pendiente en `docs/auditoria-studio-antes.md`; montarlo
es acción manual del propietario (requiere crear el proyecto).

## Cómo se aplican (hoy)

A mano: Supabase Dashboard → SQL Editor → pegar → Run → leer la comprobación.
No hay pipeline que ejecute migraciones en producción, y eso es deliberado
mientras el equipo sea de este tamaño: el paso manual con comprobación a la
vista es más seguro que una automatización sin supervisión. Si algún día se
adopta el CLI de Supabase (`supabase db push`), esta carpeta ya tiene el
formato que espera.
