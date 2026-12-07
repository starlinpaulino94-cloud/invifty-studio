/**
 * Estructura de la invitación de lujo para demos de agencias.
 * Es HTML dentro de un String.raw: no usar comillas invertidas ni ${ } aquí.
 * Los %%MARCADORES%% los sustituye index.ts; los {{FOTO_n}} los pone la plataforma.
 */

const ICONO = {
  sonidoOff: `<svg class="off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/><path d="M3 3l18 18"/></svg>`,
  sonidoOn: `<svg class="on" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/></svg>`,
  flecha: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>`,
  flechaIzq: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>`,
  cerrar: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>`,
  adorno: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><path d="M12 2c1.5 4 3 6 7 7-4 1-5.500 3-7 7-1.500-4-3-6-7-7 4-1 5.500-3 7-7z"/></svg>`,
};

export const CUERPO = String.raw`
<!-- ================= INTRO: EL SOBRE ================= -->
<div id="intro" role="dialog" aria-modal="true" aria-label="Invitación de boda: ábrela">
  <div class="frame"></div>
  <p class="intro-top">Estás invitado</p>
  <div class="env" id="env">
    <div class="back"></div>
    <div class="card"><span class="script">Isabella &amp; Mateo</span><small>Nos casamos</small></div>
    <div class="front"></div>
    <div class="flap"></div>
    <button class="seal" id="sello" type="button" aria-label="Abrir la invitación">I&amp;M</button>
  </div>
  <p class="intro-para">%%PARA_INTRO%%</p>
  <div class="intro-actions">
    <button class="btn btn-oro" id="abrirMusica" type="button">Abrir con música</button>
    <button class="link-suave" id="abrirSilencio" type="button">Abrir en silencio</button>
  </div>
</div>

<button class="snd" id="snd" type="button" aria-pressed="false" aria-label="Música de fondo">${ICONO.sonidoOff}${ICONO.sonidoOn}</button>
<a class="pill fab" id="fab" href="#confirmar">Confirmar asistencia</a>

<main>
<!-- ================= PORTADA ================= -->
<header class="hero" id="inicio">
  <div class="bg" data-par="0.22"><img src="{{PORTADA}}" alt="Isabella y Mateo abrazados en la playa" width="900" height="1200" fetchpriority="high"></div>
  <canvas id="petalos" aria-hidden="true"></canvas>
  <div class="top">Nos casamos%%PARA_HERO%%</div>
  <div class="box">
    <h1>
      <span class="sr">Isabella y Mateo</span>
      <span class="n" aria-hidden="true" data-t="Isabella"></span>
      <span class="y" aria-hidden="true">y</span>
      <span class="n" aria-hidden="true" data-t="Mateo" data-b="650ms"></span>
    </h1>
    <p class="fecha">%%FECHA_CORTA%%</p>
    <p class="sitio">Altos de Chavón · La Romana</p>
    <div class="scroll" aria-hidden="true"></div>
  </div>
</header>

<!-- ================= CUENTA REGRESIVA ================= -->
<section class="contar sec center" aria-labelledby="t-cuenta">
  <div class="wrap">
    <p class="eyebrow rv">Falta muy poco</p>
    <h2 class="h2 rv" id="t-cuenta" style="--d:.1s">Cada día nos acerca <em>a ti</em></h2>
    <p class="lead rv" style="--d:.2s">Guarda la fecha: el <strong>%%FECHA_LARGA%%</strong>. Será una tarde que queremos vivir contigo.</p>
    <div class="reloj rv" style="--d:.3s" role="timer" aria-live="off" aria-label="Cuenta regresiva para la boda">
      <div class="cifra"><b id="cd-d">0</b><span>Días</span></div>
      <div class="cifra"><b id="cd-h">0</b><span>Horas</span></div>
      <div class="cifra"><b id="cd-m">0</b><span>Min</span></div>
      <div class="cifra"><b id="cd-s">0</b><span>Seg</span></div>
    </div>
    <p class="hoy script" id="cd-hoy">¡Hoy es el gran día!</p>
  </div>
</section>

<!-- ================= NUESTRA HISTORIA ================= -->
<section class="historia sec" aria-labelledby="t-hist">
  <div class="wrap">
    <div class="cols">
      <div class="hist-foto rv zoom">
        <div class="foto-marco"><img data-par="0.12" src="{{FOTO_3}}" alt="Dos anillos de oro en su cajita sobre tela marfil" width="900" height="1200" loading="lazy"></div>
      </div>
      <div>
        <p class="eyebrow rv">Nuestra historia</p>
        <h2 class="h2 rv" id="t-hist" style="--d:.1s">Así empezó <em>todo</em></h2>
        <div class="grid">
          <article class="hist rv">
            <span class="año">Capítulo uno</span>
            <h3>Un café sin planes</h3>
            <p>Nos sentó la misma mesa de una tarde de abril en Santo Domingo. Una conversación que debía durar diez minutos duró hasta que cerraron el local.</p>
          </article>
          <article class="hist rv" style="--d:.1s">
            <span class="año">Capítulo dos</span>
            <h3>El primer viaje</h3>
            <p>Un mapa, una maleta para los dos y ningún itinerario. Descubrimos que lo mejor de cualquier lugar era volver a la misma risa.</p>
          </article>
          <article class="hist rv" style="--d:.2s">
            <span class="año">Capítulo tres</span>
            <h3>La pregunta</h3>
            <p>En la misma terraza donde se cruzaron nuestras miradas, con el mar de fondo, Mateo preguntó. Isabella dijo que sí antes de que terminara.</p>
          </article>
        </div>
      </div>
    </div>
  </div>
</section>

<!-- ================= BANDA ================= -->
<section class="banda" aria-label="Una frase de los novios">
  <img data-par="0.3" src="{{FOTO_2}}" alt="Silueta de una pareja bailando frente a las montañas" width="900" height="1200" loading="lazy">
  <div class="rv">
    <p>Y así, sin darnos cuenta,<br>nos elegimos para siempre</p>
    <small>Isabella &amp; Mateo</small>
  </div>
</section>

<!-- ================= CUÁNDO Y DÓNDE ================= -->
<section class="donde sec center" id="donde" aria-labelledby="t-donde">
  <div class="wrap">
    <p class="eyebrow rv">%%FECHA_LARGA%%</p>
    <h2 class="h2 rv" id="t-donde" style="--d:.1s">Cuándo y <em>dónde</em></h2>
    <div class="orn rv" style="--d:.15s">${ICONO.adorno}</div>
    <div class="tabs rv" role="tablist" aria-label="Lugares" style="--d:.2s" id="tabs">
      <span class="tg" id="tg" aria-hidden="true"></span>
      <button class="tab" role="tab" id="tab-c" aria-selected="true" aria-controls="lug-c" type="button">Ceremonia</button>
      <button class="tab" role="tab" id="tab-r" aria-selected="false" aria-controls="lug-r" type="button" tabindex="-1">Recepción</button>
    </div>

    <div class="lugar on" role="tabpanel" id="lug-c" aria-labelledby="tab-c" data-mapa="Iglesia San Estanislao, Altos de Chavón, La Romana">
      <p class="hora">4:30<small>PM</small></p>
      <h3>Iglesia San Estanislao</h3>
      <address>Altos de Chavón, La Romana<br>República Dominicana</address>
      <div class="acciones">
        <a class="btn btn-oro" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&amp;query=Iglesia+San+Estanislao+Altos+de+Chav%C3%B3n+La+Romana">Cómo llegar</a>
        <a class="btn btn-linea" target="_blank" rel="noopener noreferrer" href="https://waze.com/ul?q=Iglesia%20San%20Estanislao%20Altos%20de%20Chav%C3%B3n">Abrir en Waze</a>
      </div>
    </div>
    <div class="lugar" role="tabpanel" id="lug-r" aria-labelledby="tab-r" hidden data-mapa="Anfiteatro Altos de Chavón, La Romana">
      <p class="hora">5:30<small>PM</small></p>
      <h3>Anfiteatro de Altos de Chavón</h3>
      <address>Cóctel, cena y fiesta bajo las estrellas<br>La Romana, República Dominicana</address>
      <div class="acciones">
        <a class="btn btn-oro" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&amp;query=Anfiteatro+Altos+de+Chav%C3%B3n+La+Romana">Cómo llegar</a>
        <a class="btn btn-linea" target="_blank" rel="noopener noreferrer" href="https://waze.com/ul?q=Anfiteatro%20Altos%20de%20Chav%C3%B3n">Abrir en Waze</a>
      </div>
    </div>

    <div class="acciones rv" style="margin-top:34px">
      <a class="btn btn-linea" id="calendario" target="_blank" rel="noopener noreferrer" href="%%GCAL%%">Agregar al calendario</a>
    </div>
    <div class="mapa rv"><iframe id="mapa" title="Mapa del lugar" loading="lazy" referrerpolicy="no-referrer" src="about:blank"></iframe></div>
  </div>
</section>

<!-- ================= PROGRAMA ================= -->
<section class="programa sec center" aria-labelledby="t-prog">
  <div class="wrap">
    <p class="eyebrow rv" style="color:var(--oro-claro)">El día, hora por hora</p>
    <h2 class="h2 rv" id="t-prog" style="--d:.1s">Programa <em>de la tarde</em></h2>
    <p class="lead rv" style="--d:.2s">Toca cada momento para ver qué te espera.</p>
    <ol class="agenda" id="agenda">
      <li class="ag rv"><button type="button" aria-expanded="false"><span class="h">4:30</span><span class="d"></span><span class="t">Ceremonia</span><span class="mas"></span></button>
        <div class="cuerpo"><div><p>Pedimos puntualidad: la ceremonia comienza en punto. Los acomodadores te guiarán a tu lugar.</p></div></div></li>
      <li class="ag rv"><button type="button" aria-expanded="false"><span class="h">5:30</span><span class="d"></span><span class="t">Cóctel de bienvenida</span><span class="mas"></span></button>
        <div class="cuerpo"><div><p>Brindis con espumante, música en vivo al atardecer y el momento ideal para las primeras fotos.</p></div></div></li>
      <li class="ag rv"><button type="button" aria-expanded="false"><span class="h">7:00</span><span class="d"></span><span class="t">Cena</span><span class="mas"></span></button>
        <div class="cuerpo"><div><p>Menú de tres tiempos con opciones vegetarianas y sin gluten. Cuéntanos tu preferencia al confirmar.</p></div></div></li>
      <li class="ag rv"><button type="button" aria-expanded="false"><span class="h">8:30</span><span class="d"></span><span class="t">Primer baile y brindis</span><span class="mas"></span></button>
        <div class="cuerpo"><div><p>Unas palabras, un brindis y el primer baile de los novios. Te vamos a necesitar con la copa en alto.</p></div></div></li>
      <li class="ag rv"><button type="button" aria-expanded="false"><span class="h">9:15</span><span class="d"></span><span class="t">¡A bailar!</span><span class="mas"></span></button>
        <div class="cuerpo"><div><p>La pista abre con nuestras canciones favoritas y no cierra hasta que los pies digan basta. Hora loca incluida.</p></div></div></li>
    </ol>
  </div>
</section>

<!-- ================= VESTIMENTA ================= -->
<section class="vest sec center" aria-labelledby="t-vest">
  <div class="wrap">
    <p class="eyebrow rv">Vestimenta</p>
    <h2 class="h2 rv" id="t-vest" style="--d:.1s">Elegante, <em>en tonos suaves</em></h2>
    <p class="lead rv" style="--d:.2s">Etiqueta formal. Te dejamos la paleta que acompañará el jardín: toca un color.</p>
    <div class="paleta rv" id="paleta" style="--d:.25s">
      <button class="col" type="button" data-n="Salvia: los verdes suaves del jardín." style="--c:#8FA08A"><i></i><span>Salvia</span></button>
      <button class="col" type="button" data-n="Arena: cálido como la tarde en la costa." style="--c:#D8C7A6"><i></i><span>Arena</span></button>
      <button class="col" type="button" data-n="Rubor: un toque de rosa empolvado." style="--c:#E9C9C0"><i></i><span>Rubor</span></button>
      <button class="col" type="button" data-n="Niebla: el azul de las montañas al amanecer." style="--c:#A9B9C4"><i></i><span>Niebla</span></button>
      <button class="col" type="button" data-n="Champán: para brillar sin robar protagonismo." style="--c:#C9AE7C"><i></i><span>Champán</span></button>
    </div>
    <p class="nota" id="notaColor" aria-live="polite">&nbsp;</p>
    <div class="avisos">
      <div class="aviso rv"><b>Solo adultos</b><p>Con todo el cariño, hemos reservado esta celebración para adultos.</p></div>
      <div class="aviso rv" style="--d:.1s"><b>Evita el blanco</b><p>El blanco y el marfil quedan reservados para la novia.</p></div>
      <div class="aviso rv" style="--d:.2s"><b>Estacionamiento</b><p>Valet parking sin costo en la entrada principal.</p></div>
    </div>
  </div>
</section>

<!-- ================= GALERÍA ================= -->
<section class="galeria sec center" aria-labelledby="t-gal">
  <div class="wrap">
    <p class="eyebrow rv">Galería</p>
    <h2 class="h2 rv" id="t-gal" style="--d:.1s">Momentos <em>que nos hacen felices</em></h2>
    <p class="lead rv" style="--d:.2s">Desliza y toca cualquier foto para verla en grande.</p>
  </div>
  <div class="carril rv" id="carril" tabindex="0" aria-label="Galería de fotos">
    <button class="g" type="button" data-i="0"><img src="{{FOTO_6}}" alt="Vista aérea de los novios sobre el velo extendido entre hojas de otoño" width="900" height="1200" loading="lazy"></button>
    <button class="g" type="button" data-i="1"><img src="{{FOTO_5}}" alt="Ramo de rosas fucsia con zapatos rosados y una vela" width="900" height="1200" loading="lazy"></button>
    <button class="g" type="button" data-i="2"><img src="{{FOTO_7}}" alt="Los novios se abrazan y se besan en un camino arbolado" width="900" height="1200" loading="lazy"></button>
    <button class="g" type="button" data-i="3"><img src="{{FOTO_4}}" alt="Dos copas de brindis decoradas con cintas" width="900" height="1200" loading="lazy"></button>
    <button class="g" type="button" data-i="4"><img src="{{FOTO_3}}" alt="Dos anillos de oro en su cajita" width="900" height="1200" loading="lazy"></button>
    <button class="g" type="button" data-i="5"><img src="{{FOTO_1}}" alt="Pareja abrazada en la playa" width="900" height="1200" loading="lazy"></button>
    <button class="g" type="button" data-i="6"><img src="{{FOTO_2}}" alt="Silueta de una pareja frente a las montañas" width="900" height="1200" loading="lazy"></button>
  </div>
  <div class="guia">
    <button class="flecha" id="gAnt" type="button" aria-label="Fotos anteriores">${ICONO.flechaIzq}</button>
    <div class="barra" aria-hidden="true"><i id="gBarra"></i></div>
    <button class="flecha" id="gSig" type="button" aria-label="Fotos siguientes">${ICONO.flecha}</button>
  </div>
</section>

<!-- ================= REGALOS ================= -->
<section class="regalos sec center" aria-labelledby="t-reg">
  <div class="wrap">
    <p class="eyebrow rv">Mesa de regalos</p>
    <h2 class="h2 rv" id="t-reg" style="--d:.1s">Tu presencia es <em>nuestro mejor regalo</em></h2>
    <p class="lead rv" style="--d:.2s">Si además quieres tener un detalle con nosotros, nos ayudará a empezar nuestro hogar.</p>
    <div class="tarjeta rv zoom" id="tarjeta" style="--d:.25s">
      <span class="chip" aria-hidden="true"></span>
      <span class="tipo">Cuenta de ahorros</span>
      <div><div class="num" id="cuenta">9601 2345 67</div><div class="tit">Isabella Martínez &amp; Mateo Ríos</div></div>
    </div>
    <button class="btn btn-linea copiar" id="copiar" type="button">Copiar número de cuenta</button>
  </div>
</section>

<!-- ================= CONFIRMACIÓN ================= -->
<section class="rsvp sec center" id="confirmar" aria-labelledby="t-rsvp">
  <div class="fondo" aria-hidden="true"><img data-par="0.15" src="{{FOTO_7}}" alt="" width="900" height="1200" loading="lazy"></div>
  <div class="wrap">
    <p class="eyebrow rv" style="color:var(--oro-claro)">Confirma tu asistencia</p>
    <h2 class="h2 rv" id="t-rsvp" style="--d:.1s">¿Celebramos <em>juntos</em>?</h2>
    <p class="lead rv" style="--d:.2s">Responde antes del %%LIMITE_LARGA%% para que podamos cuidar cada detalle de tu lugar.</p>

    <form class="formu rv" id="form" data-invifty-rsvp novalidate autocomplete="off" style="--d:.25s">
      <div class="campos">
        <div class="campo">
          <label class="lb" for="nombre">Tu nombre</label>
          <input type="text" id="nombre" name="nombre" required value="%%PARA_VALOR%%" placeholder="Nombre y apellido" autocomplete="name">
        </div>
        <fieldset class="campo" style="border:0">
          <legend>¿Nos acompañas?</legend>
          <div class="dos">
            <div class="op"><input type="radio" name="asiste" id="a-si" value="si" required><span><b class="script">Sí</b>¡Ahí estaré!</span></div>
            <div class="op"><input type="radio" name="asiste" id="a-no" value="no"><span><b class="script">No</b>Los llevaré en el corazón</span></div>
          </div>
        </fieldset>

        <div class="mas-campos" id="mas">
          <div><div class="in2">
            <div class="campo">
              <span class="lb" id="l-cant">Personas contigo (incluyéndote)</span>
              <div class="paso">
                <button type="button" id="menos" aria-label="Una persona menos">&minus;</button>
                <output id="cant" aria-live="polite" aria-labelledby="l-cant">1</output>
                <button type="button" id="mas-p" aria-label="Una persona más">+</button>
              </div>
              <input type="hidden" name="cantidad" id="cantidad" value="1">
            </div>
            <div class="campo">
              <span class="lb" id="l-alim">Preferencia de cena</span>
              <div class="chips" role="radiogroup" aria-labelledby="l-alim">
                <div class="chip-op"><input type="radio" name="alim" value="Sin restricciones" checked><span>Sin restricciones</span></div>
                <div class="chip-op"><input type="radio" name="alim" value="Vegetariano"><span>Vegetariano</span></div>
                <div class="chip-op"><input type="radio" name="alim" value="Sin gluten"><span>Sin gluten</span></div>
                <div class="chip-op"><input type="radio" name="alim" value="Alergia"><span>Alergia</span></div>
              </div>
            </div>
            <div class="campo">
              <label class="lb" for="cancion">La canción que no puede faltar</label>
              <input type="text" id="cancion" placeholder="Título y artista" autocomplete="off">
            </div>
          </div></div>
        </div>

        <div class="campo" id="c-mensaje" style="display:none">
          <label class="lb" for="mensaje">Un mensaje para los novios (opcional)</label>
          <textarea id="mensaje" placeholder="Escribe unas palabras…"></textarea>
        </div>
        <input type="hidden" name="nota" id="nota" value="">
        <button class="btn btn-oro enviar" id="enviar" type="submit" disabled>Enviar confirmación</button>
        <p class="aviso-f" data-invifty-mensaje aria-live="polite"></p>
      </div>

      <div class="gracias" aria-live="polite">
        <svg class="check" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46"/><path d="M30 52l14 14 27-30"/></svg>
        <h3 class="script" id="gTitulo">¡Gracias!</h3>
        <p id="gTexto"></p>
        <div class="acciones">
          <a class="btn btn-oro" id="gCal" target="_blank" rel="noopener noreferrer" href="%%GCAL%%">Agregar al calendario</a>
          <button class="btn btn-linea" id="cambiar" type="button">Cambiar respuesta</button>
        </div>
      </div>
    </form>
  </div>
</section>

<!-- ================= CIERRE ================= -->
<section class="cierre" aria-label="Despedida">
  <div class="bg" aria-hidden="true" data-par="0.2"><img src="{{FOTO_7}}" alt="" width="900" height="1200" loading="lazy"></div>
  <div class="wrap">
    <p class="script rv">Gracias por ser parte<br>de nuestra historia</p>
    <p class="q rv" style="--d:.15s">Nos hará muy felices contar contigo en este día.</p>
    <p class="nombres rv" style="--d:.3s">Isabella &amp; Mateo</p>
    <p class="tag rv" style="--d:.4s">#IsabellaYMateo</p>
  </div>
</section>

<!-- ================= ORGANIZACIÓN Y COORDINACIÓN ================= -->
%%CREDITOS%%
</main>

<!-- visor de fotos -->
<div id="visor" role="dialog" aria-modal="true" aria-label="Visor de fotos">
  <button class="cierra" id="vCerrar" type="button" aria-label="Cerrar">${ICONO.cerrar}</button>
  <button class="ant" id="vAnt" type="button" aria-label="Foto anterior">${ICONO.flechaIzq}</button>
  <img id="vImg" src="" alt="" width="900" height="1200">
  <button class="sig" id="vSig" type="button" aria-label="Foto siguiente">${ICONO.flecha}</button>
  <div class="cuenta" id="vCuenta" aria-hidden="true"></div>
</div>
<canvas id="confeti" aria-hidden="true"></canvas>
`;
