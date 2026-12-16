# Anuncio de ofertas Invifty: estrategia, guion y pendientes

Video: `invifty-anuncio-ofertas-9x16.mp4` (1080×1920, 29 s, 30 fps, con voz). Pensado para Reels, TikTok y Stories.

## 1. Qué dice la investigación (y qué no)

Casi todo lo publicado viene de blogs de agencias y herramientas, no de las plataformas. Tómalo como punto de partida para probar, no como ley.

| Hallazgo | Fuente | Cómo se aplicó |
|---|---|---|
| Los primeros 3 s deciden el rendimiento; abrir con movimiento, texto grande o una pregunta; evitar logo al inicio | [Benly](https://benly.ai/learn/meta-ads/video-ads-guide), [Adligator](https://adligator.com/blog/short-form-video-ads-facebook-instagram) | Arranca con el titular «Tu invitación no debería ser una simple foto» sobre un teléfono en movimiento. Sin logo hasta 3,1 s |
| Estructura gancho → problema → demostración → oferta → CTA; 15–30 s | [Digital Applied](https://www.digitalapplied.com/blog/instagram-reels-ads-2026-creative-strategy-guide), [Benly Reels](https://benly.ai/learn/meta-ads/meta-ads-reels-ads-guide) | 29 s con ese orden exacto |
| Diseñar para sonido apagado: texto en el primer fotograma y subtítulos | Mismas fuentes | Titular y subtítulos sincronizados con la voz; toda la oferta está escrita en pantalla |
| TikTok: propuesta de valor en los primeros 3 s, subtítulos, CTA claro, 9:16, dentro de la zona segura | [TikTok Ads, guía oficial](https://ads.tiktok.com/help/article/creative-best-practices?lang=en) | Texto fuera de los ~250 px superiores y ~340 px inferiores, donde la interfaz tapa |
| El precio de lista tachado domina el efecto de «ancla» sobre el precio rebajado | [Estudio de Nottingham Trent](https://irep.ntu.ac.uk/id/eprint/50631/1/1749482_a2666_Shaker.pdf) (anuncios display, no video) | Cada tarjeta muestra el precio de lista tachado junto al de oferta |
| Las ofertas deben ser específicas, con fecha o cantidad | [Guía de flash sales](https://fluxnote.io/guides/flash-sale-video-ad-template-for-marketing-agencies) (sin datos citados) | **No se aplicó a propósito:** la oferta es «por tiempo indefinido», así que no hay fecha límite y no se inventó urgencia |
| Contenido tipo «creador» o grabado con celular suele superar al pulido de estudio | Varios blogs (sin datos que lo respalden) | Footage real de las invitaciones en un celular, y no renders ni stock. Debe probarse |

## 2. Guion (locución: Renata, español latinoamericano neutro)

| Tiempo | Voz | Pantalla |
|---|---|---|
| 0:00–0:03 | «Tu invitación no debería ser una simple foto.» | Titular + invitación en gris y borrosa con «✕ SOLO UNA FOTO». A los 2,9 s se activa, con color y «✓ INTERACTIVA» |
| 0:03–0:08 | «Con Invifty, tus invitados confirman con un toque, ven el mapa y guardan la fecha.» | Boda verde oliva abriéndose, formulario de confirmación, Maps/Waze (Camila & Lucas) y calendario (XV rosa), con subtítulos |
| 0:08–0:12 | «Y la envías por WhatsApp, esté donde esté cada invitado.» | Chat de WhatsApp con la vista previa y respuestas desde Madrid, Miami y Bogotá |
| 0:12–0:15 | «¿Y cuánto cuesta? Menos de lo que imaginas.» | Texto grande (reenganche a mitad del video) |
| 0:15–0:24 | «Esencial, 14 dólares. Popular, 24 dólares, con confirmaciones de asistencia. Premium, 34 dólares, con código QR de entrada.» | Tres tarjetas que entran a la vez que se nombran |
| 0:24–0:29 | «Precio de oferta. Crea la tuya en invifty.com.» | Sello «Precio de oferta» → logo → botón invifty.com |

Los precios y lo que incluye cada plan salen de `src/lib/planes.ts` (oferta US$14 / 24 / 34 frente a US$25 / 49 / 79).

## 3. Plan de pruebas (3 variantes de gancho, mismo cuerpo)

1. **Actual:** «Tu invitación no debería ser una simple foto».
2. **Precio primero:** «Invitaciones digitales desde 14 dólares».
3. **Pregunta:** «¿Todavía mandas tu invitación por foto?».

Gasto mínimo igual por variante. Se mira primero la retención de los 3 s y luego el costo por clic y por compra. Conviene probar también una versión en inglés, ya que vendes en todo el mundo.

## 4. Antes de pagar el anuncio

1. **PayPal cobra otro precio.** Según `docs/integracion-invifty-web.md`, los enlaces de pago siguen en US$25 / 49 / 79 hasta que se actualicen a mano. El anuncio promete 14 / 24 / 34. Cámbialos antes de gastar un dólar.
2. **Derechos de las fotos.** Aquí `images.unsplash.com` está bloqueado, así que el footage usa las fotos de `public/muestra`. Según `docs/analisis-comercializacion.md`, solo 9 de las 25 fotos de muestra tienen licencia verificada. Confirma las de la portada de Camila & Lucas y del chat de WhatsApp, o cámbialas por fotos propias.
3. **Pronunciación de «Invifty».** No pude escuchar el audio, solo medirlo (−15 LUFS, pico −4,5 dB). Escúchalo en `locucion-renata.mp3`. Si suena mal, se regenera con otra grafía.
4. **Un detalle de precisión:** la voz dice en general que «tus invitados confirman», pero la confirmación de asistencia empieza en Popular (Esencial no la incluye). Las tarjetas lo aclaran; si prefieres, ajusto la frase.
5. **Sin música.** Añade una pista libre de derechos desde la biblioteca de Meta o TikTok al subirlo. El audio actual lleva solo voz y efectos suaves.
6. **Aviso de oferta.** No hay fecha límite porque la oferta es indefinida. Si la limitas, se puede añadir una cuenta regresiva real.

## 5. Plantillas usadas

- **Boda verde oliva (Sofía & Daniel)**, de 2,9 s a 4,25 s: toque en «Abrir invitación» y portada con la foto. Se lee de tu base de datos; la foto de la portada (privada) se sustituyó por una **foto de muestra** del repo (`public/muestra/boda-7-ceremonia.webp`), por lo que sale otra pareja que la tuya.
- **«evento verde»** (Gran Concierto Navideño), de 4,25 s a 6,40 s: **solo el formulario de confirmación**. No aparece la portada, el lugar ni la fecha, que son de un evento real. Verificado fotograma a fotograma.
- **Camila & Lucas** (boda): gancho en gris (0–2,9 s) y mapa Maps/Waze (6,4–7,1 s).
- **XV rosa (Mis XV Camila)**, de 7,1 s a 8,3 s: calendario «Agregar al calendario». Las fotos de la galería son **fotos de muestra** de quinceañera del repo.
- Vista previa de WhatsApp: portada de Sofía & Daniel.
- **Aviso de licencias:** las fotos de `public/muestra` no están todas verificadas (solo 9 de 25 según `docs/analisis-comercializacion.md`). Antes de pagar la campaña, cambia las fotos por las reales o por unas con licencia comprobada.

## 6. Cómo regenerarlo

`fuente/index.html` es la escena (se renderiza fotograma a fotograma con `render.cjs`), `grabar.cjs` y `grabar-verde.cjs`, `capturar.cjs`, `capturar2.cjs` y `welcome.cjs` graban el footage de las plantillas (las dos de base de datos se rellenan con fotos de muestra antes de grabar), y la voz está en `locucion-renata.mp3`.

## 7. Versión en pesos dominicanos

`invifty-anuncio-ofertas-pesos-dominicanos-9x16.mp4` (30,5 s): igual que el video de ofertas, pero con los precios en RD$ (Esencial RD$690 en vez de RD$1,200; Popular RD$1,190 en vez de RD$2,500; Premium RD$1,690 en vez de RD$4,000, según `src/lib/planes.ts`). La voz dice «seiscientos noventa pesos», «mil ciento noventa pesos» y «mil seiscientos noventa pesos». La primera parte de la voz es la misma toma; la segunda (desde «¿Y cuánto cuesta?») se grabó de nuevo (≈134 créditos de ElevenLabs). Sin música de fondo. Fuente en `fuente-pesos/`.
