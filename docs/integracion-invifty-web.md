# Integración Invifty Web ↔ Studio

Studio es la fuente de verdad; la web consume. Tres endpoints públicos de lectura/captación
(más el del pago con PayPal, §4), sin
clave (una clave dentro del JavaScript público dejaría de ser secreta en el
primer F12; las defensas reales son CORS, validación, honeypot y freno).

**CORS:** solo `https://invifty.com`, `https://www.invifty.com`, el propio
Studio y `localhost` en desarrollo. Otro origen no recibe cabeceras y el
navegador bloquea solo. Para añadir un dominio: `src/lib/cors-publico.ts`.

---

## 1. Catálogo — `GET /api/public/catalog`

Planes, precios y capacidades **reales**. La web deja de llevar precios
copiados: se editan en `src/lib/planes.ts` (CATALOGO) y al desplegar los ve
todo el mundo.

```jsonc
{
  "actualizado": "2026-08-05",
  "moneda": "DOP",
  "planes": [
    {
      "id": "popular",
      "nombre": "Popular",
      "descripcion": "La invitación completa, con confirmaciones y fotos.",
      "precioDOP": 1190,            // lo que se cobra HOY (con la oferta puesta)
      "precioListaDOP": 2500,       // solo con oferta vigente: el precio de siempre, para enseñarlo tachado
      "precioUSD": 24,              // lo que se cobra hoy en dólares (ausente en Luxury: se cotiza)
      "precioListaUSD": 49,         // solo con oferta vigente: el precio de lista en dólares
      "oferta": { "etiqueta": "Oferta", "hasta": null },   // solo con oferta vigente; hasta null = por tiempo indefinido
      "vigenciaMeses": 6,
      "limiteFotos": 5,             // null = sin límite
      "capacidades": [ { "id": "rsvp", "nombre": "Confirmación de asistencia en línea" } ],
      "disponible": true
    }
  ],
  "extras": [ { "id": "dominio_propio", "nombre": "Dominio Web Propio", "precioDOP": 1500 } ]
}
```

### La oferta (desde 2026-12-09)

| Plan | Oferta (pesos / dólares) | Precio de lista (pesos / dólares) |
|---|---|---|
| Esencial | **RD$690 / US$14** | RD$1,200 / US$25 |
| Popular | **RD$1,190 / US$24** | RD$2,500 / US$49 |
| Premium | **RD$1,690 / US$34** | RD$4,000 / US$79 |

Por tiempo indefinido. **Los pesos son los que dio el negocio; los dólares se fijaron a unos RD$50 por dólar** (690→14, 1,190→24, 1,690→34, redondeando hacia arriba a dólares enteros)
y se pueden corregir en `src/lib/planes.ts` (`precioUSD` y `oferta.precioUSD`). Los dólares de lista (25 / 49 / 79) son los que ya cobraban los enlaces de PayPal.
`precioDOP` ya trae el precio de la oferta, así que una web que solo pinta `precioDOP` muestra los precios nuevos sin tocar nada. Para enseñar la oferta
(precio de lista tachado + etiqueta) hay que leer `precioListaDOP` y `oferta`, que solo vienen mientras la oferta está vigente. Luxury se cotiza y no tiene oferta.

Se cambia en `src/lib/planes.ts` (`oferta` de cada plan): quitarla devuelve el precio de lista; con `hasta: "2027-01-31"` vence sola al final de ese día
(hora de Santo Domingo). Subir `CATALOGO_ACTUALIZADO` para que la web la lea en su próxima consulta.

**Lo que NO cambia esto:** los enlaces de pago de PayPal de la web (`PLANES_WEB` en `src/lib/pago-paypal.ts`, hoy 25 / 49 / 79 USD) se configuran
en PayPal y en la web; Studio no los toca. **Mientras no se cambien, la web puede enseñar US$14 / 24 / 34 y PayPal cobrar US$25 / 49 / 79.** Al cambiar los enlaces
de PayPal, cambia también `PLANES_WEB.usd` (solo sirve para la nota que ve el equipo al verificar el pago).

Reglas que la web puede dar por hechas (probadas en `pruebas/publico.prueba.ts` y `pruebas/oferta-planes.prueba.ts`):

- **Solo sale lo que existe.** Lo vendido-pero-no-implementado (hoy: QR
  individual, recordatorios, galería post-evento) NO viene. Si la web lo
  anuncia por su cuenta, esa brecha es suya.
