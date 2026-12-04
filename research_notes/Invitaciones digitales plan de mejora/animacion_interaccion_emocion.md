# Animación, interacción y diseño emocional en invitaciones digitales web (estado a diciembre de 2026)

> Nota de método. En esta sesión la herramienta de lectura de páginas (WebFetch) estuvo bloqueada para casi todos los dominios (web.dev, awwwards.com, 21st.dev, frontendmasters.com, entre otros); solo se pudo abrir GitHub. Por eso la mayoría de los "Cited Findings" proceden de resúmenes de búsqueda de la fuente enlazada, no de la lectura íntegra de la página. Todo lo que es conocimiento de oficio no verificado en fuente durante la sesión está en "Inferences" y marcado como tal. Los tamaños de librería marcados con "≈ memoria" deben comprobarse en bundlephobia antes de publicarse.

---

## 1. Experiencias de apertura (sobre con lacre, puerta/cortina, rascar, "toca para abrir" con nombre, vídeo intro, libro, tarjeta desplegable, flip 3D)

### Takeaway
El patrón dominante en el mercado es una portada a pantalla completa con el nombre del invitado y un botón "Abrir invitación" (a menudo sobre con solapa 3D), y ese toque es técnicamente imprescindible porque es el gesto que desbloquea música y vídeo. No hay datos cuantitativos sobre cuál apertura "gusta más"; lo que sí está documentado es cómo se construye cada una y qué cuesta.

