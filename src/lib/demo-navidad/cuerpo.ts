/**
 * Estructura de la invitación del concierto navideño.
 * HTML dentro de un String.raw: no usar comillas invertidas aquí. Las únicas
 * interpolaciones son los iconos de abajo. {{PORTADA}} es la foto del
 * anfitrión: la pone la plataforma con la primera foto que se suba al pedido.
 */

const SVG = (d: string, extra = "") =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;

const ICONO = {
  calendario: SVG(`<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M8 14h2M12 14h2M16 14h.01M8 17h2M12 17h2"/>`),
  reloj: SVG(`<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>`),
  lugar: SVG(`<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.400-6.500 11-6.500 11z"/><circle cx="12" cy="10" r="2.400"/>`),
  musica: SVG(`<path d="M9 18V6l10-2v12"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="16.500" cy="16" r="2.500"/>`),
  cena: SVG(`<path d="M6 3v7a2 2 0 0 0 2 2v9M10 3v7a2 2 0 0 1-2 2M8 3v9"/><path d="M17 3c-2 1.500-3 4-3 7 0 1.500 1 2.500 3 2.500V21"/>`),
  persona: SVG(`<circle cx="12" cy="8.500" r="3.800"/><path d="M4.500 20.500c.8-4 3.700-6 7.500-6s6.700 2 7.500 6"/>`),
  sonidoOff: SVG(`<path d="M9 18V6l10-2v12"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="16.500" cy="16" r="2.500"/><path d="M3 3l18 18"/>`, 'class="off"'),
  sonidoOn: SVG(`<path d="M9 18V6l10-2v12"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="16.500" cy="16" r="2.500"/>`, 'class="on"'),
};