- `revisiones` solo aparece cuando la decisión comercial esté tomada.
- Caché de 5 min + `ETag` (manda `If-None-Match` y recibe 304).

## 2. Demos — `GET /api/public/demos`

Las invitaciones que el equipo marcó en `/panel/demos`. Solo publicadas y
activas.

```jsonc
{
  "demos": [
    {
      "titulo": "Camila & Lucas",
      "slug": "camila-lucas-x7",
      "url": "https://studio.invifty.com/i/camila-lucas-x7",
      "tipoEvento": "boda",
      "estilo": "Editorial Luxe",
      "planMinimo": "popular",
      "orden": 1,
      "destacada": true,
      "idioma": "es",
      "portada": "https://studio.invifty.com/api/public/demos/camila-lucas-x7/portada"
    }
  ]
}
```

`portada` es una URL **estable** que redirige a la miniatura firmada del
momento (las fotos viven en un bucket privado y sus firmas caducan): úsala
directa en `<img src>`. Solo funciona para demos activas — no sirve para
sacar fotos de otras invitaciones.

## 3. Leads — `POST /api/public/leads`

El formulario de contacto de la web. `Content-Type: application/json`:

```jsonc
{
  "nombre": "María Pérez",            // obligatorio, 2–100
  "telefono": "809-269-3214",         // obligatorio; se normaliza (será 18092693214)
  "tipo_evento": "boda",              // obligatorio
  "fecha_evento": "2026-12-12",       // opcional, YYYY-MM-DD
  "plan_id": "popular",               // opcional; debe existir en el catálogo
  "demo_slug": "camila-lucas-x7",     // opcional: desde qué demo llegó
  "mensaje": "Queremos algo elegante",// opcional, ≤1000
  "idioma": "es",                     // "es" | "en"
  "fuente": "web",                    // texto libre corto
  "utm": { "source": "instagram", "medium": "cpc", "campaign": "bodas26" }, // solo las 5 llaves estándar
  "agencia": "eventos-luna",          // opcional: código de la agencia (?ag= del enlace); si no existe o está pausada, se ignora
  "canal": "anuncio",                 // opcional: pista (agencia|anuncio|web|referido|directo). Solo decide si no hay otra señal
  "consentimiento": true,             // obligatorio true — sin él, 400
  "clave_idempotencia": "<uuid>",     // obligatorio, 16–64 [A-Za-z0-9_-]
  "web": ""                           // HONEYPOT: campo oculto, SIEMPRE vacío
}
```

**Cómo se decide el canal del lead** (`lib/canales.ts`): una agencia activa → «agencia»;
un UTM con medio de pago (`cpc`, `paid_social`, `ads`…) → «anuncio» con la plataforma de
`utm_source`; un UTM de referido → «referido»; sin ninguna señal → «web». La pista `canal`
solo se usa cuando el resultado habría sido «web». El lead guarda `canal` y `agencia_id`,
y el pedido que nazca de él los hereda.

Lo que la web debe implementar:

- **Capturar `ag` y `utm_*` de la URL** al entrar y reenviarlos en cada formulario (guardarlos
  en `sessionStorage`/cookie propia: el visitante puede navegar varias páginas antes de enviar).

- **`clave_idempotencia`**: genera `crypto.randomUUID()` UNA vez al montar
  el formulario (no por clic). El doble clic reenvía la misma clave y
  Studio lo hace un solo lead — respuesta `{ok:true}` igual.
- **`web`** (honeypot): un input invisible (`display:none`, sin autocomplete).
  Los humanos no lo ven; el bot que lo rellene recibe `{ok:true}` y su
  envío va a la basura.
- **`consentimiento`**: casilla real junto al aviso de contacto, no marcada
  por defecto.

Respuestas: `201 {ok:true}` · `200 {ok:true}` (duplicado/honeypot) ·
`400 {error}` con mensaje mostrable · `429` con `Retry-After` (freno:
10 envíos / 10 min por IP).

## Después del envío

El lead aparece en `/panel/leads` con su embudo (nuevo → contactado →
calificado → convertido/perdido). "Convertir en cliente" crea o reutiliza
el cliente por teléfono y deja el rastro; el pedido se crea aparte, con
decisión del equipo — ningún pedido nace solo.

---

## 4. Pago con PayPal → formulario — `/empezar` y `POST /api/public/empezar`

