/**
 * Comportamiento de la invitación de lujo para demos de agencias.
 * JavaScript dentro de un String.raw: no usar comillas invertidas ni ${ } aquí.
 * Corre dentro del iframe aislado de la plataforma (sin acceso al exterior).
 */
export const GUION = String.raw`
(function () {
  'use strict';
  var d = document, R = d.documentElement;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function $(s, c) { return (c || d).querySelector(s); }
  function $$(s, c) { return [].slice.call((c || d).querySelectorAll(s)); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  /* ---------- letras de los nombres ---------- */
  $$('.hero h1 .n').forEach(function (el) {
    var t = el.getAttribute('data-t') || '';
    el.style.setProperty('--b', parseInt(el.getAttribute('data-b') || '0', 10) + 'ms');
    t.split('').forEach(function (c, i) {
      var s = d.createElement('span'); s.style.setProperty('--i', i); s.textContent = c; el.appendChild(s);
    });
  });

  /* ---------- sonido: una caja de música sintetizada (sin archivos) ---------- */
  var Sound = (function () {
    var ctx, master, wet, timer, on = false, step = 0, next = 0;
    var acordes = [
      [146.83, 220.00, 293.66, 369.99], [110.00, 164.81, 220.00, 277.18],
      [123.47, 185.00, 246.94, 293.66], [92.50, 138.59, 185.00, 220.00],
      [98.00, 146.83, 196.00, 246.94], [146.83, 220.00, 293.66, 369.99],
      [98.00, 146.83, 196.00, 246.94], [110.00, 164.81, 220.00, 277.18]
    ];
    var patron = [0, 1, 2, 3, 2, 1, 2, 3];
    function montar() {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 0;
      var comp = ctx.createDynamicsCompressor();
      var delay = ctx.createDelay(1.5); delay.delayTime.value = 0.42;
      var fb = ctx.createGain(); fb.gain.value = 0.38;
      wet = ctx.createGain(); wet.gain.value = 0.42;
      delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(master);
      var entrada = ctx.createGain(); entrada.connect(master); entrada.connect(delay);
      master.connect(comp); comp.connect(ctx.destination);
      Sound.entrada = entrada;
      return true;
    }
    function campana(f, t, v, largo) {
      var o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), g2 = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 2.76; g2.gain.value = 0.12;
      o.connect(g); o2.connect(g2); g2.connect(g);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + largo);
      g.connect(Sound.entrada);
      o.start(t); o2.start(t); o.stop(t + largo + 0.1); o2.stop(t + largo + 0.1);
    }
    function programar() {
      while (next < ctx.currentTime + 0.5) {
        var ac = acordes[Math.floor(step / 8) % acordes.length], i = step % 8;
        campana(ac[patron[i]] * 2, next, 0.16, 2.4);
        if (i === 0) campana(ac[0], next, 0.22, 3.6);
        if (i === 4 && (Math.floor(step / 8) % 2 === 1)) campana(ac[3] * 4, next + 0.2, 0.07, 1.8);
        next += 0.46; step++;
      }
    }
    return {
      activo: function () { return on; },
      activar: function () {
        if (!ctx && !montar()) return false;
        if (ctx.resume) ctx.resume();
        on = true; next = ctx.currentTime + 0.1;
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.linearRampToValueAtTime(0.55, ctx.currentTime + 1.6);
        clearInterval(timer); timer = setInterval(programar, 120); programar();
        return true;
      },
      apagar: function () {
        on = false; clearInterval(timer);
        if (ctx) { master.gain.cancelScheduledValues(ctx.currentTime); master.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.6); }
      },
      brillo: function () {
        if (!on || !ctx) return;
        var t = ctx.currentTime + 0.02;
        [587.33, 739.99, 880, 1174.66].forEach(function (f, i) { campana(f, t + i * 0.11, 0.14, 2.2); });
      }
    };
  })();
  var btnSnd = $('#snd');
  function pintarSnd() { btnSnd.setAttribute('aria-pressed', Sound.activo() ? 'true' : 'false'); }
  btnSnd.addEventListener('click', function () {
    btnSnd.classList.remove('hint');
    if (Sound.activo()) Sound.apagar(); else Sound.activar();
    pintarSnd();
  });
  d.addEventListener('visibilitychange', function () { if (d.hidden && Sound.activo()) { Sound.apagar(); pintarSnd(); } });

  /* ---------- intro: el sobre ---------- */
  var intro = $('#intro'), abierto = false;
  function abrir(conMusica) {
    if (abierto) return; abierto = true;
    if (conMusica) { Sound.activar(); pintarSnd(); }
    intro.classList.add('open');
    setTimeout(function () {
      intro.classList.add('leave');
      R.classList.remove('locked'); R.classList.add('ready');
      if (!Sound.activo() && !reduce) btnSnd.classList.add('hint');
      setTimeout(function () { intro.style.display = 'none'; }, 1100);
    }, reduce ? 50 : 2300);
  }
  R.classList.add('locked');
  $('#abrirMusica').addEventListener('click', function () { abrir(true); });
  $('#abrirSilencio').addEventListener('click', function () { abrir(false); });
  $('#sello').addEventListener('click', function () { abrir(false); });

  /* ---------- aparición al hacer scroll ---------- */
  var rvs = $$('.rv');
  if ('IntersectionObserver' in window) {
    var ioRv = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); ioRv.unobserve(e.target); } });
    }, { threshold: 0.14, rootMargin: '0px 0px -6% 0px' });
    rvs.forEach(function (el) { ioRv.observe(el); });
  } else { rvs.forEach(function (el) { el.classList.add('in'); }); }

  /* ---------- scroll: parallax y botón flotante ---------- */
  var fab = $('#fab'), enRsvp = false, visor = $('#visor'), tick = false;
  var paralax = $$('[data-par]');
  function cuadro() {
    tick = false;
    var vh = window.innerHeight, y = window.pageYOffset;
    if (!reduce) {
      paralax.forEach(function (el) {
        var r = el.parentElement.getBoundingClientRect();
        if (r.bottom < -120 || r.top > vh + 120) return;
        var c = (r.top + r.height / 2) - vh / 2;
        el.style.transform = 'translate3d(0,' + (c * -parseFloat(el.getAttribute('data-par'))).toFixed(1) + 'px,0)';
      });
    }
    var pasada = $('#confirmar').getBoundingClientRect().bottom < vh * 0.7;
    var mostrar = R.classList.contains('ready') && y > vh * 0.8 && !enRsvp && !pasada && !visor.classList.contains('on');
    fab.classList.toggle('show', mostrar);
  }
  function alScroll() { if (!tick) { tick = true; requestAnimationFrame(cuadro); } }
  window.addEventListener('scroll', alScroll, { passive: true });
  window.addEventListener('resize', alScroll);
  cuadro();
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { enRsvp = es[0].isIntersecting; alScroll(); }, { threshold: 0.25 }).observe($('#confirmar'));
  }

  /* ---------- cuenta regresiva ---------- */
  var objetivo = new Date('%%FECHA_ISO%%').getTime();
  var cd = { d: $('#cd-d'), h: $('#cd-h'), m: $('#cd-m'), s: $('#cd-s') };
  function poner(el, v) {
    var t = '' + v;
    if (el.textContent !== t) { el.textContent = t; if (!reduce) { el.classList.remove('t'); void el.offsetWidth; el.classList.add('t'); } }
  }
  function cuenta() {
    var ms = objetivo - Date.now();
    if (isNaN(ms)) return;
    if (ms <= 0) { $('.reloj').style.display = 'none'; $('#cd-hoy').style.display = 'block'; return; }
    var s = Math.floor(ms / 1000);
    poner(cd.d, Math.floor(s / 86400)); poner(cd.h, pad(Math.floor(s % 86400 / 3600)));
    poner(cd.m, pad(Math.floor(s % 3600 / 60))); poner(cd.s, pad(s % 60));
  }
  cuenta(); setInterval(cuenta, 1000);

  /* ---------- pétalos ---------- */
  (function () {
    var cv = $('#petalos'); if (reduce || !cv || !cv.getContext) return;
    var ctx = cv.getContext('2d'), W = 0, H = 0, dpr = Math.min(window.devicePixelRatio || 1, 2), P = [], raf = 0;
    var cols = ['rgba(244,238,227,.88)', 'rgba(233,211,203,.88)', 'rgba(224,200,148,.8)', 'rgba(160,178,155,.75)'];
    function medir() { var r = cv.getBoundingClientRect(); W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    function nuevo(ini) {
      return { x: Math.random() * W, y: ini ? Math.random() * H : -20, s: 5 + Math.random() * 7, r: Math.random() * 6.28,
        vr: (Math.random() - .5) * .03, vx: (Math.random() - .5) * .35, vy: .32 + Math.random() * .6, ph: Math.random() * 6.28,
        c: cols[Math.floor(Math.random() * cols.length)] };
    }
    function llenar() { P = []; var n = W < 600 ? 16 : 30; for (var i = 0; i < n; i++) P.push(nuevo(true)); }
    function pintar() {
      ctx.clearRect(0, 0, W, H);
      P.forEach(function (p) {
        p.ph += .012; p.x += p.vx + Math.sin(p.ph) * .45; p.y += p.vy; p.r += p.vr;
        if (p.y > H + 24 || p.x < -30 || p.x > W + 30) { var n = nuevo(false); p.x = n.x; p.y = n.y; }
        var s = p.s;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.scale(1, Math.cos(p.ph * 1.3) * .5 + .6); ctx.fillStyle = p.c;
        ctx.beginPath(); ctx.moveTo(0, -s);
        ctx.bezierCurveTo(s * .9, -s * .6, s * .8, s * .7, 0, s);
        ctx.bezierCurveTo(-s * .8, s * .7, -s * .9, -s * .6, 0, -s);
        ctx.fill(); ctx.restore();
      });
      raf = requestAnimationFrame(pintar);
    }
    medir(); llenar();
    window.addEventListener('resize', function () { medir(); llenar(); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        if (es[0].isIntersecting) { if (!raf) raf = requestAnimationFrame(pintar); } else { cancelAnimationFrame(raf); raf = 0; }
      }).observe($('#inicio'));
    } else { raf = requestAnimationFrame(pintar); }
  })();

  /* ---------- cuándo y dónde: pestañas y mapa ---------- */
  var tabs = $$('.tab'), tg = $('#tg'), mapa = $('#mapa'), mapaVisto = false, actual = 0;
  function colocar() { var t = tabs[actual]; tg.style.width = t.offsetWidth + 'px'; tg.style.transform = 'translateX(' + (t.offsetLeft - 5) + 'px)'; }
  function cargarMapa() {
    if (!mapaVisto) return;
    var q = $('#' + tabs[actual].getAttribute('aria-controls')).getAttribute('data-mapa');
    mapa.src = 'https://www.google.com/maps?q=' + encodeURIComponent(q) + '&output=embed';
  }
  function elegir(i, foco) {
    actual = i;
    tabs.forEach(function (t, j) {
      var on = i === j, p = $('#' + t.getAttribute('aria-controls'));
      t.setAttribute('aria-selected', on ? 'true' : 'false'); t.tabIndex = on ? 0 : -1;
      p.classList.toggle('on', on); if (on) p.removeAttribute('hidden'); else p.setAttribute('hidden', '');
    });
    colocar(); cargarMapa(); if (foco) tabs[i].focus();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { elegir(i); });
    t.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); elegir((i + 1) % tabs.length, true); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); elegir((i + tabs.length - 1) % tabs.length, true); }
    });
  });
  colocar(); window.addEventListener('resize', colocar);
  if (d.fonts && d.fonts.ready) d.fonts.ready.then(colocar);
  if ('IntersectionObserver' in window) {
    var ioMapa = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { mapaVisto = true; cargarMapa(); ioMapa.disconnect(); } }, { rootMargin: '300px' });
    ioMapa.observe(mapa);
  }

  /* ---------- programa: acordeón ---------- */
  $$('.ag > button').forEach(function (b) {
    b.addEventListener('click', function () {
      var li = b.parentElement, on = li.classList.toggle('abre'); b.setAttribute('aria-expanded', on ? 'true' : 'false');
    });
  });
  var primero = $('.ag > button'); if (primero) { primero.parentElement.classList.add('abre'); primero.setAttribute('aria-expanded', 'true'); }

  /* ---------- vestimenta ---------- */
  var cols = $$('.col'), nota = $('#notaColor');
  cols.forEach(function (c) {
    c.addEventListener('click', function () {
      cols.forEach(function (o) { o.classList.toggle('sel', o === c); });
      nota.style.opacity = 0;
      setTimeout(function () { nota.textContent = c.getAttribute('data-n'); nota.style.opacity = 1; }, 160);
    });
  });

  /* ---------- galería y visor ---------- */
  var carril = $('#carril'), barra = $('#gBarra');
  function progreso() {
    var max = carril.scrollWidth - carril.clientWidth; if (max <= 0) return;
    var p = carril.scrollLeft / max; barra.style.marginLeft = (p * 70) + '%';
  }
  carril.addEventListener('scroll', progreso, { passive: true });
  function pasar(dir) { carril.scrollBy({ left: dir * carril.clientWidth * 0.7, behavior: reduce ? 'auto' : 'smooth' }); }
  $('#gAnt').addEventListener('click', function () { pasar(-1); });
  $('#gSig').addEventListener('click', function () { pasar(1); });
  progreso();

  var fotos = $$('.g img'), vImg = $('#vImg'), vCuenta = $('#vCuenta'), vi = 0, abridor = null, x0 = null;
  function mostrar(i) {
    vi = (i + fotos.length) % fotos.length;
    var f = fotos[vi];
    if (!reduce) vImg.classList.add('cambia');
    setTimeout(function () {
      vImg.src = f.currentSrc || f.src; vImg.alt = f.alt; vCuenta.textContent = (vi + 1) + ' / ' + fotos.length;
      vImg.classList.remove('cambia');
    }, reduce ? 0 : 180);
  }
  function abrirVisor(i, desde) {
    abridor = desde; visor.classList.add('on'); R.classList.add('locked');
    var f = fotos[i]; vi = i; vImg.src = f.currentSrc || f.src; vImg.alt = f.alt; vCuenta.textContent = (i + 1) + ' / ' + fotos.length;
    requestAnimationFrame(function () { visor.classList.add('vis'); $('#vCerrar').focus(); });
    alScroll();
  }
  function cerrarVisor() {
    visor.classList.remove('vis');
    setTimeout(function () { visor.classList.remove('on'); R.classList.remove('locked'); if (abridor) abridor.focus(); alScroll(); }, reduce ? 0 : 320);
  }
  $$('.g').forEach(function (b, i) { b.addEventListener('click', function () { abrirVisor(i, b); }); });
  $('#vCerrar').addEventListener('click', cerrarVisor);
  $('#vAnt').addEventListener('click', function () { mostrar(vi - 1); });
  $('#vSig').addEventListener('click', function () { mostrar(vi + 1); });
  visor.addEventListener('click', function (e) { if (e.target === visor) cerrarVisor(); });
  visor.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
  visor.addEventListener('touchend', function (e) {
    if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 50) mostrar(vi + (dx < 0 ? 1 : -1));
  });
  d.addEventListener('keydown', function (e) {
    if (!visor.classList.contains('on')) return;
    if (e.key === 'Escape') cerrarVisor();
    else if (e.key === 'ArrowRight') mostrar(vi + 1);
    else if (e.key === 'ArrowLeft') mostrar(vi - 1);
    else if (e.key === 'Tab') {
      var foc = [$('#vCerrar'), $('#vAnt'), $('#vSig')], i = foc.indexOf(d.activeElement);
      e.preventDefault(); foc[(i + (e.shiftKey ? foc.length - 1 : 1)) % foc.length].focus();
    }
  });

  /* ---------- copiar la cuenta ---------- */
  var bCopiar = $('#copiar'), tarjeta = $('#tarjeta'), txtCopiar = bCopiar.textContent;
  function copiarTexto(t) {
    function viejo() {
      var a = d.createElement('textarea'); a.value = t; a.setAttribute('readonly', ''); a.style.cssText = 'position:fixed;opacity:0;top:0';
      d.body.appendChild(a); a.select(); var ok = false; try { ok = d.execCommand('copy'); } catch (e) {} d.body.removeChild(a); return ok;
    }
    // El iframe aislado no tiene permiso para la API del portapapeles: primero el método clásico.
    if (viejo()) return Promise.resolve(true);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(t).then(function () { return true; }, function () { return false; });
    }
    return Promise.resolve(false);
  }
  bCopiar.addEventListener('click', function () {
    copiarTexto($('#cuenta').textContent.replace(/\s+/g, '')).then(function (ok) {
      bCopiar.textContent = ok ? '¡Copiado!' : 'Cuenta: ' + $('#cuenta').textContent;
      tarjeta.classList.add('sel');
      setTimeout(function () { bCopiar.textContent = txtCopiar; tarjeta.classList.remove('sel'); }, 2200);
    });
  });

  /* ---------- confeti ---------- */
  function confeti() {
    if (reduce) return;
    var cv = $('#confeti'), ctx = cv.getContext('2d'), dpr = Math.min(window.devicePixelRatio || 1, 2);
    var W = window.innerWidth, H = window.innerHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var cs = ['#E0C894', '#B08D57', '#E9D3CB', '#A9B9C4', '#8FA08A', '#FBF8F2'], ps = [], t0 = performance.now();
    for (var i = 0; i < 150; i++) {
      var a = -Math.PI / 2 + (Math.random() - .5) * 1.5, v = 9 + Math.random() * 11;
      ps.push({ x: W / 2, y: H * .62, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6, vr: (Math.random() - .5) * .4,
        w: 6 + Math.random() * 7, h: 3 + Math.random() * 5, c: cs[i % cs.length], o: Math.random() < .3 });
    }
    (function paso(t) {
      var e = t - t0; ctx.clearRect(0, 0, W, H);
      ps.forEach(function (p) {
        p.vy += .28; p.vx *= .992; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.globalAlpha = Math.max(0, 1 - e / 3400); ctx.fillStyle = p.c;
        if (p.o) { ctx.beginPath(); ctx.arc(0, 0, p.h, 0, 6.3); ctx.fill(); } else { ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); }
        ctx.restore();
      });
      if (e < 3400) requestAnimationFrame(paso); else ctx.clearRect(0, 0, W, H);
    })(t0);
  }

  /* ---------- confirmación ---------- */
  var f = $('#form'), nombre = $('#nombre'), enviar = $('#enviar'), mas = $('#mas'), cm = $('#c-mensaje');
  var cant = $('#cant'), cantidad = $('#cantidad'), n = 1, MAX = 4;
  function asiste() { var r = f.querySelector('input[name=asiste]:checked'); return r ? r.value : ''; }
  function valida() { enviar.disabled = !(nombre.value.trim().length > 1 && asiste() !== ''); }
  f.addEventListener('input', valida);
  f.addEventListener('change', function () {
    var a = asiste(); mas.classList.toggle('on', a === 'si'); cm.style.display = a ? 'block' : 'none';
    if (a === 'no') { n = 1; cant.textContent = '1'; cantidad.value = '1'; }
    valida();
  });
  function ajustar(v) { n = Math.max(1, Math.min(MAX, n + v)); cant.textContent = n; cantidad.value = n; }
  $('#menos').addEventListener('click', function () { ajustar(-1); });
  $('#mas-p').addEventListener('click', function () { ajustar(1); });
  f.addEventListener('submit', function () {
    var partes = [];
    if (asiste() === 'si') {
      var al = f.querySelector('input[name=alim]:checked'); if (al) partes.push('Cena: ' + al.value);
      var c = $('#cancion').value.trim(); if (c) partes.push('Canción: ' + c);
    }
    var m = $('#mensaje').value.trim(); if (m) partes.push('Mensaje: ' + m);
    $('#nota').value = partes.join(' · ');
  });
  function exito() {
    var si = asiste() === 'si', nom = nombre.value.trim().split(/\s+/)[0];
    $('#gTitulo').textContent = si ? '¡Qué alegría, ' + nom + '!' : 'Gracias por avisarnos, ' + nom;
    $('#gTexto').textContent = si
      ? 'Tu lugar quedó reservado para ' + n + (n > 1 ? ' personas' : ' persona') + '. Te esperamos el %%FECHA_LARGA%% a las 4:30 PM.'
      : 'Te vamos a extrañar. Gracias por escribirnos; te llevaremos en el corazón.';
    $('#gCal').style.display = si ? '' : 'none';
    if (si) { confeti(); Sound.brillo(); }
    var g = $('.gracias'); if (g.scrollIntoView) g.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
  }
  if ('MutationObserver' in window) {
    new MutationObserver(function () {
      var e = f.getAttribute('data-invifty-estado');
      if (e === 'ok') exito(); else if (e === 'enviando') enviar.disabled = true; else if (e === 'error') enviar.disabled = false;
    }).observe(f, { attributes: true, attributeFilter: ['data-invifty-estado'] });
  }
  $('#cambiar').addEventListener('click', function () { f.removeAttribute('data-invifty-estado'); valida(); });
  valida();

  $$('a[href^="#"]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var t = $(a.getAttribute('href')); if (!t) return; e.preventDefault();
      t.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    });
  });
})();
`;