### Cited Findings
- Sobre con solapa en CSS puro: el cuerpo del sobre se dibuja con un `div` de ancho/alto cero y bordes transparentes (triángulos CSS) y la solapa se abate con `transform: rotateX(...)`; el ejemplo lo orquesta con Framer Motion, pero la técnica es portable a CSS/GSAP — [DEV: Make a slide-open envelope](https://dev.to/superoverflow/make-a-slide-open-envelope-oem)
- Existe un componente React + Tailwind específico para invitaciones, "Le Invite – Scroll to Unwrap": con el scroll se desata una cinta de seda, se abre un sobre de papel texturizado y aparece una hoja de vellum impresa — [21st.dev: Envelope Scroll to Open with Ribbon](https://21st.dev/@cathedral/components/le-invite-scroll-to-unwrap)
- Framer vende/ofrece un componente "Envelope Reveal" en su marketplace (apertura de sobre como componente reutilizable) — [Framer Marketplace](https://www.framer.com/marketplace/components/envelope-reveal/)
- Tutorial de sobre que se abre ligado al scroll (efectos de scroll de Divi), útil como referencia de coreografía solapa → carta que sube — [Elegant Themes](https://www.elegantthemes.com/blog/divi-resources/how-to-create-an-envelope-animation-with-divis-scroll-effects)
- Un producto indonesio de "undangan digital" (Paperlove) describe su fórmula: portada con animación de sobre, línea de tiempo de la historia que avanza con el scroll, galería con parallax, RSVP y libro de visitas digital — [Peerlist: Paperlove](https://peerlist.io/aadji505/project/paperlove---undangan-pernikahan-digital)
- La plantilla open source más popular de invitación indonesia (821 estrellas, 507 forks, licencia MIT) personaliza el nombre del invitado con un parámetro de URL (`?to=Nombre`), usa AOS 2.3.4 para reveals, Canvas Confetti 1.9.3, Bootstrap 5.3.8 y JS vanilla, y tiene comentarios/deseos contra un backend — [GitHub dewanakl/undangan](https://github.com/dewanakl/undangan); demo: [ulems.my.id/?to=…](https://ulems.my.id/?to=Teman%20teman%20semua)
- Rascar para revelar: se pinta una capa en `<canvas>` y se "borra" dibujando con `globalCompositeOperation = "destination-out"`; el tutorial usa arcos de 20 px siguiendo el dedo — [Tuts+: scratch card en JS vanilla](https://webdesign.tutsplus.com/how-to-create-a-scratch-card-effect-in-vanilla-javascript--cms-108922t); referencia del modo de composición — [MDN globalCompositeOperation](https://developer.mozilla.org/docs/Web/API/CanvasRenderingContext2D/globalCompositeOperation)
- Libro/pasar página: StPageFlip (paquete npm `page-flip`) es una librería sin dependencias con páginas "soft" y "hard", eventos `flip`/`changeOrientation` y wrapper React (`react-pageflip`) — [GitHub Nodlik/StPageFlip](https://github.com/Nodlik/StPageFlip), [demo](https://nodlik.github.io/StPageFlip)
- Vídeo con transparencia (p. ej. lacre que se rompe, cortina, humo dorado sobre el HTML): Safari usa HEVC con alfa (desde iOS 13/macOS Catalina) y Chrome usa VP9/WebM con alfa; Safari reproduce VP9 pero no su canal alfa, así que la fuente HEVC debe ir primero o se verá fondo negro — [Jake Archibald, 2024](https://jakearchibald.com/2024/video-with-transparency/), [Chrome blog](https://developer.chrome.com/blog/alpha-transparency-in-chrome-video/), [Apple WWDC19](https://developer.apple.com/videos/play/wwdc2019/506/)
- Alternativa "stacked alpha": un único vídeo normal (AV1/H.264) con el color arriba y la máscara alfa abajo, recompuesto con WebGL; el autor lo presenta como el formato ideal por tamaño — [npm stacked-alpha-video](https://npmjs.com/package/stacked-alpha-video)
- Una fuente de agosto de 2026 afirma que WebM con transparencia "llega a Safari" (beta de Safari 27), pero es una sola fuente sin confirmar — [Rotato](https://rotato.app/blog/transparent-videos-for-the-web)
- En iOS con Modo de bajo consumo, el autoplay de vídeo (incluso silenciado) se desactiva para ahorrar batería y WebKit muestra el botón de play; el usuario puede iniciarlo con un toque — [WebKit Bugzilla 216887](https://bugs.webkit.org/show_bug.cgi?id=216887), [foro Webflow](https://discourse.webflow.com/t/autoplay-video-not-playing-on-low-power-mode/215057)
- Desde el 30 de abril de 2025 GSAP es gratuito con todos los plugins antes de pago (MorphSVG, SplitText, DrawSVG…), también para uso comercial — [Webflow blog](https://webflow.com/blog/gsap-becomes-free), [ayuda de Webflow](https://help.webflow.com/hc/en-us/articles/40538857574419-Use-GSAP-in-Webflow)

### Inferences
(Conocimiento de oficio; no verificado en fuente durante esta sesión.)
- Catálogo de aperturas, técnica recomendada y coste:

| Apertura | Cómo se construye | Coste / riesgo |
|---|---|---|
| "Toca para abrir" con nombre del invitado | Capa `position: fixed` + `?to=`/slug por invitado; al tocar: `audio.play()`, `video.play()`, animación de salida (opacity/translate/clip-path) y desbloqueo del scroll | Mínimo. Es la base obligatoria: da el gesto de usuario para audio/vídeo |
| Sobre con solapa y lacre | Contenedor con `perspective: 1000–1500px`; solapa con `transform-origin: top` y `rotateX(0→180deg)`, `backface-visibility: hidden` con cara interior distinta; carta que sube con `translateY`; lacre en PNG/WebP o SVG que se parte en dos mitades (`translate`+`rotate`) o se desvanece con `scale` | Bajo (solo transform/opacity, compositor). Cuidar el `z-index` de la solapa a mitad del giro (cambiarlo al 50 %) |
| Puerta / portón / cortina | Dos mitades de imagen: puertas con `rotateY` y `transform-origin` en los bordes exteriores + `perspective`; cortinas con `scaleX`/`translateX` y `transform-origin` lateral; alternativa: `clip-path: inset()` animado sobre una única imagen | Bajo. Las imágenes grandes deben ir en WebP/AVIF y con tamaño de capa ≤ pantalla ×2 |
| Rascar para revelar (fecha, nombre) | Canvas con textura dorada/plateada, `destination-out`, `pointermove` + `touch-action: none`; muestrear píxeles transparentes cada ~300 ms y auto-completar al 50–60 % | Bajo-medio. Limitar DPR a 2; dar botón alternativo "revelar" (accesibilidad) |
| Vídeo intro | `<video playsinline muted preload="metadata" poster>` iniciado por el toque; si lleva audio propio, quitar `muted` dentro del mismo handler | Peso (1–3 MB). Riesgo de autoplay bloqueado si no nace de un gesto |
| Libro / pasar página | StPageFlip (canvas o HTML) o hojas con `rotateY` y `transform-origin: left` | Medio; en móvil vertical solo cabe 1 página, pierde encanto |
| Tarjeta desplegable (tríptico, gatefold) | Paneles anidados con `transform-style: preserve-3d` y `rotateY/rotateX` encadenados con retardo | Bajo-medio; `preserve-3d` se rompe si un ancestro tiene `overflow: hidden`, `filter` u `opacity < 1` |
| Flip 3D de tarjeta | Dos caras con `backface-visibility: hidden`, contenedor `rotateY(180deg)` | Mínimo |
| Lottie/Rive (sello que se rompe, flores que brotan) | dotLottie o Rive con máquina de estados disparada por el toque | Runtime adicional (ver sección 6) |

- El sobre y el botón "Abrir invitación" con nombre son el estándar de facto en plantillas indonesias y latinoamericanas vistas en la búsqueda; la diferenciación real está en la calidad de la coreografía (sombras que cambian con el giro, papel con grosor, sonido de papel/lacre, háptica con `navigator.vibrate` en Android), no en el concepto.
- La apertura debe durar 1,5–3 s, ser interrumpible y no repetirse en visitas posteriores (o abreviarse): la segunda vez el invitado vuelve por la dirección o el RSVP.
- En un iframe con sandbox, el toque debe ocurrir dentro del iframe (ver sección 8), o el audio no arrancará.

### Gaps
- No encontré ninguna encuesta o dato de uso que compare la popularidad o preferencia entre tipos de apertura (sobre vs. puerta vs. rascar). "Más usadas y queridas" queda sin evidencia cuantitativa.
- Varias fichas de proveedores en bodas.net describen "animación de apertura de sobre, música de fondo, cuenta atrás y mapas", pero no pude abrir las fichas para atribuirlo a un proveedor concreto ([ejemplo de ficha](https://www.bodas.net/invitaciones-de-boda/webform-y-wedding--e297483)).
- No pude abrir el componente de 21st.dev para ver su implementación exacta (dependencias, licencia).

---

## 2. Narrativa con scroll (parallax, reveals, sticky, texto, trazado SVG, máscaras, galerías horizontales, scroll-driven animations y View Transitions)

### Takeaway
A finales de 2026 las animaciones dirigidas por scroll en CSS puro (`animation-timeline: scroll()/view()`) ya son Baseline "Newly available" (Chrome, Safari 26 y Firefox 159), lo que permite parallax y reveals sin JavaScript y fuera del hilo principal; aun así hay que envolverlas en `@supports` porque los iPhone que no han actualizado a iOS 26 no las tienen. Las View Transitions de mismo documento son Baseline desde octubre de 2025.

### Cited Findings
- Firefox 159 activa por defecto las scroll-driven animations y, con ello, la característica pasa a Baseline Newly available (resumen de plataforma de octubre de 2026) — [web.dev: New to the web platform in October 2026](https://web.dev/blog/web-platform-10-2026); intención de lanzamiento de Mozilla — [dev-platform](https://groups.google.com/a/mozilla.org/g/dev-platform/c/uLZPrpA5Ic0)
- Safari las soporta desde Safari 26 (guía oficial de WebKit con ejemplos solo-CSS) — [WebKit: A guide to Scroll-driven Animations with just CSS](https://www.webkit.org/blog/17101/a-guide-to-scroll-driven-animations-with-just-css/)
- Tablas de soporte — [caniuse: animation-timeline: scroll()](https://caniuse.com/mdn-css_properties_animation-timeline_scroll), [caniuse: scroll-driven animations](https://caniuse.com/wf-scroll-driven-animations)
- Guías de principios de 2026 aún marcaban Firefox como "tras flag" y recomendaban `@supports` con fallback sin animación — [guía modern CSS](https://camoa.github.io/dev-guides/css/modern-css/scroll-driven-animations)
- Scroll-triggered animations (animación temporal que se dispara al cruzar un punto del scroll, con `animation-trigger` y "timeline trigger"): anunciadas el 12-12-2025 para Chrome 145; el demo oficial usa IntersectionObserver como fallback — [Chrome blog](https://developer.chrome.com/blog/scroll-triggered-animations)
- View Transitions de mismo documento: Baseline Newly available desde octubre de 2025 con Firefox 144 (incluye `view-transition-name`, `view-transition-class`, `:active-view-transition`); Firefox 144 no trae "view transition types" — [web.dev, 16-10-2025](https://web.dev/blog/same-document-view-transitions-are-now-baseline-newly-available)
- View Transitions entre documentos: caniuse sigue mostrando Firefox como soporte parcial (versiones 144–161) — [caniuse cross-document](https://caniuse.com/cross-document-view-transitions); novedades 2025 — [Chrome blog](https://developer.chrome.com/blog/view-transitions-in-2025)
- Trazado SVG "que se dibuja" (monograma, firma, caligrafía): técnica `stroke-dasharray`/`stroke-dashoffset` — [Jake Archibald: Animated line drawing in SVG](https://jakearchibald.com/2013/animated-line-drawing-svg/); el atributo `pathLength` normaliza la longitud y evita medir cada trazo — [Stefan Judis](https://www.stefanjudis.com/blog/pathlength-makes-makes-svg-path-animations-easier-to-manage); tutorial de firma — [Tuts+](https://webdesign.tutsplus.com/sign-on-the-dotted-line-animating-your-own-svg-signature--cms-23846t)
- Para caligrafía con trazo de grosor variable, la técnica del dashoffset funciona mejor cuando el grosor es uniforme; CSS-Tricks ("Animate Calligraphy with SVG") cubre el caso y menciona el plugin DrawSVG de GSAP como alternativa — [CSS-Tricks (autor ccprog)](https://css-tricks.com/author/ccprog/)
- Tutoriales Codrops recientes aplicables: tipografía cinética coreografiada con scroll (GSAP) — [Codrops](https://tympanus.net/codrops/?p=125579); transiciones con máscaras SVG al hacer scroll, cuatro patrones con GSAP + ScrollTrigger — [reseña en Abduzeedo](https://abduzeedo.com/node/89096); desglose de animaciones de un portfolio premiado — [Codrops: Eduard Bodak](https://tympanus.net/codrops/?p=96161)
- Lenis (smooth scroll) envuelve el scroll nativo, por lo que `position: sticky` y los anclajes siguen funcionando; limitaciones: no soporta `scroll-snap` nativo (hay plugin) y no suaviza el scroll sobre iframes — [README de Lenis](https://raw.githubusercontent.com/darkroomengineering/lenis/main/README.md)
- Duración: NN/g sitúa la mayoría de animaciones de interfaz en 100–500 ms, buscando la más corta que no resulte brusca; las demasiado largas son un error más frecuente que las demasiado cortas — [NN/g: Animation duration](https://nngroup.com/articles/animation-duration)

### Inferences
(Conocimiento de oficio; no verificado en fuente durante esta sesión.)
- Recetas CSS nativas (compositor, 0 KB de JS):
  - Reveal al entrar: `@keyframes in { from { opacity: 0; translate: 0 24px } }` + `animation: in linear both; animation-timeline: view(); animation-range: entry 0% entry 60%`.
  - Parallax de capas: misma idea con `translate` de distinta amplitud por capa y `animation-timeline: scroll(root)` o `view()`.
  - Barra/hilo de progreso o línea SVG que se dibuja con el scroll: `stroke-dashoffset` animado con `animation-timeline: scroll()`.
  - Fallback: `@supports not (animation-timeline: view())` → IntersectionObserver que añade una clase (`.is-visible`) y transición CSS normal.
- Chrome/Edge soportan scroll-driven animations desde la versión 115 (2023) (dato de memoria; verificar en caniuse). Como todos los navegadores de iOS, incluidos los in-app, usan el WebKit del sistema, el soporte en iPhone depende de la versión de iOS: los dispositivos que se quedan en iOS 18 o anterior no lo tendrán nunca. De ahí la necesidad del fallback.
- Secciones `position: sticky` con contenido que cambia (p. ej. "nuestra historia" con foto fija y textos que pasan) son la forma más barata de "scrollytelling"; el pinning de GSAP ScrollTrigger hace lo mismo con más control, pero añade JS y puede dar saltos en in-app browsers cuando la barra de direcciones cambia el alto del viewport: usar `svh/dvh` e `ignoreMobileResize`.
- Evitar "scroll-jacking" y smooth scroll por JS en invitaciones móviles: en gama media compite con el hilo principal; el scroll nativo táctil ya es suave. Lenis aporta sobre todo en escritorio, y no actúa dentro de iframes.
- Reveal de texto por líneas/palabras: SplitText (GSAP, ahora gratis) o dividir en `<span>` en build; animar `translateY` + `opacity` con máscara `overflow: hidden` por línea. Limitar a titulares.
- Máscaras de imagen: `clip-path: inset()/circle()/polygon()` animado (barato) o `mask-image` con gradiente/SVG (más caro en Safari). Formas de arco o óvalo para fotos encajan con el lenguaje de boda.
- Galería horizontal: `scroll-snap-type: x mandatory` nativo + `overflow-x: auto` es más fiable en táctil que convertir scroll vertical en horizontal.
- View Transitions (`document.startViewTransition`) sirven para lightbox de galería (miniatura → foto grande con `view-transition-name`) y para el paso portada → contenido, con degradación automática si no hay soporte.

### Gaps
- No pude confirmar la fecha exacta de lanzamiento de Firefox 159 ni si `animation-trigger` llegó efectivamente a estable en Chrome 145 (las fuentes halladas hablan en futuro).
- No hallé una tabla de soporte de scroll-driven animations específica para WebViews de Android/in-app browsers; por diseño siguen a Chromium, pero no está verificado.

---

## 3. Efectos ambientales (pétalos, confeti, nieve, destellos, luciérnagas, polvo dorado, gradientes, foil, light leaks, grano, bokeh)

### Takeaway
Los efectos ambientales son lo que más rápido quita la sensación de "plano", pero también lo que más fácil hunde los fps en gama media; la regla es pocas partículas, solo `transform`/`opacity` o un único canvas con DPR limitado, y pausar todo lo que no está en pantalla. No encontré benchmarks independientes en dispositivos de gama media; las cifras de tamaño proceden de los propios proveedores.

### Cited Findings
- tsParticles es modular: recomiendan empezar por el bundle "slim" y existe un bundle específico de confeti — [tsParticles Bundle Guide](https://particles.js.org/guide/bundles); el bundle slim ronda 138 kB minificado / 38,6 kB gzip — [depscope @tsparticles/slim](https://depscope.dev/pkg/npm/@tsparticles/slim)
- canvas-confetti tiene licencia ISC (no MIT) — [npm-compare](https://npm-compare.com/canvas-confetti,confetti-js,react-confetti,vue-confetti)
- Lottie vs Rive en tamaño de archivo: Rive afirma archivos 10–15 veces menores que Lottie JSON (ejemplo 240 KB → 16 KB) — [Rive blog](https://rive.app/blog/rive-as-a-lottie-alternative); LottieFiles afirma que dotLottie (ZIP del JSON) es hasta 10 veces menor que el JSON y que su runtime usa el motor ThorVG — [LottieFiles dotLottie](https://lottiefiles.com/dotlottie). Ambas son cifras de parte interesada.
- Caso contrario: Dub migró de Rive a Lottie porque, al crecer la complejidad, los archivos exportados de Rive aumentaban mucho — [caso de LottieFiles](https://lottiefiles.com/fr/case-studies/dub)
- Un Lottie JSON de 46,2 KB frente a un GIF equivalente de 164,5 KB — [Callstack](https://callstack.com/blog/lottie-vs-rive-optimizing-mobile-app-animation)
- Para superponer efectos pre-renderizados (humo, brillos, pétalos realistas) se necesita vídeo con alfa en dos formatos (HEVC alfa + WebM VP9 alfa) o "stacked alpha" — [Jake Archibald](https://jakearchibald.com/2024/video-with-transparency/)
- El Modo de bajo consumo de iOS impide el autoplay de vídeos decorativos — [WebKit Bugzilla 216887](https://bugs.webkit.org/show_bug.cgi?id=216887)

### Inferences
(Conocimiento de oficio; no verificado en fuente durante esta sesión.)
- Elección de tecnología por efecto:

| Efecto | Mejor opción | Notas de rendimiento |
|---|---|---|
| Pétalos / hojas / nieve cayendo | 8–20 elementos DOM (`<img>` WebP o SVG) con `@keyframes` de `translate3d` + `rotate` y duraciones/retardos aleatorios vía variables CSS; o un canvas 2D con sprites | DOM: cero JS y en compositor, pero cada elemento es una capa: no pasar de ~20. Canvas: escala a 50–150 sprites; limitar `devicePixelRatio` a 1,5–2 |
| Polvo dorado / destellos / luciérnagas | Canvas 2D con 30–60 partículas, `globalCompositeOperation: "lighter"`, sprites pre-renderizados en un canvas offscreen (no `shadowBlur` por frame) | `shadowBlur` y gradientes radiales por frame son caros; pre-dibujar el sprite |
| Confeti puntual (RSVP, apertura) | canvas-confetti (ráfaga que termina sola) | Coste solo durante 2–3 s; opción `useWorker` y `disableForReducedMotion` |
| Bokeh / light leaks | 3–5 `div` con `radial-gradient` y `mix-blend-mode: screen`, animando solo `transform`/`opacity` muy lento (15–30 s) | Evitar `filter: blur()` animado y `backdrop-filter`: disparan repintados grandes en gama media |
| Gradiente animado de fondo | Animar `transform` de una capa de gradiente sobredimensionada, o `@property` con colores registrados | Animar `background-position` repinta toda el área |
| Foil / shimmer en texto | `background: linear-gradient(...)` + `background-clip: text` + `color: transparent`, animando `background-position`; reflejo que barre una vez al entrar | Repinta, pero solo el área del texto: aceptable en titulares. No dejarlo en bucle infinito en muchos elementos |
| Grano de papel / textura | PNG/WebP de ruido pequeño en mosaico (128–256 px) con `opacity` baja y `mix-blend-mode: multiply/overlay`, estático; o SVG `feTurbulence` rasterizado una vez | Animar el grano (steps) cuesta batería; si se quiere, mover la capa con `transform` en `steps(4)` |
| Florales que flotan/respiran | SVG/WebP en capas con `rotate`/`scale` ±2–3° en bucle lento y `transform-origin` en el tallo | Muy barato y muy efectivo contra lo "plano" |
| Ilustración animada compleja (pareja, flores que brotan) | dotLottie o Rive; como alternativa sin runtime, vídeo/animación WebP/AVIF | Runtime extra; cargar en diferido tras la apertura |

- Reglas para sostener 60 fps en gama media: animar solo `transform` y `opacity`; un único bucle `requestAnimationFrame` compartido; pausar con IntersectionObserver y `document.visibilitychange`; reducir partículas según `navigator.hardwareConcurrency`/`deviceMemory` (solo Chromium) o tras medir el tiempo de frame en el primer segundo; `will-change` solo durante la animación; no más de una capa ambiental activa por pantalla; apagar todo con `prefers-reduced-motion`.
- La profundidad percibida (capas con sombra, parallax leve, papel con relieve, florales que sobresalen del marco) aporta más contra lo "plano" que añadir más partículas.
- Parallax por giroscopio (`deviceorientation`) da un efecto "tarjeta física" muy vistoso, pero en iOS exige `DeviceOrientationEvent.requestPermission()` tras un gesto y en iframes requiere permisos explícitos; tratarlo como mejora opcional.

### Gaps
- No encontré benchmarks independientes (fps/consumo) de tsParticles, canvas-confetti, Lottie o Rive en Android de gama media; hay que medir en dispositivos reales.
- No hallé el tamaño gzip verificado de canvas-confetti (el dato de 92,3 kB de npm-compare parece ser tamaño desempaquetado).

---

## 4. Microinteracciones (cuenta regresiva flip, celebración del RSVP, botón de música, corazones, deseos en vivo, lightbox, pin del mapa)

### Takeaway
Las microinteracciones con más retorno emocional son las que responden a un acto del invitado (confirmar, dejar un deseo, tocar): ahí debe estar el "pico" de la experiencia, con respuesta en 100–500 ms. Casi todas se resuelven con CSS y unas pocas líneas de JS; solo el confeti justifica una librería.

### Cited Findings
- La plantilla de referencia indonesia integra Canvas Confetti y un sistema de comentarios/deseos con backend propio, además de GIFs opcionales (API de Tenor) — [GitHub dewanakl/undangan](https://github.com/dewanakl/undangan)
- Duraciones recomendadas: 100–500 ms para la mayoría de animaciones de interfaz; feedback simple (un interruptor) en torno a 100 ms — [NN/g: Animation duration](https://nngroup.com/articles/animation-duration)
- Reservar la animación llamativa para momentos significativos (onboarding, descubrimiento) y mantener rápidas las acciones rutinarias — [Lordicon blog](https://lordicon.com/blog/from-delight-to-annoyance-when-too-much-animation-hurts-ux) (fuente secundaria)
- Las View Transitions de mismo documento (Baseline desde oct. 2025) permiten transiciones de elemento compartido, aplicables a miniatura → lightbox — [web.dev](https://web.dev/blog/same-document-view-transitions-are-now-baseline-newly-available)
- La regla pico-final: la valoración retrospectiva de una experiencia se aproxima a la media de su momento más intenso y su final; la duración apenas cuenta (Fredrickson y Kahneman, 1993) — [UX Tigers (Jakob Nielsen)](https://www.uxtigers.com/post/peak-end-rule)

### Inferences
(Conocimiento de oficio; no verificado en fuente durante esta sesión.)
- Cuenta regresiva tipo flip clock: cada dígito con dos mitades (`overflow: hidden`) y una solapa que gira con `rotateX(-90deg)` y `transform-origin: bottom/top` + `perspective`; actualizar solo el dígito que cambia; usar `font-variant-numeric: tabular-nums` para evitar saltos (CLS). Alternativas más ligeras: "odómetro" (columna de dígitos con `translateY`) o cross-fade. El día del evento, cambiar a un estado especial ("¡Es hoy!").
- RSVP: respuesta optimista inmediata (botón → check con trazo SVG que se dibuja), ráfaga de canvas-confetti con los colores de la paleta, mensaje personalizado ("¡Te esperamos, María!") y, a continuación, la acción útil siguiente (añadir al calendario, cómo llegar). Para "no podré asistir", una respuesta cálida sin confeti.
- Botón de música: flotante, siempre visible, con ecualizador de 3–4 barras animadas con `scaleY` (CSS) o vinilo girando; estado claro reproducir/pausa; `aria-pressed` y etiqueta accesible.
- Corazones al tocar: en `pointerdown` crear un `<span>` en la posición del dedo con `@keyframes` (sube, escala, se desvanece) y eliminarlo en `animationend`; limitar a 10–15 simultáneos.
- Deseos en vivo: suscripción en tiempo real (p. ej. Supabase Realtime) o sondeo cada 15–30 s; cada tarjeta nueva entra con `translateY` + `opacity`; marquee/carrusel automático de deseos; moderación antes de publicar.
- Lightbox: `<dialog>` nativo + View Transition; gestos de deslizar con scroll-snap; pellizcar para ampliar es opcional (PhotoSwipe si se necesita).
- Pin del mapa: imagen estática del mapa (no incrustar Google Maps al cargar: pesa cientos de KB) con pin SVG que cae con rebote y onda de pulso; al tocar, abrir Google Maps/Waze con enlace profundo.
- Háptica: `navigator.vibrate(10–20)` al romper el lacre o confirmar (solo Android; iOS no lo soporta en web).

### Gaps
- No encontré estudios que midan el efecto de microinteracciones concretas (confeti tras RSVP, cuenta regresiva) sobre tasa de confirmación o satisfacción en invitaciones.

---

## 5. Sonido y vídeo (autoplay en iOS/Android e in-app browsers, música tras gesto, códecs, WebP/AVIF animado vs vídeo vs Lottie vs Rive)

### Takeaway
El audio nunca debe depender del autoplay: se inicia de forma síncrona dentro del toque "Abrir invitación", que es la única vía fiable en Safari, Chrome y WebViews. El vídeo silenciado con `playsinline` suele auto-reproducirse, salvo en Modo de bajo consumo de iOS, por lo que siempre hace falta póster y arranque por toque como respaldo.

### Cited Findings
- Chrome: el autoplay silenciado siempre está permitido; con sonido solo si el usuario ha interactuado con el dominio (clic/toque) o, en escritorio, si supera el umbral del Media Engagement Index — [Chrome: Autoplay policy](https://developer.chrome.com/blog/autoplay), [Chromium autoplay](https://www.chromium.org/audio-video/autoplay)
- Chrome: el permiso de autoplay puede delegarse a iframes de otro origen con la permissions policy `autoplay` (`allow="autoplay"`); en iframes del mismo origen está permitido por defecto; sin delegación, los iframes incrustados solo pueden reproducir en silencio — [Chrome: Autoplay policy](https://developer.chrome.com/blog/autoplay), [Chromium autoplay](https://www.chromium.org/audio-video/autoplay)
- La política de autoplay también rige Web Audio (`AudioContext`) desde Chrome 71 — [Chrome: Autoplay policy](https://developer.chrome.com/blog/autoplay)
- iOS/Safari exige un gesto del usuario para reproducir medios con sonido; el vídeo en línea silenciado quedó permitido con las políticas de vídeo de iOS 10 — [WebKit: New video policies for iOS](https://webkit.org/blog/6784/new-video-policies-for-ios/)
- En WKWebView (base de los navegadores in-app de iOS) la app anfitriona decide con `mediaTypesRequiringUserActionForPlayback`; hay reportes de que ese ajuste dejó de funcionar tras iOS 16.3.1 y de que el audio solo suena si se llama a `AudioContext.resume()` en una interacción del usuario — [Apple Developer Forums](https://developer.apple.com/forums/thread/728463), [WebKit bug 240646](https://bugs.webkit.org/show_bug.cgi?id=240646)
- En WebViews con restricciones propias (p. ej. el navegador de WeChat) las restricciones de autoplay pueden no levantarse ni siquiera tras una interacción previa; se recomienda arranque explícito por el usuario — [Agora docs: Browser autoplay](https://docs.agora.io/en/realtime-media/rtc/build/optimize-and-operate/autoplay)
- iOS en Modo de bajo consumo desactiva el autoplay de vídeo aunque esté silenciado; WebKit muestra el botón de play para que el usuario lo inicie. Hay reportes contradictorios de que `muted` + `playsinline` lo eviten — [WebKit Bugzilla 216887](https://bugs.webkit.org/show_bug.cgi?id=216887), [foro Webflow](https://discourse.webflow.com/t/autoplay-video-not-playing-on-low-power-mode/215057), [foro Bricks](https://forum.bricksbuilder.io/t/autoplay-video-not-playing-on-mobile-doesnt-work/20203)
- Vídeo con alfa: HEVC con alfa para Safari (listado primero) + WebM VP9 con alfa para Chrome/Firefox; o "stacked alpha" con AV1 — [Jake Archibald](https://jakearchibald.com/2024/video-with-transparency/), [npm stacked-alpha-video](https://npmjs.com/package/stacked-alpha-video)
- Tamaños de animación vectorial: ver cifras de Rive, dotLottie y Callstack en la sección 3 — [Rive](https://rive.app/blog/rive-as-a-lottie-alternative), [LottieFiles](https://lottiefiles.com/dotlottie), [Callstack](https://callstack.com/blog/lottie-vs-rive-optimizing-mobile-app-animation)

### Inferences
(Conocimiento de oficio; no verificado en fuente durante esta sesión.)
- Patrón recomendado de música:
  1. `<audio preload="none" loop>` (o `preload="metadata"`); no descargar el archivo antes del toque si la red es lenta, o precargar solo cuando la portada ya está pintada.
  2. En el handler del toque "Abrir": llamar a `audio.play()` de forma síncrona (sin `await` previo de otra cosa), con volumen 0 y fundido de entrada de 1–2 s; capturar la promesa rechazada y, si falla, dejar el botón de música en estado "silencio" visible.
  3. Botón flotante de música siempre accesible; pausar en `visibilitychange` (al salir de la pestaña/app) y reanudar al volver solo si el usuario no la pausó.
  4. Recordar la preferencia (si hay almacenamiento disponible; en iframe con sandbox no lo hay).
  5. Opcional: Media Session API para mostrar título/carátula en la pantalla de bloqueo.
- El interruptor físico de silencio del iPhone silencia Web Audio pero no un `<audio>` HTML; para música de fondo usar `<audio>`, y Web Audio solo para efectos cortos.
- Formato de audio: MP3 o AAC (M4A) a 96–128 kbps, estéreo; un tema de 2–3 min pesa 1,5–3 MB; para datos móviles, recortar a un bucle de 60–90 s (~1 MB). Opus/WebM ahorra, pero MP3/AAC es lo universal.
- Vídeo de portada: MP4 H.264 (perfil main/high, `yuv420p`, `-movflags +faststart`), 720×1280 como máximo, 1–2 Mbps, 6–12 s en bucle, sin pista de audio (algunos navegadores tratan como "con sonido" un vídeo con pista aunque esté en silencio), con `poster` en WebP/AVIF, atributos `muted playsinline loop autoplay preload="metadata"`. Añadir fuente AV1/WebM como mejora, pero el decodificado AV1 por software calienta la gama media: H.264 sigue siendo el respaldo seguro.
- WebP/AVIF animado frente a vídeo: los animados no necesitan gesto ni `playsinline`, admiten alfa y funcionan como `<img>`, pero decodifican en CPU y pesan más que un vídeo para clips largos; adecuados para bucles cortos y pequeños (stickers, destellos, florales). GIF debe evitarse.
- Lottie/dotLottie: bueno para ilustración vectorial animada exportada desde After Effects; Rive: mejor cuando hay interactividad/estados (botón de sello, personaje que reacciona). Ambos añaden runtime; para una invitación con 1–2 animaciones decorativas suele compensar más un WebP animado o un vídeo con alfa.
- En iframe incrustado: declarar `allow="autoplay; fullscreen"` en el iframe y mantener el toque de apertura dentro del iframe.

### Gaps
- No encontré documentación oficial ni pruebas publicadas sobre el comportamiento concreto de autoplay en los navegadores in-app de WhatsApp, Instagram y Facebook (ni si WhatsApp abre los enlaces en WebView propio, Custom Tabs o SFSafariViewController en cada plataforma en 2026). Requiere prueba en dispositivos reales.
- No obtuve fuente sobre el comportamiento de Chrome Android con Ahorro de datos respecto al autoplay silenciado.
- La compatibilidad de WebM con alfa en Safari 27 es una afirmación de una sola fuente sin confirmar.

---

## 6. Librerías: trade-offs, licencias y tamaños (2026)

### Takeaway
GSAP es gratuito con todos sus plugins desde abril de 2025 (licencia propietaria "no charge", no open source), lo que lo convierte en la opción más completa para coreografías; Motion es la opción ligera y MIT para React, y CSS nativo cubre ya la mayor parte de reveals y parallax sin peso. Para archivos HTML sueltos dentro de un iframe, cada KB de librería se paga por invitación, así que conviene CSS + JS vanilla y, como mucho, una librería puntual.

### Cited Findings
- GSAP: 100 % gratuito incluyendo los plugins antes de pago (SplitText, MorphSVG, etc.), también en proyectos comerciales, bajo la licencia estándar "no charge"; anunciado por Webflow y vigente desde el 30-04-2025 — [Webflow blog](https://webflow.com/blog/gsap-becomes-free), [licencia estándar GSAP](https://gsap.com/community/standard-license/), [ayuda de Webflow](https://help.webflow.com/hc/en-us/articles/40538857574419-Use-GSAP-in-Webflow)
- La licencia de GSAP es propietaria: la propiedad intelectual es de Webflow; un hilo del foro de Webflow cita una cláusula que exige permiso escrito para usar GSAP en herramientas que permitan a usuarios crear animaciones visuales sin código (potencialmente competidoras). No se confirmó la redacción vigente — [licencia estándar GSAP](https://gsap.com/community/standard-license/), [foro Webflow](https://discourse.webflow.com/t/webflow-makes-gsap-100-free/319967)
- Tamaños según la documentación de Motion (parte interesada): `animate()` mini 2,6 kB; `animate()` completo 17 kB; núcleo GSAP 23,5 kB; la página comparativa oficial da 3,12 kB (Motion mínimo) frente a 27,29 kB (GSAP) — [Motion: GSAP vs Motion](https://motion.dev/docs/gsap-vs-motion), [Motion: feature comparison](https://motion.dev/docs/feature-comparison)
- Motion para React: con `LazyMotion` el bundle inicial puede bajar de 5 kB; `useAnimate` mini pesa 3,3 kB — [Motion: reduce bundle size](https://motion.dev/docs/react-reduce-bundle-size)
- Estimación de terceros: GSAP core ≈ 23 kB gzip y ≈ 33 kB o más con ScrollTrigger — [Aceternity: Motion vs GSAP for React](https://ui.aceternity.com/blog/motion-vs-gsap-for-react)
- tsParticles: MIT, modular; bundle slim ≈ 138 kB min / 38,6 kB gzip; bundle específico de confeti — [tsParticles Bundle Guide](https://particles.js.org/guide/bundles), [depscope](https://depscope.dev/pkg/npm/@tsparticles/slim)
- canvas-confetti: licencia ISC — [npm-compare](https://npm-compare.com/canvas-confetti,confetti-js,react-confetti,vue-confetti)
- Lenis: MIT, "unos pocos KB", sin dependencias en runtime, mantenido por darkroom.engineering (versiones 1.3.x) — [npm lenis](https://npmjs.com/package/lenis), [README](https://raw.githubusercontent.com/darkroomengineering/lenis/main/README.md)
- dotLottie: archivo ZIP con el JSON de Lottie comprimido; runtime con motor ThorVG — [LottieFiles dotLottie](https://lottiefiles.com/dotlottie); comparación de parte — [LottieFiles vs Rive](https://lottiefiles.com/blog/lottie-animations/lottiefiles-or-rive)
- Rive: archivos binarios muy compactos según el proveedor (10–15× menores que Lottie JSON); recomiendan probar en los dispositivos de destino — [Rive blog](https://rive.app/blog/rive-as-a-lottie-alternative)
- StPageFlip (`page-flip`): sin dependencias, efecto de pasar página — [GitHub](https://github.com/Nodlik/StPageFlip)
- AOS 2.3.4 sigue siendo la librería de reveals usada en la plantilla indonesia más popular — [GitHub dewanakl/undangan](https://github.com/dewanakl/undangan)

### Inferences
(Conocimiento de oficio; tamaños "≈ memoria" sin verificar en esta sesión: comprobar en bundlephobia.)

| Librería | Licencia | Tamaño gzip | Cuándo usarla en invitaciones | Cuándo no |
|---|---|---|---|---|
| CSS nativo (keyframes, scroll-driven, view transitions) | — | 0 | Reveals, parallax, sobre, flip, shimmer. Primera opción, sobre todo en HTML suelto | Coreografías con muchas dependencias temporales |
| GSAP + ScrollTrigger/SplitText/DrawSVG/MorphSVG | Propietaria gratuita (Webflow) | ≈ 23–27 kB núcleo; ≈ 33 kB+ con ScrollTrigger | Líneas de tiempo complejas de apertura, texto por líneas, trazado y morphing SVG | Si el producto es un constructor visual sin código, revisar la cláusula de la licencia |
| Motion (antes Framer Motion) | MIT (≈ memoria) | 2,6–5 kB (mini/LazyMotion); componente `motion` completo ≈ 30 kB+ (≈ memoria) | Proyectos React/Next: gestos, layout, `whileInView` | HTML suelto sin bundler (usar la versión mini vanilla) |
| lottie-web | MIT | ≈ 60 kB+ (≈ memoria; `lottie_light` menos) | Lotties existentes | Preferir dotLottie o WebP animado |
| dotLottie-web | MIT | WASM de cientos de kB (≈ memoria) | Varias animaciones vectoriales con archivos pequeños | Una sola animación decorativa |
| Rive | Runtime MIT; editor de pago por planes (≈ memoria) | Runtime WASM ≈ 80–150 kB (≈ memoria) | Elementos interactivos con estados | Decoración simple |
| tsParticles | MIT | 38,6 kB (slim) | Varios efectos de partículas configurables | Un solo efecto: mejor canvas propio de ~1–2 kB |
| canvas-confetti | ISC | ≈ 4–6 kB (≈ memoria) | Celebración del RSVP y de la apertura | — |
| Three.js / React Three Fiber | MIT | ≈ 150 kB+ (≈ memoria) | Piezas "hero" de gama Luxury (sobre 3D real, partículas GPU) | Gama media como público principal: peso, batería y riesgo de WebGL en WebViews |
| Lenis | MIT | ≈ 4–5 kB (≈ memoria) | Escritorio; sincronizar con ScrollTrigger | Móvil táctil e iframes (no actúa) |
| Swiper | MIT | ≈ 35–45 kB completo, modular (≈ memoria) | Carruseles con efectos (coverflow, cards) | Galería simple: `scroll-snap` nativo |
| AOS | MIT | ≈ 14 kB JS + CSS (≈ memoria) | Plantillas rápidas | Sustituible por `animation-timeline: view()` + IntersectionObserver (0–1 kB) |

- Para archivos HTML independientes renderizados en iframe: incrustar (inline) el JS/CSS crítico, evitar CDNs de terceros (cada dominio nuevo cuesta DNS+TLS en redes móviles y puede fallar con origen `null`), y definir un presupuesto, por ejemplo ≤ 60–80 kB de JS total por plantilla.

### Gaps
- No se verificaron en fuente primaria los tamaños gzip de canvas-confetti, Lenis, Swiper, AOS, lottie-web, dotLottie-web, Rive ni Three.js, ni las licencias de Motion, Swiper, AOS, Rive y Three.js (se indican de memoria).
- No se pudo leer el texto vigente de la licencia estándar de GSAP para confirmar la cláusula sobre herramientas de animación sin código.

---

## 7. Diseño emocional (Norman, pico-final, anticipación, personalización, narrativa, nostalgia, música) y datos de RSVP

### Takeaway
La teoría respalda el enfoque de "experiencia" (primer impacto visceral, uso sin fricción, y significado/recuerdo), y la investigación sobre anticipación y sobre el propio nombre apoya la apertura con revelación y la personalización por invitado; pero no existe evidencia rigurosa, específica de invitaciones, que cuantifique su efecto sobre recuerdo o tasa de confirmación. Los datos de RSVP disponibles son de proveedores o de encuestas de EE. UU.

### Cited Findings
- Don Norman distingue tres niveles de procesamiento emocional: visceral (reacción inmediata y subconsciente a lo sensorial: forma, color), conductual (función, usabilidad, placer y eficacia de uso) y reflexivo (significado, prestigio, identidad, vínculos que se forman con el tiempo y factores culturales y personales) — [NN/g: The 3 Levels of Emotional Processing](https://www.nngroup.com/videos/3-levels-emotional-processing/), [Wikipedia: Emotional Design](https://en.wikipedia.org/wiki/Emotional_Design), [jnd.org](https://jnd.org/emotional-design/)
- "Attractive things work better" es el primer capítulo de *Emotional Design* (2004); la tesis es que el lado emocional puede pesar más en el éxito de un producto que sus elementos prácticos — [NN/g: ficha del libro](https://www.nngroup.com/books/emotional-design/)
- La satisfacción a nivel emocional suele compensar inconvenientes funcionales, y los recuerdos reflexivos positivos mitigan una mala experiencia inicial — [Wikipedia: Affective design](https://en.wikipedia.org/wiki/Affective_design)
- Regla pico-final y "duration neglect": el recuerdo de una experiencia ≈ media del momento más intenso y del final; la duración casi no influye (Fredrickson y Kahneman, 1993) — [UX Tigers (Jakob Nielsen)](https://www.uxtigers.com/post/peak-end-rule)
- Anticipación: en cuatro estudios, la espera de una experiencia resultó más placentera y emocionante que la espera de un bien material (Kumar, Killingsworth y Gilovich, "Waiting for Merlot", *Psychological Science* 25(10), 2014, DOI 10.1177/0956797614546556) — [Psychological Science](https://www.psychologicalscience.org/journals/psychological-science/0956797614546556/), [Cornell Chronicle](https://news.cornell.edu/node/283533)
- Nombre propio: un estudio de 2024 en *Memory* halló mejor reconocimiento y más recuerdo episódico de palabras presentadas junto al propio nombre que junto al nombre de otra persona (efecto de autorreferencia incidental) — [Wong, Navangul, Philipps y Kim, 2024 (postprint)](https://kimlab.faculty.wesleyan.edu/files/2024/07/Wong_Navangul_Philipps_Kim_Memory_2024_postprint.pdf)
- El propio nombre es una señal potente para la atención, pero la evidencia es mixta: gana prioridad sobre todo cuando está dentro del foco de atención — [PMC8521069](https://pmc.ncbi.nlm.nih.gov/articles/PMC8521069)
- El efecto de autorreferencia se reduce o desaparece cuando la comparación es con una persona cercana (pareja, amigo íntimo, padres) — [PMC3846566](https://pmc.ncbi.nlm.nih.gov/articles/PMC3846566)
- RSVP en EE. UU.: según The Knot Real Weddings Study, el 8 % de las parejas usó RSVP solo digital y el 19 % ofreció papel y digital — [The Knot](https://www.theknot.com/content/do-i-include-reply-cards-if-guests-rsvp-online)
- Zola (guía de etiqueta 2026): lo digital se acepta más para save-the-dates, RSVP y avisos; el 56 % de las parejas considera aceptables las notas de agradecimiento digitales; su First Look Report 2026 encuestó a más de 11.500 parejas — [Zola: etiqueta moderna](https://www.zola.com/expert-advice/modern-wedding-etiquette), [Zola First Look Report](https://www.zola.com/expert-advice/the-first-look-report)
- Opinión experta contrapuesta: proveedores afirman que el RSVP online es más fácil y rápido que el papel — [Joy](https://withjoy.com/blog/digital-vs-print-wedding-invitations-which-is-right-for-you/); una wedding planner afirma que la tasa de respuesta en la fecha límite suele ser menor con RSVP online porque los invitados lo olvidan, lo que hace decisivos los recordatorios — [Yahoo Lifestyle](https://www.yahoo.com/lifestyle/three-pros-one-big-con-181614320.html)
- Cifras no verificables (sin fuente ni metodología): "hasta 90 % de RSVP completados en digital frente a ~60 % en papel" — [Alibaba party page](https://party.alibaba.com/asset/digital-invitations); "83 % de las parejas prefiere invitaciones digitales" — [ZipDo](https://zipdo.co/digital-transformation-in-the-wedding-industry-statistics/). No usar como dato firme.
- Tendencia: las invitaciones de boda por SMS/mensajería se normalizan en EE. UU. — [Axios, 18-08-2024](https://www.axios.com/2024/08/18/text-digital-wedding-invitations)

### Inferences
- Traducción de los tres niveles de Norman a una invitación:
  - Visceral (primeros 3 segundos, incluida la vista previa en WhatsApp): textura y profundidad del papel, tipografía, paleta, luz, sonido, la calidad física de la apertura. Aquí se resuelve la queja de "plano".
  - Conductual: que todo funcione al primer toque en el in-app browser: abrir, oír la música, ver la fecha, llegar al mapa, confirmar en menos de 30 s, añadir al calendario. Una animación preciosa con un RSVP que falla destruye la emoción.
  - Reflexivo: que diga algo de los anfitriones y haga sentir al invitado elegido: nombre del invitado, historia de la pareja, fotos, dedicatoria, el deseo que deja y luego ve publicado; para el anfitrión, orgullo al compartirla ("quedó como nosotros").
- Regla pico-final aplicada: diseñar deliberadamente un pico (la apertura/revelación con el nombre y la música entrando) y un final (la confirmación del RSVP con celebración y mensaje personal, o un cierre con foto y agradecimiento). El resto puede ser sobrio y rápido; la duración total importa poco.
- Anticipación: el sobre cerrado, el lacre, el "tienes una invitación, [Nombre]" y la cuenta regresiva alargan y endulzan la espera; un evento es una "experiencia" en el sentido de Kumar et al., así que cultivar la espera tiene base. La revelación gradual (no mostrar todo en la portada) refuerza el efecto. Es extrapolación: el estudio no versa sobre invitaciones.
- Personalización: el nombre en la portada y en la vista previa del enlace tiene apoyo indirecto (atención y memoria ligadas al propio nombre), pero el efecto se atenúa entre personas cercanas; la personalización con más sentido va más allá del nombre: mesa asignada, número de pases, mensaje del anfitrión por grupo ("familia", "amigos de la universidad").
- Arco narrativo sugerido para una sola página: expectativa (portada/sobre) → revelación (nombres, fecha) → vínculo (historia, fotos) → información práctica (lugar, itinerario, vestimenta) → participación (RSVP, deseos, regalos) → cierre emotivo (agradecimiento, foto, cuenta regresiva).
- La emoción del anfitrión es distinta de la del invitado: para el anfitrión cuentan la vista previa mientras se construye, el panel de confirmaciones llegando en tiempo real y los deseos de sus invitados; son momentos diseñables.
- Moderación: la animación constante cansa y resta elegancia; concentrarla en 2–3 momentos y dejar aire.

### Gaps
- No encontré estudios académicos ni datos de industria sobre qué hace memorable una invitación digital, ni experimentos (A/B) que relacionen animación, música o personalización con la tasa de RSVP.
- No encontré datos de adopción o tasas de respuesta para República Dominicana o Latinoamérica; las cifras disponibles son de EE. UU. (The Knot, Zola).
- No obtuve fuentes sobre nostalgia y música en este contexto (p. ej. investigación sobre nostalgia evocada por música); queda sin respaldo citado.
- Las obras originales de Van Boven y Ashworth sobre anticipación, y la literatura sobre el efecto estética-usabilidad, no aparecieron en la búsqueda.

---

## 8. Rendimiento y compatibilidad (Core Web Vitals, imágenes, lazy loading, reduced motion, redes de LatAm, vista previa de WhatsApp, iframes con sandbox)

### Takeaway
Los objetivos son LCP ≤ 2,5 s, INP ≤ 200 ms y CLS ≤ 0,1 en el percentil 75, medidos en móvil real; la imagen de vista previa para WhatsApp debe ser de unos 1200×630 y pesar menos de 300 KB (el límite oficial es 600 KB). Un iframe con sandbox sin `allow-same-origin` no tiene almacenamiento ni cookies, y necesita `allow="autoplay"` y el gesto dentro del propio iframe para la música.

### Cited Findings
- Umbrales de Core Web Vitals ("bueno"): LCP ≤ 2,5 s (malo > 4,0 s), INP ≤ 200 ms (malo > 500 ms), CLS ≤ 0,1 (malo > 0,25), evaluados en el percentil 75 de las visitas — [web.dev: Core Web Vitals thresholds](https://web.dev/articles/defining-core-web-vitals-thresholds)
- Vista previa de enlaces en WhatsApp (documentación de Meta): `og:image` con URL absoluta, imagen de menos de 600 KB, al menos 300 px de ancho y relación de aspecto de 4:1 o menor — [Meta: WhatsApp link previews](https://developers.facebook.com/documentation/business-messaging/whatsapp/link-previews/)
- Reportes de la comunidad sitúan el límite práctico en 300 KB (por encima, la vista previa es inconsistente o no aparece) — [Shopify Community](https://community.shopify.com/t/shared-rich-link-on-whatsapp-doesnt-show-og-image/221251), [Rank Math support](https://support.rankmath.com/?p=353045), [Flarum](https://discuss.flarum.org/d/39207-whatsapp-embed)
- WhatsApp almacena en caché la vista previa: tras corregir las etiquetas puede seguir mostrando la tarjeta antigua; conviene re-scrapear y probar en un chat nuevo — [DEV: link preview not showing](https://dev.to/ctrlzed/link-preview-not-showing-fix-it-on-whatsapp-x-linkedin-1l25)
- Iframe con `sandbox` sin `allow-same-origin`: el contenido se trata como de origen opaco, falla toda comprobación de mismo origen y no puede acceder a `localStorage` ni a `document.cookie`; MDN desaconseja combinar `allow-scripts` y `allow-same-origin` cuando el contenido es del mismo origen, porque podría quitarse el sandbox — [MDN: iframe](https://developer.mozilla.org/en-US/docs/HTML/Element/iframe), [MDN: CSP sandbox](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/sandbox)
- El atributo `allow` del iframe define su Permissions Policy y solo puede restringir más lo que permita la cabecera `Permissions-Policy` de la página; `sandbox` y `allow` son mecanismos independientes — [W3C Permissions Policy](https://www.w3.org/TR/permissions-policy/), [MDN: iframe](https://developer.mozilla.org/en-US/docs/HTML/Element/iframe)
- El autoplay con sonido en iframes de otro origen requiere delegación mediante `allow="autoplay"` — [Chrome: Autoplay policy](https://developer.chrome.com/blog/autoplay)
- Navegadores in-app: Custom Tabs (Android) y SFSafariViewController (iOS) comparten estado y motor con el navegador del usuario; los WebView dan a la app anfitriona acceso al DOM y cookies, suelen carecer de funciones del navegador y cualquier API que pida permisos puede fallar si la app no lo gestiona — [Android Developers: in-app browsing](https://developer.android.com/develop/ui/views/layout/webapps/in-app-browsing-embedded-web), [web.dev: Web on Android](https://web.dev/articles/web-on-android), [W3C: Making WebViews work for the Web](https://www.w3.org/blog/2022/making-webviews-work-for-the-web/)
- Facebook/Instagram usan WebViews propios que pueden inyectar scripts; en Android, Meta usa un WebView propio basado en Chromium que se actualiza con la app — [Meta Engineering, 2022](https://engineering.fb.com/2022/09/30/android/launching-a-new-chromium-based-webview-for-android/), [Frontend Masters: The Pitfalls of In-App Browsers](https://frontendmasters.com/blog/the-pitfalls-of-in-app-browsers/), [CMA (Reino Unido), WP4](https://assets.publishing.service.gov.uk/media/668807ac7541f54efe51ba6c/WP4_-_In-app_browsing_within_the_iOS_and_Android_mobile_ecosystems.pdf)
- Los WebViews usan estado de navegación propio de la app: el visitante suele llegar sin sesiones iniciadas — [Frontend Masters](https://frontendmasters.com/blog/the-pitfalls-of-in-app-browsers/)
- Red móvil en República Dominicana: las cifras de cabecera (Ookla, mayo de 2026: puesto 41 mundial, ~121,6 Mbps de descarga móvil; Internet Society Pulse: 125,4 Mbps) contrastan con medianas de pruebas colaborativas mucho menores (SpeedOf.Me, 1.er semestre de 2026: 15 Mbps de mediana en móvil) y con diferencias por operador (12 meses a marzo de 2026: Claro 78,9 Mb/s, Altice 73,0 Mb/s, Viva 18,3 Mb/s) — [WorldData](https://www.worlddata.info/america/dominican-republic/telecommunication.php), [Internet Society Pulse](https://pulse.internetsociety.org/en/reports/DO/), [SpeedOf.Me](https://speedof.me/internet-speed/dominican-republic), [SpeedGeo](https://www.speedgeo.net/statistics/dominican-republic)
- República Dominicana figura como líder regional en internet móvil, con el reto de expandir la fibra — [DPL News](https://dplnews.com/?p=321481)

### Inferences
(Conocimiento de oficio; no verificado en fuente durante esta sesión.)
- La portada es el LCP: servirla como imagen AVIF/WebP con `fetchpriority="high"`, sin lazy loading, dimensiones explícitas y ≤ 100–150 KB; no hacer depender el primer pintado de JS ni de fuentes (usar `font-display: swap`, 2 familias como máximo, subconjunto latino, WOFF2 precargada).
- Todo lo que está bajo la portada: `loading="lazy"` + `decoding="async"`, `srcset` con anchos 480/720/1080, `content-visibility: auto` en secciones largas, música y vídeo sin descargar hasta el toque.
- Presupuesto orientativo por invitación para redes móviles variables: ≤ 300–500 KB hasta la portada interactiva, ≤ 1,5–2 MB en total sin música; música 1–1,5 MB en diferido. Considerar que muchos invitados usan planes prepago con datos limitados y que el rendimiento real depende del operador (ver dispersión de cifras citada).
- INP: no bloquear el hilo principal durante la apertura (decodificar imágenes antes con `img.decode()`, no inicializar partículas y Lottie en el mismo frame del toque).
- CLS: reservar espacio (`aspect-ratio`) para fotos, mapa y cuenta regresiva; números tabulares.
- Viewport en in-app browsers: usar `100svh`/`100dvh` en lugar de `100vh` para la portada, respetar `env(safe-area-inset-*)`, y no fiarse de `position: fixed` + teclado virtual en el formulario de RSVP.
- `prefers-reduced-motion: reduce`: sustituir apertura 3D por fundido, desactivar parallax, partículas y bucles; mantener el contenido completo. Añadir además un control visible "reducir animaciones" porque muchos usuarios no conocen el ajuste del sistema. (WCAG 2.2.2 exige poder pausar lo que se mueve más de 5 s; 2.3.3 pide poder desactivar animación por interacción; citado de memoria.)
- Accesibilidad adicional: contraste suficiente del texto sobre texturas y fotos, tamaño mínimo de 16 px, foco gestionado al abrir la portada, texto alternativo, la información clave (fecha, lugar) como texto real y no solo en imagen o vídeo, y botón "saltar animación".
- Batería y calor: los bucles infinitos de canvas y los vídeos en bucle son lo que más consume; pausar fuera de pantalla y al ocultarse la pestaña.
- Open Graph para WhatsApp: `og:title` (p. ej. "María & José — 14 de febrero"), `og:description` corta, `og:image` 1200×630 JPG/WebP ligero (< 300 KB) con URL absoluta HTTPS, `og:url`, `og:type`; renderizado en servidor (WhatsApp no ejecuta JS al generar la vista previa). Una vista previa personalizada por invitado (imagen OG dinámica con su nombre) es el primer momento visceral de toda la experiencia.
- Lista de comprobación para iframes con sandbox (HTML suelto):
  - `sandbox="allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation"` según necesidad; sin `allow-popups` los enlaces a Maps/WhatsApp/calendario con `target="_blank"` no abren.
  - `allow="autoplay; fullscreen"` (y `accelerometer; gyroscope` si se usa parallax por giroscopio).
  - Sin `allow-same-origin`: `localStorage`, `sessionStorage`, cookies e IndexedDB lanzan `SecurityError` (envolver en `try/catch`), no hay service worker, y las peticiones salen con `Origin: null` (las fuentes web y `fetch` a otros dominios necesitan `Access-Control-Allow-Origin: *`).
  - La activación de usuario no cruza del documento padre al iframe de otro origen: el botón "Abrir invitación" que inicia el audio debe estar dentro del iframe.
  - `alert/confirm` requieren `allow-modals`; `100vh` y `position: fixed` son relativos al iframe; el scroll y las scroll-driven animations usan el scroller del iframe, no el de la página; Lenis no suaviza sobre iframes.
  - El padre debe dar al iframe alto completo (`100dvh`) para evitar doble barra de scroll, y comunicarse por `postMessage` (RSVP, altura, eventos).

### Gaps
- No encontré fuentes sobre cuota Android/iOS ni gama de dispositivos en República Dominicana (StatCounter), ni un informe de Opensignal del país.
- No se localizaron fuentes sobre el comportamiento de `100vh`, almacenamiento y autoplay específicamente en el navegador in-app de WhatsApp.
- No obtuve fuente primaria para `prefers-reduced-motion` y los criterios WCAG 2.2.2/2.3.3 (búsqueda sin resultados; se citan de memoria en Inferences).
- No hallé una fuente que confirme de forma explícita cómo se propaga la activación de usuario hacia iframes con sandbox; conviene probarlo en Chrome Android y Safari iOS.

---

## 9. Ejemplos en vivo destacados (con URL y qué hacen)

### Takeaway
Los referentes localizables se dividen en tres grupos: componentes y tutoriales de apertura (sobre, cinta, página), plantillas indonesias de "undangan digital" (fórmula portada con nombre → música → reveals → RSVP y deseos) y tutoriales de Codrops/Awwwards para elevar el nivel de la coreografía. No pude abrir los demos para describirlos de primera mano, así que las descripciones proceden de sus fichas y resúmenes.

### Cited Findings
- Le Invite – Scroll to Unwrap (componente React + Tailwind): el scroll desata una cinta de seda, abre un sobre de papel con textura y revela una hoja de vellum impresa; pensado para invitaciones digitales — [21st.dev](https://21st.dev/@cathedral/components/le-invite-scroll-to-unwrap)
- Envelope Reveal (componente de Framer): apertura de sobre reutilizable — [Framer Marketplace](https://www.framer.com/marketplace/components/envelope-reveal/)
- Slide-open envelope (tutorial): sobre con triángulos CSS y solapa `rotateX`, animado con Framer Motion — [DEV](https://dev.to/superoverflow/make-a-slide-open-envelope-oem)
- Sobre animado con scroll (tutorial Divi) — [Elegant Themes](https://www.elegantthemes.com/blog/divi-resources/how-to-create-an-envelope-animation-with-divis-scroll-effects)
- dewanakl/undangan (plantilla indonesia open source, MIT, 821 estrellas): invitación de una página con nombre del invitado por `?to=`, reveals con AOS, confeti con canvas-confetti, comentarios/deseos con backend y GIFs de Tenor — [GitHub](https://github.com/dewanakl/undangan); demo en vivo — [ulems.my.id](https://ulems.my.id/?to=Teman%20teman%20semua)
- Colección de plantillas similares (Bootstrap + AOS + Font Awesome + canvas-confetti + JS vanilla) — [GitHub topic website-undangan](https://www.github.com/topics/website-undangan)
- casamiento (tema "Diundang", Vue 3 + Vite, con Animate On Scroll, Animate.css y reproductor de vídeo) — [GitHub shipupi/casamiento](https://github.com/shipupi/casamiento)
- Paperlove (producto indonesio): portada con sobre animado, línea de tiempo de historia con scroll, galería con parallax, RSVP y libro de visitas — [Peerlist](https://peerlist.io/aadji505/project/paperlove---undangan-pernikahan-digital)
- Just Married Booth (listado en Awwwards): sitio inmersivo del sector bodas con narrativa cinematográfica, animaciones a medida y efectos de scroll con GSAP — [Awwwards](https://www.awwwards.com/sites/just-married-booth)
- Weddingly (plantilla premium de Framer para invitación/web de boda con efectos hover y transiciones) — [Framer](https://framer.com/templates/weddingly)
- Ejemplo de invitación de boda digital interactiva y personalizada — [Specially.love](https://specially.love/en/digital-wedding-invitations/digital-invitation-wedding-example)
- StPageFlip demo: libro con paso de página realista — [nodlik.github.io/StPageFlip](https://nodlik.github.io/StPageFlip)
- Codrops, tutoriales para subir el nivel: tipografía cinética con scroll (GSAP) — [Codrops](https://tympanus.net/codrops/?p=125579); transiciones con máscaras SVG en scroll — [Abduzeedo (reseña)](https://abduzeedo.com/node/89096); animaciones de portfolio premiado — [Codrops](https://tympanus.net/codrops/?p=96161); transición imagen grande → contenido — [Codrops](https://tympanus.net/codrops/?p=64266); repositorio de animaciones de scroll "cinematográficas" — [GitHub](https://github.com/JosephASG/codrops-cinematic-scroll-animations)
- Guía oficial de WebKit con demos de scroll-driven animations solo con CSS — [WebKit](https://www.webkit.org/blog/17101/a-guide-to-scroll-driven-animations-with-just-css/)
- Vendedores de Fiverr ofrecen "webs de invitación de boda premium/luxury interactivas" con música, animaciones y RSVP, señal de la demanda internacional del formato — [Fiverr (ejemplo)](https://fiverr.com/rana_saad2/build-a-luxury-interactive-digital-wedding-invitation-website)

### Inferences
- La fórmula indonesia (portada con nombre → botón abrir → música → secciones con reveal → cuenta regresiva → galería → RSVP + deseos → regalo digital) coincide con lo que la estudio ya tiene; lo que distingue a los productos "premium" es la profundidad visual (capas, parallax, texturas), la apertura con objeto físico creíble (cinta, lacre, vellum) y la coreografía ligada al scroll, no funciones nuevas.
- El componente "scroll to unwrap" marca una tendencia: la apertura controlada por el scroll (el invitado "desenvuelve" a su ritmo) en lugar de una animación automática; conviene combinarla con un toque inicial para desbloquear el audio.
- Los tutoriales de Codrops (máscaras SVG, tipografía cinética) son la vía más directa para pasar de reveals genéricos tipo AOS a transiciones con carácter usando GSAP, que ya es gratuito.

### Gaps
- No pude abrir ni Awwwards, ni 21st.dev, ni los demos de plataformas indonesias (dominios bloqueados en la sesión); no confirmé el estado de premio de "Just Married Booth" ni pude describir de primera mano la secuencia de cada demo.
- No localicé URLs de demos de las grandes plataformas comerciales indonesias de undangan digital con aperturas tipo puerta/portón/vídeo; las búsquedas devolvieron sobre todo plantillas de vídeo (CapCut, Canva) y marketplaces.
- No encontré ganadores de CSS Design Awards o Awwwards que sean propiamente invitaciones de boda de una sola página.