La web cobra con **enlaces de pago de PayPal** (uno por plan). Al terminar de pagar, el cliente
vuelve a Studio, deja sus datos de contacto (**paso 1**) y llena las características de su evento
(**paso 2**), sin pasar por WhatsApp:

```
invifty.com (planes) ──► PayPal (paga) ──► studio.invifty.com/empezar?plan=<id>   (paso 1: contacto)
                                              │  POST /api/public/empezar
                                              ▼
                                         crea cliente + pedido + formulario
                                              │
                                              ▼
                                  studio.invifty.com/f/<token>                    (paso 2: el evento)
```

### Configuración en PayPal (una vez por enlace de pago)

En cada enlace de pago, la dirección a la que se devuelve al cliente al terminar es:

| Plan en la web | Plan en Studio | Enlace de pago (web) | Dirección de retorno |
|---|---|---|---|
| `esencial` ($25) | Esencial | `Q39565674TWKA` | `https://studio.invifty.com/empezar?plan=esencial` |
| `popular` ($49) | Popular | `7CLS9XVM5SW7Q` | `https://studio.invifty.com/empezar?plan=popular` |
| `premium` ($79) | Premium | `S6Q3NJLBMEBTS` | `https://studio.invifty.com/empezar?plan=premium` |

El `plan` de la dirección es el **id de la web**; el mapeo vive en `lib/pago-paypal.ts` (`PLANES_WEB`) y
está probado en `pruebas/pago-paypal.prueba.ts`.

**«A medida» (Luxury) NO se cobra con PayPal:** es un diseño desde cero con precio «Desde» que la web cotiza
por WhatsApp, así que no tiene enlace de pago ni dirección de retorno, y `/empezar?plan=a-medida` no es válida
(muestra «No encontramos tu plan»). Sus pedidos los crea el equipo desde el panel.

### Qué crea `POST /api/public/empezar`

`{ plan, nombre, telefono, email?, tipo_evento, consentimiento: true, clave_idempotencia, web: "" }`
(mismas defensas que `/leads`: honeypot `web`, idempotencia, freno de 8 envíos / 10 min por IP).

- **Cliente**: uno por teléfono (si ya existe, el pedido se suma a su ficha; el correo solo se completa si faltaba).
- **Pedido**: `origen = 'paypal'`, `estado = 'formulario_enviado'`, `precio = 0` y una nota con el plan y los
  dólares que pagó. Studio cobra en pesos y la web en dólares: **no se mezclan**; el equipo registra el pago real.
- **Formulario**: con su token; responde `{ ok: true, token }` y la página lleva al cliente a `/f/<token>`.
- Recargar o pulsar dos veces devuelve **el mismo** formulario (clave guardada en la pestaña).

### ⚠️ El pago llega SIN VERIFICAR

PayPal devuelve al cliente a una dirección fija y la web no tiene servidor: **nadie puede comprobar** que
esa persona pagó. Quien conozca `/empezar?plan=…` podría abrirla sin pagar. Por eso:

1. El pedido nace marcado «pago por verificar» (nota del pedido, aviso `pago_paypal` en la campana y
   banner amarillo en la ficha mientras no haya pago registrado).
2. **Nada se produce hasta confirmarlo en PayPal.** Si no aparece el cobro, el pedido no se produce.
3. Para verificar de forma automática haría falta un *webhook* de PayPal (app en PayPal Developer + su clave
   secreta en las variables de Studio, nunca en la web). No está hecho todavía.

### Para desplegarlo

1. Aplicar `supabase/migrations/20261217090000_origen-paypal.sql` en Supabase (permite `origen = 'paypal'`;
   debe imprimir «✅ OK»). **Sin ella, crear el pedido falla** y el cliente ve un error genérico.
2. Configurar las tres direcciones de retorno de la tabla anterior en PayPal.
3. Probar con un pago real de $25 y comprobar que aparece el pedido en `/panel` con su banner.

## Para probar en local

```bash
curl -s http://localhost:3000/api/public/catalog | head -c 400

curl -s -X POST http://localhost:3000/api/public/leads \
  -H "Content-Type: application/json" \
  -d '{"nombre":"Prueba Web","telefono":"8092693214","tipo_evento":"boda",
       "consentimiento":true,"clave_idempotencia":"'"$(uuidgen | tr -d -)"'"}'
```
