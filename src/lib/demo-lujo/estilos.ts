/**
 * Estilos de la invitación de lujo para demos de agencias.
 * Es CSS dentro de un String.raw: no usar comillas invertidas ni ${ } aquí.
 */
export const ESTILOS = String.raw`
:root{
  --papel:#FBF8F2; --marfil:#F4EEE3; --tinta:#1F2B25; --tinta-suave:#55625A;
  --salvia:#7F917C; --salvia-hondo:#33453B; --oro:#B08D57; --oro-claro:#E0C894; --rubor:#E9D3CB;
  --serif:'Cormorant Garamond',Georgia,'Times New Roman',serif;
  --script:'Pinyon Script','Snell Roundhand',cursive;
  --ease:cubic-bezier(.22,.8,.24,1);
}
*{box-sizing:border-box;margin:0;padding:0}
html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}
html.locked,html.locked body{overflow:hidden;height:100%}
body{background:var(--papel);color:var(--tinta);font-family:var(--serif);font-size:19px;line-height:1.6;-webkit-font-smoothing:antialiased;overflow-x:hidden;font-variant-numeric:lining-nums}
img{display:block;max-width:100%;height:auto}
button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;-webkit-tap-highlight-color:transparent}
a{color:inherit}
:focus-visible{outline:2px solid var(--oro);outline-offset:3px;border-radius:4px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.script{font-family:var(--script);font-weight:400;line-height:1.05}
.eyebrow{font-size:12.5px;letter-spacing:.34em;text-transform:uppercase;color:var(--oro);font-weight:600}
.wrap{width:min(100% - 40px,1040px);margin-inline:auto}
section{position:relative}
.sec{padding:clamp(72px,12vw,140px) 0}
.h2{font-size:clamp(38px,7vw,64px);font-weight:400;line-height:1.08;margin:14px 0 18px}
.h2 em{font-style:italic;color:var(--salvia-hondo)}
.lead{max-width:34em;color:var(--tinta-suave);font-size:clamp(19px,2.4vw,22px)}
.center{text-align:center}.center .lead{margin-inline:auto}
.orn{display:flex;align-items:center;justify-content:center;gap:14px;color:var(--oro);margin:22px 0}
.orn::before,.orn::after{content:"";height:1px;width:64px;background:linear-gradient(90deg,transparent,currentColor)}
.orn::after{transform:scaleX(-1)}
.orn svg{width:18px;height:18px}

/* ---------- aparición al hacer scroll ---------- */
.js .rv{opacity:0;transform:translateY(28px);transition:opacity 1s var(--ease),transform 1s var(--ease);transition-delay:var(--d,0s)}
.js .rv.in{opacity:1;transform:none}
.js .rv.zoom{transform:scale(.94)}

/* ---------- INTRO: el sobre ---------- */
#intro{position:fixed;inset:0;z-index:100;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(22px,5vh,44px);padding:24px;
  background:radial-gradient(120% 90% at 50% 30%,#2A3B32 0%,#16201B 62%,#0E1511 100%);color:var(--marfil);text-align:center;
  transition:opacity .9s ease,transform 1.2s var(--ease),visibility 0s .95s}
#intro.leave{opacity:0;transform:scale(1.12);visibility:hidden;pointer-events:none}
#intro .frame{position:absolute;inset:14px;border:1px solid rgba(224,200,148,.28);pointer-events:none}
#intro .frame::after{content:"";position:absolute;inset:6px;border:1px solid rgba(224,200,148,.12)}
.intro-top{font-size:13px;letter-spacing:.4em;text-transform:uppercase;color:var(--oro-claro);opacity:.9}
.env{position:relative;width:min(78vw,340px);aspect-ratio:3/2;perspective:1100px;filter:drop-shadow(0 30px 40px rgba(0,0,0,.45));animation:flota 5s ease-in-out infinite}
@keyframes flota{50%{transform:translateY(-8px)}}
.env>*{position:absolute;inset:0}
.env .back{background:linear-gradient(160deg,#EFE6D6,#E2D6C0);border-radius:4px}
.env .card{inset:6% 6% 6%;background:var(--papel);border-radius:3px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;color:var(--tinta);
  box-shadow:0 2px 10px rgba(0,0,0,.15);transition:transform 1s var(--ease) .55s;border:1px solid rgba(176,141,87,.35);z-index:1}
.env .card .script{font-size:clamp(30px,9vw,44px);color:var(--salvia-hondo)}
.env .card small{font-size:11px;letter-spacing:.38em;text-transform:uppercase;color:var(--oro)}
.env .front{z-index:2;background:linear-gradient(170deg,#F7F0E2,#E8DDC7);clip-path:polygon(0 0,50% 56%,100% 0,100% 100%,0 100%);border-radius:4px}
.env .flap{z-index:3;background:linear-gradient(180deg,#F1E8D6,#E4D8C0);clip-path:polygon(0 0,100% 0,50% 62%);transform-origin:50% 0;transition:transform .8s var(--ease),z-index 0s .35s;border-radius:4px 4px 0 0}
.env .seal{inset:auto;left:50%;top:50%;width:62px;height:62px;margin:-18px 0 0 -31px;border-radius:50%;z-index:4;
  background:radial-gradient(circle at 35% 30%,#E8D3A2,#B08D57 60%,#8A6B3A);color:#3A2C12;font-family:var(--script);font-size:25px;line-height:62px;text-align:center;
  box-shadow:0 4px 12px rgba(0,0,0,.4),inset 0 -3px 6px rgba(0,0,0,.25);transition:transform .5s var(--ease),opacity .4s;cursor:pointer}
.env .seal::after{content:"";position:absolute;inset:-9px;border-radius:50%;border:1px solid rgba(224,200,148,.55);animation:pulso 2.4s ease-out infinite}
@keyframes pulso{0%{transform:scale(.85);opacity:.9}100%{transform:scale(1.5);opacity:0}}
#intro.open .flap{transform:rotateX(180deg);z-index:0}
#intro.open .card{transform:translateY(-62%)}
#intro.open .seal{transform:scale(.2);opacity:0}
#intro.open .env{animation:none}
.intro-para{font-size:20px;font-style:italic;color:var(--oro-claro);min-height:1.6em}
.intro-actions{display:flex;flex-direction:column;align-items:center;gap:10px;transition:opacity .4s}
#intro.open .intro-actions{opacity:0;pointer-events:none}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:48px;padding:0 30px;border-radius:999px;font-size:13px;letter-spacing:.24em;text-transform:uppercase;font-weight:600;transition:transform .3s var(--ease),background .3s,color .3s,box-shadow .3s;text-decoration:none}
.btn:active{transform:scale(.97)}
.btn-oro{background:linear-gradient(135deg,#E0C894,#B08D57);color:#2A2010;box-shadow:0 8px 26px rgba(176,141,87,.35)}
.btn-oro:hover{box-shadow:0 12px 34px rgba(176,141,87,.5);transform:translateY(-2px)}
.btn-linea{border:1px solid currentColor}
.btn-linea:hover{background:rgba(176,141,87,.12)}
.link-suave{min-height:44px;padding:0 14px;font-size:13px;letter-spacing:.2em;text-transform:uppercase;color:rgba(244,238,227,.7);text-decoration:underline;text-underline-offset:5px}

/* ---------- barra flotante ---------- */
.fab{position:fixed;z-index:60;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));display:flex;gap:10px;align-items:center}
.pill{min-height:48px;padding:0 22px;border-radius:999px;background:rgba(251,248,242,.92);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);color:var(--tinta);box-shadow:0 8px 28px rgba(31,43,37,.22);border:1px solid rgba(176,141,87,.4);font-size:12.5px;letter-spacing:.22em;text-transform:uppercase;font-weight:600;
  transition:transform .5s var(--ease),opacity .4s;opacity:0;transform:translateY(24px);pointer-events:none;text-decoration:none;display:inline-flex;align-items:center}
.pill.show{opacity:1;transform:none;pointer-events:auto}
.snd{position:fixed;z-index:60;top:calc(14px + env(safe-area-inset-top));right:14px;width:48px;height:48px;border-radius:50%;background:rgba(20,28,24,.55);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);color:var(--marfil);border:1px solid rgba(224,200,148,.45);display:grid;place-items:center;opacity:0;transition:opacity .6s,background .3s}
html.ready .snd{opacity:1}
.snd svg{width:22px;height:22px}
.snd.hint{animation:aviso 1.6s ease-out 3}
@keyframes aviso{0%{box-shadow:0 0 0 0 rgba(224,200,148,.7)}100%{box-shadow:0 0 0 22px rgba(224,200,148,0)}}
.snd .on{display:none}.snd[aria-pressed=true] .on{display:block}.snd[aria-pressed=true] .off{display:none}
.snd[aria-pressed=true]{background:var(--oro);color:#2A2010}

/* ---------- HERO ---------- */
.hero{min-height:100svh;display:flex;flex-direction:column;justify-content:flex-end;overflow:hidden;color:var(--marfil);isolation:isolate}
.hero .bg{position:absolute;inset:-6% 0 -6%;z-index:-2}
.hero .bg img{width:100%;height:100%;object-fit:cover;object-position:50% 22%;transform:scale(1.14);transition:transform 9s var(--ease)}
html.ready .hero .bg img{transform:scale(1.02)}
.hero::before{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(180deg,rgba(20,28,24,.5) 0%,rgba(20,28,24,.05) 28%,rgba(20,28,24,.2) 50%,rgba(14,21,17,.88) 100%)}
#petalos{position:absolute;inset:0;z-index:0;pointer-events:none;width:100%;height:100%}
.hero .top{text-shadow:0 1px 14px rgba(0,0,0,.55);position:absolute;top:calc(22px + env(safe-area-inset-top));left:0;right:0;text-align:center;font-size:13px;letter-spacing:.42em;text-transform:uppercase;color:var(--oro-claro)}
.hero .para{display:inline-block;margin-top:14px;padding:6px 18px;border:1px solid rgba(224,200,148,.5);border-radius:999px;font-size:15px;letter-spacing:.06em;text-transform:none;font-style:italic;color:var(--marfil);background:rgba(14,21,17,.35);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
.hero .box{position:relative;z-index:1;text-align:center;padding:0 20px clamp(42px,9vh,84px)}
.hero h1{font-weight:400}
.hero h1 .n{display:block;font-family:var(--script);font-size:clamp(76px,22vw,170px);line-height:.92;text-shadow:0 4px 40px rgba(0,0,0,.45)}
.hero h1 .y{display:block;font-size:clamp(26px,5vw,38px);font-style:italic;color:var(--oro-claro);margin:2px 0 -4px}
.hero h1 .n span{display:inline-block;opacity:0;transform:translateY(40px) rotate(4deg);filter:blur(6px)}
html.ready .hero h1 .n span{animation:letra 1.1s var(--ease) forwards;animation-delay:calc(var(--i)*70ms + var(--b,0ms))}
@keyframes letra{to{opacity:1;transform:none;filter:none}}
.hero .fecha{margin-top:clamp(18px,3vh,30px);font-size:clamp(16px,3.4vw,22px);letter-spacing:.38em;text-transform:uppercase;opacity:0;transition:opacity 1.2s ease 1.6s}
.hero .sitio{margin-top:6px;font-style:italic;font-size:clamp(18px,3vw,22px);color:var(--oro-claro);opacity:0;transition:opacity 1.2s ease 1.9s}
html.ready .hero .fecha,html.ready .hero .sitio{opacity:1}
.scroll{margin:clamp(24px,5vh,44px) auto 0;width:28px;height:46px;border:1.5px solid rgba(244,238,227,.6);border-radius:16px;position:relative;opacity:0;transition:opacity 1s ease 2.4s}
html.ready .scroll{opacity:1}
.scroll::after{content:"";position:absolute;left:50%;top:9px;width:4px;height:8px;margin-left:-2px;border-radius:2px;background:var(--oro-claro);animation:rueda 1.8s ease-in-out infinite}
@keyframes rueda{0%{transform:translateY(0);opacity:1}70%{transform:translateY(16px);opacity:0}100%{opacity:0}}

@media(min-width:900px){
  .hero .bg img{object-position:50% 24%}
  .hero h1{display:flex;align-items:baseline;justify-content:center;gap:.28em;flex-wrap:nowrap}
  .hero h1 .n{font-size:clamp(96px,9.5vw,150px)}
  .hero h1 .y{margin:0}
  .hero .box{padding-bottom:clamp(36px,7vh,64px)}
}

/* ---------- Cuenta regresiva ---------- */
.contar{background:var(--marfil);overflow:hidden}
.contar::before{content:"";position:absolute;inset:0;background:radial-gradient(60% 80% at 50% 0%,rgba(176,141,87,.14),transparent 70%)}
.reloj{display:grid;grid-template-columns:repeat(4,1fr);gap:clamp(8px,2.4vw,22px);max-width:640px;margin:44px auto 0}
.cifra{background:var(--papel);border:1px solid rgba(176,141,87,.35);border-radius:14px;padding:clamp(14px,3vw,26px) 4px;text-align:center;position:relative;box-shadow:0 14px 34px -18px rgba(31,43,37,.35);overflow:hidden}
.cifra::after{content:"";position:absolute;left:0;right:0;top:50%;height:1px;background:rgba(176,141,87,.25)}
.cifra b{display:block;font-size:clamp(36px,9vw,64px);font-weight:500;line-height:1;font-variant-numeric:lining-nums tabular-nums;color:var(--salvia-hondo)}
.cifra b.t{animation:cae .45s var(--ease)}
@keyframes cae{from{transform:translateY(-55%);opacity:0}to{transform:none;opacity:1}}
.cifra span{display:block;margin-top:8px;font-size:11.5px;letter-spacing:.26em;text-transform:uppercase;color:var(--tinta-suave)}
.hoy{display:none;font-size:clamp(34px,7vw,56px);color:var(--salvia-hondo);margin-top:30px}

/* ---------- Historia ---------- */
.historia .grid{display:grid;gap:clamp(36px,7vw,72px);margin-top:54px}
.hist{position:relative;padding-left:44px}
.hist::before{content:"";position:absolute;left:11px;top:6px;bottom:-60px;width:1px;background:rgba(176,141,87,.3)}
.hist:last-child::before{display:none}
.hist::after{content:"";position:absolute;left:0;top:6px;width:23px;height:23px;border-radius:50%;background:var(--papel);border:1px solid var(--oro);box-shadow:inset 0 0 0 5px var(--papel),inset 0 0 0 12px var(--oro);transform:scale(.4);opacity:0;transition:all .8s var(--ease) .2s}
.hist.in::after{transform:none;opacity:1}
.hist h3{font-size:clamp(26px,4.4vw,34px);font-weight:500;line-height:1.2;margin:4px 0 8px}
.hist p{color:var(--tinta-suave)}
.hist .año{font-size:12.5px;letter-spacing:.3em;text-transform:uppercase;color:var(--oro);font-weight:600}
@media(min-width:900px){
  .historia .grid{grid-template-columns:1fr 1fr;grid-auto-flow:dense;column-gap:clamp(80px,10vw,140px)}
  .hist{padding-left:0}.hist::before,.hist::after{display:none}
}
.foto-marco{position:relative;border-radius:200px 200px 10px 10px;overflow:hidden;aspect-ratio:3/4;box-shadow:0 30px 60px -30px rgba(31,43,37,.5)}
.foto-marco img{width:100%;height:112%;object-fit:cover;position:absolute;left:0;top:-6%}
.foto-marco::after{content:"";position:absolute;inset:10px;border:1px solid rgba(251,248,242,.7);border-radius:190px 190px 6px 6px;pointer-events:none}
.hist-foto{width:min(78%,360px);margin:0 auto}
@media(min-width:900px){.hist-foto{width:min(100%,430px)}.historia .cols{display:grid;grid-template-columns:5fr 6fr;gap:clamp(48px,8vw,110px);align-items:center}.historia .grid{grid-template-columns:1fr;margin-top:0;row-gap:56px}}

/* ---------- Banda cinematográfica ---------- */
.banda{height:clamp(360px,70vh,640px);overflow:hidden;color:var(--marfil);display:grid;place-items:center;text-align:center;isolation:isolate}
.banda img{position:absolute;inset:-14% 0;width:100%;height:128%;object-fit:cover;z-index:-2}
.banda::before{content:"";position:absolute;inset:0;background:rgba(14,21,17,.5);z-index:-1}
.banda p{font-family:var(--script);font-size:clamp(40px,9vw,92px);line-height:1.15;padding:0 24px;text-shadow:0 4px 30px rgba(0,0,0,.4)}
.banda small{display:block;margin-top:14px;font-family:var(--serif);font-size:13px;letter-spacing:.4em;text-transform:uppercase;color:var(--oro-claro)}

/* ---------- Cuándo y dónde ---------- */
.donde{background:var(--marfil)}
.tabs{display:inline-flex;margin-top:34px;padding:5px;border-radius:999px;background:var(--papel);border:1px solid rgba(176,141,87,.35);position:relative}
.tab{position:relative;z-index:1;min-height:46px;padding:0 clamp(18px,4vw,34px);border-radius:999px;font-size:12.5px;letter-spacing:.24em;text-transform:uppercase;font-weight:600;color:var(--tinta-suave);transition:color .35s}
.tab[aria-selected=true]{color:#2A2010}
.tabs .tg{position:absolute;top:5px;bottom:5px;left:5px;border-radius:999px;background:linear-gradient(135deg,#E0C894,#B08D57);transition:transform .5s var(--ease),width .5s var(--ease)}
.lugar{display:none;margin-top:38px;animation:entra .7s var(--ease)}
.lugar.on{display:block}
@keyframes entra{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
.lugar .hora{font-size:clamp(54px,12vw,96px);font-weight:300;line-height:1;color:var(--salvia-hondo)}
.lugar .hora small{font-size:.32em;letter-spacing:.2em;margin-left:8px;color:var(--oro)}
.lugar h3{font-size:clamp(28px,5vw,40px);font-weight:500;margin:10px 0 4px}
.lugar address{font-style:normal;color:var(--tinta-suave);max-width:28em;margin:0 auto}
.acciones{display:flex;flex-wrap:wrap;gap:12px;justify-content:center;margin-top:26px}
.mapa{margin:40px auto 0;max-width:760px;border-radius:18px;overflow:hidden;border:1px solid rgba(176,141,87,.35);box-shadow:0 24px 50px -28px rgba(31,43,37,.5);aspect-ratio:16/9;background:#E7E1D3}
.mapa iframe{width:100%;height:100%;border:0;filter:saturate(.7) sepia(.15)}

/* ---------- Programa ---------- */
.programa{background:var(--salvia-hondo);color:var(--marfil);overflow:hidden}
.programa::before{content:"";position:absolute;inset:0;background:radial-gradient(70% 60% at 85% 10%,rgba(224,200,148,.18),transparent 60%),radial-gradient(50% 50% at 5% 95%,rgba(233,211,203,.1),transparent 60%)}
.programa .h2 em{color:var(--oro-claro)}.programa .lead{color:rgba(244,238,227,.75)}
.agenda{max-width:720px;margin:48px auto 0;position:relative;list-style:none}
.agenda::before{content:"";position:absolute;left:78px;top:14px;bottom:14px;width:1px;background:linear-gradient(180deg,transparent,rgba(224,200,148,.5) 10%,rgba(224,200,148,.5) 90%,transparent)}
.ag{position:relative}
.ag>button{display:grid;grid-template-columns:62px 34px 1fr 28px;align-items:center;width:100%;text-align:left;min-height:68px;padding:10px 4px;gap:0}
.ag .h{font-size:20px;font-weight:600;color:var(--oro-claro);font-variant-numeric:lining-nums tabular-nums}
.ag .d{width:13px;height:13px;border-radius:50%;background:var(--salvia-hondo);border:1.5px solid var(--oro-claro);margin-left:9px;transition:background .3s,transform .4s var(--ease);position:relative;z-index:1}
.ag.abre .d{background:var(--oro-claro);transform:scale(1.45)}
.ag .t{font-size:clamp(22px,4vw,28px);padding-left:8px}
.ag .mas{width:20px;height:20px;position:relative;opacity:.8}
.ag .mas::before,.ag .mas::after{content:"";position:absolute;left:50%;top:50%;width:14px;height:1.5px;margin:-.75px 0 0 -7px;background:var(--oro-claro);transition:transform .4s var(--ease)}
.ag .mas::after{transform:rotate(90deg)}
.ag.abre .mas::after{transform:rotate(0)}
.ag .cuerpo{display:grid;grid-template-rows:0fr;transition:grid-template-rows .5s var(--ease)}
.ag.abre .cuerpo{grid-template-rows:1fr}
.ag .cuerpo>div{overflow:hidden}
.ag .cuerpo p{text-align:left;padding:0 0 20px 104px;color:rgba(244,238,227,.78);font-size:18.5px;max-width:34em}
@media(max-width:480px){.agenda::before{left:66px}.ag>button{grid-template-columns:54px 30px 1fr 24px}.ag .cuerpo p{padding-left:90px;padding-right:8px}}

/* ---------- Vestimenta ---------- */
.vest .paleta{display:flex;flex-wrap:wrap;justify-content:center;gap:clamp(14px,3vw,30px);margin:44px 0 10px}
.col{display:flex;flex-direction:column;align-items:center;gap:12px;min-width:84px}
.col i{display:block;width:clamp(68px,17vw,96px);aspect-ratio:1;border-radius:50%;background:var(--c);border:3px solid var(--papel);box-shadow:0 0 0 1px rgba(31,43,37,.18),0 16px 30px -14px rgba(31,43,37,.5);transition:transform .5s var(--ease)}
.col:hover i,.col:focus-visible i,.col.sel i{transform:translateY(-8px) scale(1.08)}
.col span{font-size:13px;letter-spacing:.2em;text-transform:uppercase;color:var(--tinta-suave)}
.vest .nota{min-height:3.4em;margin-top:22px;font-style:italic;color:var(--salvia-hondo);font-size:21px;transition:opacity .3s}
.avisos{display:grid;gap:16px;margin-top:40px}
@media(min-width:760px){.avisos{grid-template-columns:repeat(3,1fr)}}
.aviso{padding:26px 22px;border:1px solid rgba(176,141,87,.35);border-radius:14px;background:var(--marfil);text-align:center}
.aviso b{display:block;font-size:12.5px;letter-spacing:.28em;text-transform:uppercase;color:var(--oro);margin-bottom:8px}
.aviso p{font-size:18px;color:var(--tinta-suave);line-height:1.5}

/* ---------- Galería ---------- */
.galeria{background:var(--marfil);overflow:hidden}
.carril{display:flex;gap:16px;overflow-x:auto;scroll-snap-type:x mandatory;padding:6px max(20px,calc((100vw - 1040px)/2)) 26px;margin-top:40px;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.carril::-webkit-scrollbar{display:none}
.g{flex:0 0 clamp(220px,64vw,330px);scroll-snap-align:center;border-radius:14px;overflow:hidden;aspect-ratio:3/4;position:relative;box-shadow:0 24px 40px -24px rgba(31,43,37,.55);cursor:zoom-in}
.g img{width:100%;height:100%;object-fit:cover;transition:transform 1.1s var(--ease)}
.g:hover img{transform:scale(1.07)}
.g::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,transparent 60%,rgba(14,21,17,.45));opacity:0;transition:opacity .4s}
.g:hover::after{opacity:1}
.g:nth-child(even){margin-top:30px}
.guia{display:flex;align-items:center;justify-content:center;gap:16px;margin-top:6px}
.guia .barra{width:min(40vw,200px);height:2px;background:rgba(176,141,87,.25);border-radius:2px;overflow:hidden}
.guia .barra i{display:block;height:100%;width:30%;background:var(--oro);border-radius:2px;transition:margin-left .15s linear}
.flecha{width:48px;height:48px;border-radius:50%;border:1px solid rgba(176,141,87,.5);display:none;place-items:center;transition:background .3s}
.flecha:hover{background:rgba(176,141,87,.15)}
.flecha svg{width:20px;height:20px}
@media(hover:hover) and (min-width:760px){.flecha{display:grid}}
#visor{position:fixed;inset:0;z-index:200;background:rgba(10,15,12,.94);display:none;align-items:center;justify-content:center;opacity:0;transition:opacity .35s}
#visor.on{display:flex}#visor.vis{opacity:1}
#visor img{max-width:min(94vw,900px);max-height:84vh;object-fit:contain;border-radius:6px;transition:opacity .25s,transform .35s var(--ease);box-shadow:0 30px 80px rgba(0,0,0,.6)}
#visor img.cambia{opacity:0;transform:scale(.97)}
#visor .cierra,#visor .ant,#visor .sig{position:absolute;width:52px;height:52px;border-radius:50%;background:rgba(244,238,227,.1);color:var(--marfil);display:grid;place-items:center;border:1px solid rgba(244,238,227,.25)}
#visor .cierra{top:14px;right:14px}#visor .ant{left:12px;top:50%;margin-top:-26px}#visor .sig{right:12px;top:50%;margin-top:-26px}
#visor svg{width:22px;height:22px}
#visor .cuenta{position:absolute;bottom:18px;left:0;right:0;text-align:center;color:rgba(244,238,227,.7);font-size:14px;letter-spacing:.3em}

/* ---------- Regalos ---------- */
.tarjeta{position:relative;max-width:460px;margin:46px auto 0;aspect-ratio:1.62;border-radius:20px;padding:clamp(20px,5vw,32px);text-align:left;color:#2A2010;overflow:hidden;
  background:linear-gradient(135deg,#EAD7A8 0%,#C9A96A 45%,#E7D3A0 70%,#B08D57 100%);box-shadow:0 36px 60px -30px rgba(120,90,40,.7);display:flex;flex-direction:column;justify-content:space-between;transition:transform .6s var(--ease)}
.tarjeta::before{content:"";position:absolute;inset:0;background:linear-gradient(115deg,transparent 30%,rgba(255,255,255,.55) 48%,transparent 62%);transform:translateX(-120%);transition:transform 1.1s var(--ease)}
.tarjeta:hover,.tarjeta.sel{transform:translateY(-6px) rotate(-.6deg)}
.tarjeta:hover::before,.tarjeta.sel::before{transform:translateX(120%)}
.tarjeta .tipo{font-size:12px;letter-spacing:.34em;text-transform:uppercase;font-weight:600}
.tarjeta .num{font-size:clamp(24px,6vw,32px);letter-spacing:.14em;font-variant-numeric:lining-nums tabular-nums;font-weight:500}
.tarjeta .tit{font-size:16px;letter-spacing:.06em}
.tarjeta .chip{position:absolute;right:24px;top:24px;width:44px;height:34px;border-radius:7px;background:linear-gradient(135deg,#F4E6BE,#BF9F5E);border:1px solid rgba(90,64,20,.35)}
.copiar{margin-top:30px}

/* ---------- Confirmación ---------- */
.rsvp{background:var(--salvia-hondo);color:var(--marfil);overflow:hidden;isolation:isolate}
.rsvp .fondo{position:absolute;inset:0;z-index:-2}
.rsvp .fondo img{width:100%;height:100%;object-fit:cover;opacity:.22}
.rsvp::after{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(180deg,var(--salvia-hondo),rgba(51,69,59,.78) 40%,var(--salvia-hondo))}
.rsvp .h2 em{color:var(--oro-claro)}.rsvp .lead{color:rgba(244,238,227,.8)}
.formu{position:relative;max-width:560px;margin:44px auto 0;padding:clamp(24px,5vw,40px);border-radius:22px;background:rgba(251,248,242,.97);color:var(--tinta);text-align:left;box-shadow:0 40px 80px -30px rgba(0,0,0,.6);overflow:hidden}
.formu .lb,.formu legend{display:block;font-size:12.5px;letter-spacing:.26em;text-transform:uppercase;color:var(--oro);font-weight:600;margin:0 0 10px}
.campo{margin-bottom:26px}
.formu input[type=text],.formu textarea{width:100%;font:inherit;font-size:20px;color:var(--tinta);background:transparent;border:0;border-bottom:1.5px solid rgba(31,43,37,.28);padding:8px 2px 10px;border-radius:0;transition:border-color .3s}
.formu textarea{resize:none;height:84px;border:1.5px solid rgba(31,43,37,.2);border-radius:10px;padding:12px 14px;font-size:18px}
.formu input:focus,.formu textarea:focus{outline:none;border-color:var(--oro)}
.dos{display:grid;grid-template-columns:1fr 1fr;gap:12px;border:0}
.op{position:relative}
.op input{position:absolute;opacity:0;inset:0;cursor:pointer;width:100%;height:100%;margin:0}
.op span{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-height:92px;padding:14px 10px;text-align:center;border:1.5px solid rgba(31,43,37,.22);border-radius:14px;font-size:18px;line-height:1.25;transition:all .35s var(--ease)}
.op span b{font-size:28px;line-height:1}
.op input:checked+span{border-color:var(--oro);background:linear-gradient(135deg,rgba(224,200,148,.35),rgba(176,141,87,.22));transform:translateY(-3px);box-shadow:0 14px 26px -16px rgba(176,141,87,.8)}
.op input:focus-visible+span{outline:2px solid var(--oro);outline-offset:3px}
.mas-campos{display:grid;grid-template-rows:0fr;transition:grid-template-rows .6s var(--ease)}
.mas-campos.on{grid-template-rows:1fr}
.mas-campos>div{overflow:hidden}
.mas-campos .in2{padding-top:6px}
.paso{display:flex;align-items:center;justify-content:space-between;gap:14px}
.paso output{font-size:44px;line-height:1;min-width:2ch;text-align:center;font-variant-numeric:lining-nums tabular-nums;color:var(--salvia-hondo)}
.paso button{width:52px;height:52px;border-radius:50%;border:1.5px solid rgba(31,43,37,.28);font-size:26px;line-height:1;display:grid;place-items:center;transition:all .3s}
.paso button:hover{border-color:var(--oro);background:rgba(224,200,148,.25)}
.paso .txt{flex:1;color:var(--tinta-suave);font-size:17px;line-height:1.3}
.chips{display:flex;flex-wrap:wrap;gap:8px}
.chip-op{position:relative}
.chip-op input{position:absolute;opacity:0;inset:0;width:100%;height:100%;cursor:pointer;margin:0}
.chip-op span{display:inline-flex;align-items:center;min-height:44px;padding:0 18px;border:1.5px solid rgba(31,43,37,.22);border-radius:999px;font-size:17px;transition:all .3s}
.chip-op input:checked+span{background:var(--salvia-hondo);color:var(--marfil);border-color:var(--salvia-hondo)}
.chip-op input:focus-visible+span{outline:2px solid var(--oro);outline-offset:3px}
.enviar{width:100%;margin-top:6px}
.enviar[disabled]{opacity:.45;cursor:not-allowed;box-shadow:none;transform:none}
.formu .aviso-f{min-height:1.4em;margin-top:12px;text-align:center;font-size:16px;color:#8A3B2E}
.gracias{display:none;text-align:center;padding:10px 0}
.formu[data-invifty-estado=ok] .campos{display:none}
.formu[data-invifty-estado=ok] .gracias{display:block;animation:entra .8s var(--ease)}
.check{width:92px;height:92px;margin:0 auto 14px}
.check circle{fill:none;stroke:var(--oro);stroke-width:2.5;stroke-dasharray:290;stroke-dashoffset:290;transform-origin:center;transform:rotate(-90deg)}
.check path{fill:none;stroke:var(--salvia-hondo);stroke-width:4;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:60;stroke-dashoffset:60}
.formu[data-invifty-estado=ok] .check circle{animation:trazo 1s var(--ease) forwards}
.formu[data-invifty-estado=ok] .check path{animation:trazo .6s var(--ease) .8s forwards}
@keyframes trazo{to{stroke-dashoffset:0}}
.gracias h3{font-size:clamp(34px,7vw,48px);font-weight:400;line-height:1.1}
.gracias p{color:var(--tinta-suave);margin:10px auto 22px;max-width:24em}
.gracias .btn-linea{color:var(--tinta)}
#confeti{position:fixed;inset:0;z-index:150;pointer-events:none;width:100%;height:100%}

/* ---------- Cierre ---------- */
.cierre{min-height:92svh;display:grid;place-items:end center;text-align:center;color:var(--marfil);overflow:hidden;isolation:isolate;padding:90px 0}
.cierre .bg{position:absolute;inset:-8% 0;z-index:-2}
.cierre .bg img{width:100%;height:100%;object-fit:cover;object-position:50% 12%}
.cierre::before{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(180deg,rgba(14,21,17,.05) 0%,rgba(14,21,17,.2) 38%,rgba(14,21,17,.88) 78%)}
.cierre .script{font-size:clamp(46px,11vw,104px);text-shadow:0 4px 30px rgba(0,0,0,.4)}
.cierre p.q{font-size:clamp(20px,3.4vw,26px);font-style:italic;color:rgba(244,238,227,.9);max-width:26em;margin:18px auto 0}
.cierre .nombres{margin-top:34px;font-size:15px;letter-spacing:.46em;text-transform:uppercase;color:var(--oro-claro)}
.cierre .tag{margin-top:10px;font-family:var(--script);font-size:32px;color:var(--oro-claro)}

/* ---------- Créditos de la agencia ---------- */
.creditos{background:var(--papel);padding:clamp(72px,12vw,120px) 24px clamp(84px,14vw,130px);text-align:center}
.creditos .in{max-width:380px;margin:0 auto;display:flex;flex-direction:column;align-items:center}
.creditos .raya{width:40px;height:1px;background:rgba(176,141,87,.55);margin-bottom:40px}
.creditos .rotulo{font-size:11.5px;letter-spacing:.42em;text-transform:uppercase;color:var(--tinta-suave);margin-bottom:28px}
.creditos .logo{width:92px;height:92px;background-color:var(--tinta);opacity:.86;-webkit-mask:var(--logo) center/contain no-repeat;mask:var(--logo) center/contain no-repeat}
.creditos .nom{text-wrap:balance;margin-top:24px;font-size:19px;letter-spacing:.1em;line-height:1.5;color:var(--tinta)}
.creditos .seg{white-space:nowrap}
.creditos .wa{margin-top:28px;min-height:46px;padding:0 24px;border:.5px solid var(--oro);color:var(--oro);border-radius:999px;display:inline-flex;align-items:center;gap:9px;font-size:12px;letter-spacing:.22em;text-transform:uppercase;text-decoration:none;font-weight:600;transition:background .3s,color .3s}
.creditos .wa:hover{background:var(--oro);color:var(--papel)}
.creditos .wa svg{width:16px;height:16px}
.creditos .dato{margin-top:20px;font-size:16px;letter-spacing:.16em;color:var(--tinta-suave);text-decoration:none}
.creditos .dato+.dato{margin-top:6px}
.creditos .zona{margin-top:8px;font-size:12px;letter-spacing:.3em;text-transform:uppercase;color:var(--tinta-suave)}

/* ---------- movimiento reducido ---------- */
.calm *,.calm *::before,.calm *::after{animation:none!important;transition:none!important}
.calm.js .rv{opacity:1;transform:none}
.calm .hero .bg img{transform:none}
.calm .hero h1 .n span,.calm .hero .fecha,.calm .hero .sitio,.calm .scroll{opacity:1;transform:none;filter:none}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
`;