export const CUERPO = String.raw`
<div class="fondo" aria-hidden="true"><div id="bokeh"></div></div>
<canvas id="nieve" aria-hidden="true"></canvas>

<!-- ================= INTRO: LA ESFERA ================= -->
<div id="intro" role="dialog" aria-modal="true" aria-label="Invitación al concierto navideño: ábrela">
  <div class="cuerda" aria-hidden="true"></div>
  <button class="bola" id="bola" type="button" aria-label="Abrir la invitación"><span class="estr" aria-hidden="true">★</span></button>
  <p class="intro-tit">Estás invitado</p>
  <p class="intro-sub oro script">Gran Concierto Navideño</p>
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
  <div class="cinta cinta-a" aria-hidden="true"></div>
  <div id="luces" aria-hidden="true"></div>
  <div class="box">
    <h1>
      <span class="pre rv-h">Gran concierto</span>
      <span class="nav rv-h" style="--d:.15s">Navideño</span>
    </h1>
    <p class="una script oro rv-h" style="--d:.3s">Una noche mágica</p>
    <p class="banda-oro rv-h" style="--d:.45s">Y cena de fin de año</p>

    <figure class="anfi rv-h" style="--d:.6s">
      <div class="aro" id="aro">
        <div class="marco">
          <img id="fotoAnfi" src="{{PORTADA}}" alt="Nuestro anfitrión" width="600" height="600" fetchpriority="high">
          <div class="vacio">${ICONO.persona}<span>Foto del<br>anfitrión</span></div>
        </div>
      </div>
      <figcaption>Nuestro invitado de honor</figcaption>
    </figure>

    <div class="trio rv-h" style="--d:.75s">
      <div class="dato">${ICONO.calendario}<span><b>Jueves 10</b><small>de Diciembre</small></span></div>
      <span class="l" aria-hidden="true"></span>
      <div class="dato">${ICONO.reloj}<span><b>6:30 pm</b></span></div>
      <span class="l" aria-hidden="true"></span>
      <div class="dato">${ICONO.lugar}<span><b>Hotel Matum</b><small>Salón Imperial</small></span></div>
    </div>

    <p class="feliz script oro rv-h" style="--d:.9s">¡Feliz Navidad!</p>
    <div class="scroll" aria-hidden="true"></div>
  </div>
  <div class="cinta cinta-b" aria-hidden="true"></div>
</header>

<!-- ================= CUENTA REGRESIVA ================= -->
<section class="sec center" aria-labelledby="t-cuenta">
  <div class="wrap">
    <p class="eyebrow rv">Falta muy poco</p>
    <h2 class="h2 rv" id="t-cuenta" style="--d:.1s">La Navidad <span class="oro">nos reúne</span></h2>
    <p class="lead rv" style="--d:.2s">Jueves 10 de diciembre, a las 6:30 pm. Reserva tu lugar para una noche de música y cena.</p>
    <div class="reloj rv" style="--d:.3s" role="timer" aria-live="off" aria-label="Cuenta regresiva para el evento">
      <div class="cifra"><b id="cd-d">0</b><span>Días</span></div>
      <div class="cifra"><b id="cd-h">0</b><span>Horas</span></div>
      <div class="cifra"><b id="cd-m">0</b><span>Min</span></div>
      <div class="cifra"><b id="cd-s">0</b><span>Seg</span></div>
    </div>
    <p class="hoy script oro" id="cd-hoy">¡Hoy es el gran día!</p>
  </div>
</section>

<!-- ================= QUÉ TE ESPERA ================= -->
<section class="sec center" aria-labelledby="t-espera">
  <div class="wrap">
    <p class="eyebrow rv">La noche</p>
    <h2 class="h2 rv" id="t-espera" style="--d:.1s">Dos momentos, <span class="oro">una celebración</span></h2>
    <div class="dos">
      <article class="tarj rv">${ICONO.musica}<h3>Gran concierto navideño</h3><p>Una velada de música para vivir juntos la Navidad.</p></article>
      <article class="tarj rv" style="--d:.12s">${ICONO.cena}<h3>Cena de fin de año</h3><p>Una cena para despedir el año en buena compañía.</p></article>
    </div>
  </div>
</section>

<!-- ================= DÓNDE ================= -->
<section class="sec center" id="donde" aria-labelledby="t-donde">
  <div class="wrap">
    <p class="eyebrow rv">Cuándo y dónde</p>
    <h2 class="h2 rv" id="t-donde" style="--d:.1s">Te esperamos en el <span class="oro">Hotel Matum</span></h2>
    <div class="lugar rv" style="--d:.2s">
      <p class="hora">6:30<small>PM</small></p>
      <h3>Salón Imperial</h3>
      <address>Hotel Matum · Santiago, República Dominicana<br>Jueves 10 de diciembre</address>
      <div class="acciones">
        <a class="btn btn-oro" target="_blank" rel="noopener noreferrer" href="https://maps.app.goo.gl/8aywiUES7PCyXR7Z9">Cómo llegar</a>
        <a class="btn btn-linea" id="calendario" target="_blank" rel="noopener noreferrer" href="%%GCAL%%">Agregar al calendario</a>
      </div>
    </div>
    <div class="mapa rv"><iframe id="mapa" title="Mapa del Hotel Matum" loading="lazy" referrerpolicy="no-referrer" src="about:blank"></iframe></div>
  </div>
</section>

<!-- ================= CONFIRMACIÓN ================= -->
<section class="sec center" id="confirmar" aria-labelledby="t-rsvp">
  <div class="wrap">
    <p class="eyebrow rv">Confirma tu asistencia</p>
    <h2 class="h2 rv" id="t-rsvp" style="--d:.1s">¿Nos <span class="oro">acompañas</span>?</h2>
    <p class="lead rv" style="--d:.2s">Confirma tu lugar para que podamos recibirte como mereces.</p>

    <form class="formu rv" id="form" data-invifty-rsvp novalidate autocomplete="off" style="--d:.25s">
      <div class="campos">
        <div class="campo">
          <label class="lb" for="nombre">Tu nombre</label>
          <input type="text" id="nombre" name="nombre" required placeholder="Nombre y apellido" autocomplete="name">
        </div>
        <fieldset class="campo" style="border:0">
          <legend>¿Asistirás?</legend>
          <div class="si-no">
            <div class="op"><input type="radio" name="asiste" id="a-si" value="si" required><span><b>Sí</b>¡Ahí estaré!</span></div>
            <div class="op"><input type="radio" name="asiste" id="a-no" value="no"><span><b>No</b>No podré asistir</span></div>
          </div>
        </fieldset>

        <div class="mas-campos" id="mas">
          <div><div class="in2">
            <div class="campo">
              <span class="lb" id="l-cant">Personas (incluyéndote)</span>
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
                <div class="chip-op"><input type="radio" name="alim" value="Alergia"><span>Alergia</span></div>
              </div>
            </div>
          </div></div>
        </div>

        <div class="campo" id="c-mensaje" style="display:none">
          <label class="lb" for="mensaje">Un mensaje (opcional)</label>
          <textarea id="mensaje" placeholder="Escribe unas palabras…"></textarea>
        </div>
        <input type="hidden" name="nota" id="nota" value="">
        <button class="btn btn-oro enviar" id="enviar" type="submit" disabled>Enviar confirmación</button>
        <p class="aviso-f" data-invifty-mensaje aria-live="polite"></p>
      </div>

      <div class="gracias" aria-live="polite">
        <svg class="check" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46"/><path d="M30 52l14 14 27-30"/></svg>
        <h3 class="script oro" id="gTitulo">¡Gracias!</h3>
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
  <div class="wrap">
    <p class="script oro rv">¡Feliz Navidad!</p>
    <p class="q rv" style="--d:.15s">Gracias por acompañarnos en esta noche especial.</p>
    <p class="cuando rv" style="--d:.3s">Jueves 10 de diciembre · 6:30 pm<br>Hotel Matum · Salón Imperial</p>
  </div>
</section>
</main>
<canvas id="confeti" aria-hidden="true"></canvas>
`;
