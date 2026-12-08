/**
 * Comportamiento de la invitación del concierto navideño.
 * JavaScript dentro de un String.raw: no usar comillas invertidas ni ${ } aquí.
 * Corre dentro del iframe aislado de la plataforma.
 */
export const GUION = String.raw`
(function () {
  'use strict';
  var d = document, R = d.documentElement;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function $(s, c) { return (c || d).querySelector(s); }
  function $$(s, c) { return [].slice.call((c || d).querySelectorAll(s)); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function azar(a, b) { return a + Math.random() * (b - a); }

  /* ---------- fondo: bokeh dorado ---------- */
  (function () {
    var b = $('#bokeh'), html = '';
    for (var i = 0; i < 18; i++) {
      var s = Math.round(azar(18, 90));
      html += '<i style="width:' + s + 'px;height:' + s + 'px;left:' + azar(-4, 100).toFixed(1) + '%;top:' + azar(0, 100).toFixed(1) +
        '%;--t:' + azar(9, 20).toFixed(1) + 's;--dx:' + Math.round(azar(-30, 30)) + 'px;--dy:' + Math.round(azar(-50, 20)) + 'px;animation-delay:-' + azar(0, 12).toFixed(1) + 's"></i>';
    }
    b.innerHTML = html;
  })();

  /* ---------- guirnalda de luces y esferas ---------- */
  function luces() {
    var c = $('#luces'); if (!c) return;
    var w = c.clientWidth, L = Math.max(96, w / 4), amp = 26, base = 8, html = '', pts = [];
    function yEn(x) { return base + amp * Math.sin(Math.PI * ((x % L) / L)); }
    for (var x = 0; x <= w; x += 6) pts.push(x.toFixed(0) + ',' + yEn(x).toFixed(1));
    html += '<svg class="hilo" viewBox="0 0 ' + w + ' 120" preserveAspectRatio="none" aria-hidden="true"><polyline points="' + pts.join(' ') + '" fill="none" stroke="rgba(232,198,90,.75)" stroke-width="1.4"/></svg>';
    for (var f = 14, k = 0; f < w; f += 28, k++) {
      html += '<span class="foco" style="left:' + (f - 4) + 'px;top:' + (yEn(f) + 2).toFixed(1) + 'px;--d:-' + ((k % 7) * 0.31).toFixed(2) + 's"></span>';
    }
    for (var s = 0; s * L + L / 2 < w; s++) {
      var cx = s * L + L / 2, h = 14 + (s % 3) * 8;
      html += '<span class="adorno" style="left:' + (cx - 11) + 'px;top:' + (yEn(cx) + 4).toFixed(1) + 'px;--h:' + h + 'px;--s:' + (20 + (s % 2) * 6) + 'px;--d:-' + (s * 0.6).toFixed(1) + 's"><i></i></span>';
    }
    c.innerHTML = html;
  }
  luces(); window.addEventListener('resize', luces);

  /* ---------- nieve dorada ---------- */
  (function () {
    var cv = $('#nieve'); if (reduce || !cv || !cv.getContext) return;
    var ctx = cv.getContext('2d'), W = 0, H = 0, dpr = Math.min(window.devicePixelRatio || 1, 2), P = [];
    function medir() { W = window.innerWidth; H = window.innerHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    function nuevo(ini) { return { x: Math.random() * W, y: ini ? Math.random() * H : -10, r: azar(1, 3.2), v: azar(.25, .8), ph: Math.random() * 6.28, o: azar(.25, .75), oro: Math.random() < .35 }; }
    medir(); for (var i = 0; i < (W < 600 ? 36 : 70); i++) P.push(nuevo(true));
    window.addEventListener('resize', medir);
    (function paso() {
      ctx.clearRect(0, 0, W, H);
      P.forEach(function (p) {
        p.ph += .01; p.y += p.v; p.x += Math.sin(p.ph) * .35;
        if (p.y > H + 6) { var n = nuevo(false); p.x = n.x; p.y = n.y; }
        ctx.beginPath(); ctx.fillStyle = p.oro ? 'rgba(255,225,130,' + p.o + ')' : 'rgba(255,255,255,' + p.o + ')'; ctx.arc(p.x, p.y, p.r, 0, 6.3); ctx.fill();
      });
      requestAnimationFrame(paso);
    })();
  })();

  /* ---------- confeti ---------- */
  function confeti(ox, oy, n) {
    if (reduce) return;
    var cv = $('#confeti'), ctx = cv.getContext('2d'), dpr = Math.min(window.devicePixelRatio || 1, 2);
    var W = window.innerWidth, H = window.innerHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var cs = ['#F2C94C', '#FFF1B8', '#FFFFFF', '#2BAE5A', '#C8921B', '#9BE3B0'], ps = [], t0 = performance.now(); n = n || 150;
    for (var i = 0; i < n; i++) {
      var a = -Math.PI / 2 + (Math.random() - .5) * 2, v = 8 + Math.random() * 11;
      ps.push({ x: ox == null ? W / 2 : ox, y: oy == null ? H * .62 : oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6, vr: (Math.random() - .5) * .4,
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

  /* ---------- intro: la esfera ---------- */
  var intro = $('#intro'), abierto = false;
  function abrir() {
    if (abierto) return; abierto = true;
    var r = $('#bola').getBoundingClientRect();
    intro.classList.add('open'); confeti(r.left + r.width / 2, r.top + r.height / 2, 110);
    setTimeout(function () {
      intro.classList.add('leave'); R.classList.remove('locked'); R.classList.add('ready');
      setTimeout(function () { intro.style.display = 'none'; }, 1100);
    }, reduce ? 50 : 1500);
  }
  R.classList.add('locked');
  $('#abrir').addEventListener('click', abrir);
  $('#bola').addEventListener('click', abrir);

  /* ---------- aparición al hacer scroll ---------- */
  var rvs = $$('.rv');
  if ('IntersectionObserver' in window) {
    var ioRv = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); ioRv.unobserve(e.target); } });
    }, { threshold: 0.14, rootMargin: '0px 0px -6% 0px' });
    rvs.forEach(function (el) { ioRv.observe(el); });
  } else { rvs.forEach(function (el) { el.classList.add('in'); }); }

  /* ---------- botón flotante ---------- */
  var fab = $('#fab'), enRsvp = false, tick = false;
  function cuadro() {
    tick = false;
    var vh = window.innerHeight, y = window.pageYOffset;
    var pasada = $('#confirmar').getBoundingClientRect().bottom < vh * 0.7;
    fab.classList.toggle('show', R.classList.contains('ready') && y > vh * 0.8 && !enRsvp && !pasada);
  }
  function alScroll() { if (!tick) { tick = true; requestAnimationFrame(cuadro); } }
  window.addEventListener('scroll', alScroll, { passive: true }); window.addEventListener('resize', alScroll);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { enRsvp = es[0].isIntersecting; alScroll(); }, { threshold: 0.25 }).observe($('#confirmar'));
  }

  /* ---------- foto del anfitrión: sin foto, queda el marco con su aviso ---------- */
  var im = $('#fotoAnfi'), aro = $('#aro');
  function revisarFoto() { aro.classList.toggle('sin', !(im.getAttribute('src') && im.complete && im.naturalWidth > 0)); }
  im.addEventListener('load', revisarFoto); im.addEventListener('error', revisarFoto); revisarFoto();

  /* ---------- cuenta regresiva ---------- */
  var objetivo = new Date('2026-12-10T18:30:00-04:00').getTime();
  var cd = { d: $('#cd-d'), h: $('#cd-h'), m: $('#cd-m'), s: $('#cd-s') };
  function poner(el, v) {
    var t = '' + v;
    if (el.textContent !== t) { el.textContent = t; if (!reduce) { el.classList.remove('t'); void el.offsetWidth; el.classList.add('t'); } }
  }
  function cuenta() {
    var ms = objetivo - Date.now();
    if (ms <= 0) {
      $('.reloj').style.display = 'none'; var h = $('#cd-hoy'); h.style.display = 'block';
      h.textContent = ms < -12 * 3600 * 1000 ? '¡Gracias por acompañarnos!' : '¡Hoy es el gran día!'; return;
    }
    var s = Math.floor(ms / 1000);
    poner(cd.d, Math.floor(s / 86400)); poner(cd.h, pad(Math.floor(s % 86400 / 3600))); poner(cd.m, pad(Math.floor(s % 3600 / 60))); poner(cd.s, pad(s % 60));
  }
  cuenta(); setInterval(cuenta, 1000);

  /* ---------- mapa ---------- */
  var mapa = $('#mapa');
  if ('IntersectionObserver' in window) {
    var ioMapa = new IntersectionObserver(function (es) {
      if (es[0].isIntersecting) { mapa.src = 'https://www.google.com/maps?q=' + encodeURIComponent('Hotel Matum, Santiago de los Caballeros') + '&output=embed'; ioMapa.disconnect(); }
    }, { rootMargin: '300px' });
    ioMapa.observe(mapa);
  }

  /* ---------- confirmación ---------- */
  var f = $('#form'), nombre = $('#nombre'), enviar = $('#enviar'), mas = $('#mas'), cm = $('#c-mensaje');
  var cant = $('#cant'), cantidad = $('#cantidad'), n = 1, MAX = 6;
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
    if (asiste() === 'si') { var al = f.querySelector('input[name=alim]:checked'); if (al) partes.push('Cena: ' + al.value); }
    var m = $('#mensaje').value.trim(); if (m) partes.push('Mensaje: ' + m);
    $('#nota').value = partes.join(' · ');
  });
  function exito() {
    var si = asiste() === 'si', nom = nombre.value.trim().split(/\s+/)[0];
    $('#gTitulo').textContent = si ? '¡Gracias, ' + nom + '!' : 'Gracias por avisarnos, ' + nom;
    $('#gTexto').textContent = si
      ? 'Tu lugar quedó reservado para ' + n + (n > 1 ? ' personas' : ' persona') + '. Te esperamos el jueves 10 de diciembre a las 6:30 pm en el Hotel Matum, Salón Imperial.'
      : 'Lamentamos que no puedas acompañarnos. ¡Feliz Navidad!';
    $('#gCal').style.display = si ? '' : 'none';
    if (si) { confeti(); }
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
