/**
 * Estilos de la invitación del concierto navideño (verde esmeralda y dorado).
 * CSS dentro de un String.raw: no usar comillas invertidas ni ${ } aquí.
 */
export const ESTILOS = String.raw`
:root{
  --v1:#0F7A38; --v2:#0A5A28; --v3:#06391A; --v4:#04280F;
  --blanco:#FFFFFF; --crema:#FFF6DA; --texto-suave:rgba(255,255,255,.82);
  --oro-1:#FFF1B8; --oro-2:#F2C94C; --oro-3:#C8921B; --oro-4:#8A5F0C;
  --oro:linear-gradient(180deg,#FFF1B8 0%,#F7D667 30%,#D9A024 62%,#F4D77A 100%);
  --sans:'Montserrat','Helvetica Neue',Arial,sans-serif;
  --script:'Kaushan Script','Segoe Script',cursive;
  --ease:cubic-bezier(.22,.8,.24,1);
}
*{box-sizing:border-box;margin:0;padding:0}
html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}
html.locked,html.locked body{overflow:hidden;height:100%}
body{background:var(--v4);color:var(--blanco);font-family:var(--sans);font-size:17px;line-height:1.55;font-weight:500;overflow-x:hidden;-webkit-font-smoothing:antialiased}
img{display:block;max-width:100%;height:auto}
button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;-webkit-tap-highlight-color:transparent}
a{color:inherit}
:focus-visible{outline:3px solid var(--oro-2);outline-offset:3px;border-radius:6px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.oro{background:var(--oro);-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent}
.script{font-family:var(--script);font-weight:400;line-height:1.1}
.wrap{width:min(100% - 40px,980px);margin-inline:auto}
section{position:relative}
.sec{padding:clamp(60px,10vw,110px) 0}
.eyebrow{font-size:12.5px;letter-spacing:.3em;text-transform:uppercase;color:var(--oro-2);font-weight:700}
.h2{font-size:clamp(30px,6.4vw,52px);font-weight:800;line-height:1.1;margin:12px 0 14px;text-transform:uppercase;letter-spacing:.01em}
.lead{max-width:36em;color:var(--texto-suave);font-size:clamp(17px,2.2vw,19px)}
.center{text-align:center}.center .lead{margin-inline:auto}

/* fondo fijo: degradado esmeralda + bokeh dorado */
.fondo{position:fixed;inset:0;z-index:-2;background:radial-gradient(120% 70% at 50% 0%,#12873F 0%,#0B6030 38%,#06391A 72%,#04280F 100%)}
#bokeh{position:absolute;inset:0;overflow:hidden}
#bokeh i{position:absolute;border-radius:50%;background:radial-gradient(circle,rgba(255,236,160,.85) 0%,rgba(255,220,110,.35) 45%,transparent 70%);filter:blur(2px);opacity:.55;animation:bk var(--t,14s) ease-in-out infinite alternate}
@keyframes bk{from{transform:translate(0,0) scale(1);opacity:.25}to{transform:translate(var(--dx,12px),var(--dy,-26px)) scale(1.25);opacity:.7}}
#nieve{position:fixed;inset:0;z-index:1;width:100%;height:100%;pointer-events:none}

.js .rv{opacity:0;transform:translateY(26px);transition:opacity .9s var(--ease),transform .9s var(--ease);transition-delay:var(--d,0s)}
.js .rv.in{opacity:1;transform:none}

/* ---------- botones ---------- */
.btn{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:50px;padding:0 30px;border-radius:999px;font-size:14px;letter-spacing:.14em;text-transform:uppercase;font-weight:800;text-decoration:none;transition:transform .3s var(--ease),box-shadow .3s,background .3s}
.btn:active{transform:scale(.97)}
.btn-oro{background:var(--oro);color:#3A2705;box-shadow:0 10px 28px rgba(242,201,76,.35),inset 0 1px 0 rgba(255,255,255,.6)}
.btn-oro:hover{transform:translateY(-2px);box-shadow:0 14px 36px rgba(242,201,76,.55)}
.btn-linea{border:1.5px solid var(--oro-2);color:var(--oro-1)}
.btn-linea:hover{background:rgba(242,201,76,.14)}
.link-suave{min-height:44px;padding:0 14px;font-size:13px;letter-spacing:.14em;text-transform:uppercase;font-weight:600;color:rgba(255,255,255,.75);text-decoration:underline;text-underline-offset:5px}

/* ---------- INTRO: la esfera ---------- */
#intro{position:fixed;inset:0;z-index:100;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(14px,3vh,26px);padding:24px;text-align:center;
  background:radial-gradient(110% 80% at 50% 25%,#12873F 0%,#0A5A28 45%,#04280F 100%);transition:opacity .9s ease,transform 1.1s var(--ease),visibility 0s .95s}
#intro.leave{opacity:0;transform:scale(1.15);visibility:hidden;pointer-events:none}
#intro .cuerda{position:absolute;top:0;left:50%;width:2px;height:clamp(60px,16vh,150px);background:linear-gradient(180deg,transparent,#E8C65A);transform-origin:top;margin-left:-1px}
.bola{position:relative;width:clamp(150px,44vw,210px);aspect-ratio:1;margin-top:clamp(60px,16vh,150px);border-radius:50%;
  background:radial-gradient(circle at 32% 28%,#FFF6CF 0%,#F5D567 22%,#CF9A22 58%,#7C5309 100%);box-shadow:0 26px 50px rgba(0,0,0,.5),inset 0 -12px 24px rgba(90,55,0,.45);
  animation:balanceo 3.4s ease-in-out infinite;transform-origin:50% -60px;transition:transform .5s var(--ease),opacity .4s}
@keyframes balanceo{0%,100%{transform:rotate(-4deg)}50%{transform:rotate(4deg)}}
.bola::before{content:"";position:absolute;top:-16px;left:50%;width:34px;height:22px;margin-left:-17px;border-radius:5px 5px 2px 2px;background:linear-gradient(180deg,#FFF1B8,#B8820F)}
.bola .estr{position:absolute;inset:0;display:grid;place-items:center;font-size:clamp(54px,16vw,80px);color:#7A5008;text-shadow:0 2px 0 rgba(255,255,255,.55);line-height:1}
.bola::after{content:"";position:absolute;inset:-12px;border-radius:50%;border:1.5px solid rgba(255,230,140,.6);animation:pulso 2.4s ease-out infinite}
@keyframes pulso{0%{transform:scale(.88);opacity:.9}100%{transform:scale(1.35);opacity:0}}
#intro.open .bola{animation:none;transform:scale(1.6);opacity:0;transition:transform .8s var(--ease),opacity .7s}
.intro-tit{font-size:13px;letter-spacing:.34em;text-transform:uppercase;font-weight:700;color:var(--oro-1)}
.intro-sub{font-family:var(--script);font-size:clamp(34px,9vw,48px);line-height:1.1}
.intro-actions{display:flex;flex-direction:column;align-items:center;gap:6px;margin-top:6px;transition:opacity .4s}
#intro.open .intro-actions{opacity:0;pointer-events:none}

.fab{position:fixed;z-index:60;right:16px;bottom:calc(16px + env(safe-area-inset-bottom))}
.pill{min-height:50px;padding:0 22px;border-radius:999px;background:var(--oro);color:#3A2705;box-shadow:0 10px 30px rgba(0,0,0,.4);font-size:13px;letter-spacing:.14em;text-transform:uppercase;font-weight:800;text-decoration:none;display:inline-flex;align-items:center;
  transition:transform .5s var(--ease),opacity .4s;opacity:0;transform:translateY(24px);pointer-events:none}
.pill.show{opacity:1;transform:none;pointer-events:auto}
.snd{position:fixed;z-index:60;top:calc(14px + env(safe-area-inset-top));right:14px;width:48px;height:48px;border-radius:50%;background:rgba(4,40,15,.6);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);color:var(--oro-1);border:1.5px solid rgba(242,201,76,.6);display:grid;place-items:center;opacity:0;transition:opacity .6s,background .3s}
html.ready .snd{opacity:1}
.snd.hint{animation:aviso 1.6s ease-out 3}
@keyframes aviso{0%{box-shadow:0 0 0 0 rgba(242,201,76,.7)}100%{box-shadow:0 0 0 22px rgba(242,201,76,0)}}
.snd svg{width:22px;height:22px}
.snd .on{display:none}.snd[aria-pressed=true] .on{display:block}.snd[aria-pressed=true] .off{display:none}
.snd[aria-pressed=true]{background:var(--oro-2);color:#3A2705}

/* ---------- PORTADA ---------- */
.hero{position:relative;min-height:100svh;overflow:hidden;padding:clamp(70px,12vh,120px) 0 50px;text-align:center}
#luces{position:absolute;left:0;right:0;top:0;height:120px;pointer-events:none;z-index:2}
#luces .hilo{position:absolute;left:0;top:0;width:100%;height:100%}
#luces .foco{position:absolute;width:9px;height:9px;border-radius:50%;background:#FFE9A0;box-shadow:0 0 10px 3px rgba(255,226,120,.85);animation:foco 2.2s ease-in-out infinite;animation-delay:var(--d,0s)}
@keyframes foco{0%,100%{opacity:.35;transform:scale(.85)}50%{opacity:1;transform:scale(1.15)}}
#luces .adorno{position:absolute;width:22px;height:26px;transform-origin:50% 0;animation:balanceo 3s ease-in-out infinite;animation-delay:var(--d,0s)}
#luces .adorno::before{content:"";position:absolute;left:50%;top:0;width:1px;height:var(--h,18px);background:#E8C65A}
#luces .adorno i{position:absolute;left:50%;top:var(--h,18px);width:var(--s,22px);height:var(--s,22px);margin-left:calc(var(--s,22px) / -2);border-radius:50%;background:radial-gradient(circle at 32% 28%,#FFF6CF,#F5D567 30%,#C88F1C 70%,#7C5309);box-shadow:0 4px 10px rgba(0,0,0,.35)}
.cinta{position:absolute;z-index:1;height:54px;width:340px;background:linear-gradient(180deg,#FFF1B8 0 30%,#0A5A28 30% 70%,#E7BE4A 70%);box-shadow:0 8px 20px rgba(0,0,0,.35)}
.cinta-a{top:34px;left:-120px;transform:rotate(-38deg)}
.cinta-b{bottom:34px;right:-130px;transform:rotate(-38deg)}
.hero .box{position:relative;z-index:3;padding:0 18px}
.pre{font-size:clamp(20px,6vw,34px);font-weight:800;letter-spacing:.08em;text-transform:uppercase;text-shadow:0 3px 18px rgba(0,0,0,.45)}
.nav{display:block;font-size:clamp(46px,15.5vw,128px);font-weight:900;line-height:.98;letter-spacing:-.01em;text-transform:uppercase;margin:2px 0 4px;
  background:linear-gradient(110deg,#C8921B 0%,#FFF1B8 18%,#F2C94C 32%,#C8921B 50%,#FFF8D6 62%,#E7B93A 78%,#8A5F0C 100%);background-size:240% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent;
  filter:drop-shadow(0 4px 0 rgba(90,55,0,.55)) drop-shadow(0 10px 18px rgba(0,0,0,.45));animation:brillo 5s linear infinite}
@keyframes brillo{from{background-position:0% 0}to{background-position:240% 0}}
.una{font-size:clamp(30px,8vw,52px);margin:2px 0 14px;text-shadow:0 3px 16px rgba(0,0,0,.45)}
.banda-oro{display:inline-block;min-width:min(88%,460px);padding:9px 26px;font-size:clamp(15px,4.2vw,22px);font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--oro-1);
  background:linear-gradient(90deg,transparent,rgba(224,176,50,.4) 14%,rgba(224,176,50,.4) 86%,transparent);border-top:1px solid rgba(242,201,76,.7);border-bottom:1px solid rgba(242,201,76,.7)}
.js .hero .rv-h{opacity:0;transform:translateY(24px) scale(.96);transition:opacity 1s var(--ease),transform 1s var(--ease);transition-delay:var(--d,0s)}
html.ready .hero .rv-h{opacity:1;transform:none}

.anfi{margin:clamp(26px,5vh,44px) auto 0;width:min(70vw,260px)}
.aro{position:relative;aspect-ratio:1;border-radius:50%;padding:7px;background:var(--oro);box-shadow:0 0 0 6px rgba(242,201,76,.18),0 0 60px 8px rgba(242,201,76,.35),0 24px 40px rgba(0,0,0,.45)}
.aro .marco{position:relative;width:100%;height:100%;border-radius:50%;overflow:hidden;background:radial-gradient(circle at 50% 30%,#12873F,#06391A)}
.aro img{width:100%;height:100%;object-fit:cover;object-position:50% 20%}
.aro img[src=""]{display:none}
.aro .vacio{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;gap:6px;text-align:center;padding:20px;color:var(--oro-1)}
.aro.sin img{display:none}.aro.sin .vacio{display:flex}
.vacio svg{width:56px;height:56px;opacity:.85}
.vacio span{font-size:11.5px;letter-spacing:.2em;text-transform:uppercase;font-weight:700;line-height:1.4}
.anfi figcaption{margin-top:16px;font-size:12.5px;letter-spacing:.3em;text-transform:uppercase;font-weight:700;color:var(--oro-1)}

.trio{display:grid;grid-template-columns:1fr 1px 1fr 1px 1.2fr;align-items:center;gap:clamp(8px,3vw,22px);max-width:680px;margin:clamp(28px,5vh,46px) auto 0;padding:0 4px}
.trio .l{height:64px;background:linear-gradient(180deg,transparent,var(--oro-2),transparent)}
.dato{display:flex;flex-direction:column;align-items:center;gap:8px;font-size:clamp(14px,3.8vw,19px);font-weight:800;line-height:1.2}
.dato svg{width:clamp(30px,8vw,42px);height:clamp(30px,8vw,42px);color:var(--oro-2);filter:drop-shadow(0 2px 6px rgba(0,0,0,.4))}
.dato small{display:block;font-size:.78em;font-weight:600;color:var(--texto-suave)}
.dato b{font-weight:900;text-transform:uppercase;letter-spacing:.03em}
.feliz{font-size:clamp(34px,9vw,60px);margin-top:clamp(26px,5vh,40px);text-shadow:0 3px 16px rgba(0,0,0,.45)}
.scroll{margin:22px auto 0;width:26px;height:44px;border:1.5px solid rgba(255,255,255,.55);border-radius:15px;position:relative}
.scroll::after{content:"";position:absolute;left:50%;top:8px;width:4px;height:8px;margin-left:-2px;border-radius:2px;background:var(--oro-2);animation:rueda 1.8s ease-in-out infinite}
@keyframes rueda{0%{transform:translateY(0);opacity:1}70%{transform:translateY(16px);opacity:0}100%{opacity:0}}

/* ---------- cuenta regresiva ---------- */
.reloj{display:grid;grid-template-columns:repeat(4,1fr);gap:clamp(8px,2.4vw,20px);max-width:620px;margin:38px auto 0}
.cifra{background:linear-gradient(180deg,rgba(255,255,255,.12),rgba(255,255,255,.04));border:1.5px solid rgba(242,201,76,.65);border-radius:16px;padding:clamp(14px,3vw,24px) 4px;text-align:center;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);box-shadow:0 16px 34px -18px rgba(0,0,0,.6);overflow:hidden}
.cifra b{display:block;font-size:clamp(32px,9vw,58px);font-weight:900;line-height:1;font-variant-numeric:tabular-nums;color:var(--oro-1)}
.cifra b.t{animation:cae .45s var(--ease)}
@keyframes cae{from{transform:translateY(-55%);opacity:0}to{transform:none;opacity:1}}
.cifra span{display:block;margin-top:8px;font-size:11.5px;letter-spacing:.22em;text-transform:uppercase;font-weight:700;color:var(--texto-suave)}
.hoy{display:none;font-size:clamp(34px,8vw,56px);margin-top:30px}

/* ---------- qué te espera ---------- */
.dos{display:grid;gap:16px;margin-top:40px}
@media(min-width:760px){.dos{grid-template-columns:1fr 1fr}}
.tarj{padding:30px 24px;border-radius:20px;text-align:center;background:linear-gradient(180deg,rgba(255,255,255,.1),rgba(255,255,255,.03));border:1.5px solid rgba(242,201,76,.5);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);transition:transform .5s var(--ease),border-color .3s}
.tarj:hover{transform:translateY(-6px);border-color:var(--oro-2)}
.tarj svg{width:52px;height:52px;color:var(--oro-2);margin:0 auto 12px}
.tarj h3{font-size:clamp(20px,4.6vw,26px);font-weight:800;text-transform:uppercase;letter-spacing:.04em;margin-bottom:6px}
.tarj p{color:var(--texto-suave);font-size:16.5px}

/* ---------- dónde ---------- */
.lugar{max-width:640px;margin:34px auto 0;padding:32px 22px;border-radius:22px;background:rgba(4,40,15,.55);border:1.5px solid rgba(242,201,76,.55);box-shadow:0 30px 60px -30px rgba(0,0,0,.7)}
.lugar .hora{font-size:clamp(46px,12vw,78px);font-weight:900;line-height:1;color:var(--oro-1)}
.lugar .hora small{font-size:.34em;letter-spacing:.14em;margin-left:6px;color:var(--oro-2)}
.lugar h3{font-size:clamp(24px,5.4vw,34px);font-weight:800;text-transform:uppercase;margin:12px 0 2px}
.lugar address{font-style:normal;color:var(--texto-suave);font-size:17px}
.acciones{display:flex;flex-wrap:wrap;gap:12px;justify-content:center;margin-top:24px}
.mapa{margin:26px auto 0;max-width:640px;border-radius:18px;overflow:hidden;border:1.5px solid rgba(242,201,76,.5);aspect-ratio:16/10;background:#06391A}
.mapa iframe{width:100%;height:100%;border:0;filter:saturate(.75) hue-rotate(-6deg)}

/* ---------- confirmación ---------- */
.formu{position:relative;max-width:560px;margin:38px auto 0;padding:clamp(22px,5vw,36px);border-radius:24px;background:rgba(4,40,15,.7);border:1.5px solid rgba(242,201,76,.65);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);text-align:left;box-shadow:0 40px 80px -30px rgba(0,0,0,.75);overflow:hidden}
.formu .lb,.formu legend{display:block;font-size:12.5px;letter-spacing:.22em;text-transform:uppercase;color:var(--oro-2);font-weight:800;margin:0 0 10px}
.campo{margin-bottom:24px}
.formu input[type=text],.formu textarea{width:100%;font:inherit;font-size:18px;font-weight:600;color:var(--blanco);background:rgba(255,255,255,.07);border:1.5px solid rgba(255,255,255,.25);border-radius:12px;padding:13px 14px;transition:border-color .3s,background .3s}
.formu textarea{resize:none;height:84px;font-weight:500}
.formu input::placeholder,.formu textarea::placeholder{color:rgba(255,255,255,.5)}
.formu input:focus,.formu textarea:focus{outline:none;border-color:var(--oro-2);background:rgba(255,255,255,.12)}
.si-no{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.op{position:relative}
.op input{position:absolute;opacity:0;inset:0;width:100%;height:100%;margin:0;cursor:pointer}
.op span{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-height:92px;padding:14px 10px;text-align:center;border:1.5px solid rgba(255,255,255,.3);border-radius:16px;font-size:15.5px;font-weight:600;line-height:1.25;transition:all .35s var(--ease)}
.op span b{font-family:var(--script);font-weight:400;font-size:32px;line-height:1;color:var(--oro-1)}
.op input:checked+span{border-color:var(--oro-2);background:linear-gradient(135deg,rgba(242,201,76,.3),rgba(200,146,27,.2));transform:translateY(-3px);box-shadow:0 14px 28px -16px rgba(242,201,76,.8)}
.op input:focus-visible+span{outline:3px solid var(--oro-2);outline-offset:3px}
.mas-campos{display:grid;grid-template-rows:0fr;transition:grid-template-rows .6s var(--ease)}
.mas-campos.on{grid-template-rows:1fr}
.mas-campos>div{overflow:hidden}.mas-campos .in2{padding-top:6px}
.paso{display:flex;align-items:center;justify-content:space-between;gap:14px}
.paso output{font-size:46px;font-weight:900;line-height:1;min-width:2ch;text-align:center;font-variant-numeric:tabular-nums;color:var(--oro-1)}
.paso button{width:54px;height:54px;border-radius:50%;border:1.5px solid rgba(242,201,76,.7);font-size:28px;line-height:1;display:grid;place-items:center;color:var(--oro-1);transition:all .3s}
.paso button:hover{background:rgba(242,201,76,.2)}
.chips{display:flex;flex-wrap:wrap;gap:8px}
.chip-op{position:relative}
.chip-op input{position:absolute;opacity:0;inset:0;width:100%;height:100%;cursor:pointer;margin:0}
.chip-op span{display:inline-flex;align-items:center;min-height:44px;padding:0 18px;border:1.5px solid rgba(255,255,255,.3);border-radius:999px;font-size:15.5px;font-weight:600;transition:all .3s}
.chip-op input:checked+span{background:var(--oro-2);color:#3A2705;border-color:var(--oro-2)}
.chip-op input:focus-visible+span{outline:3px solid var(--oro-2);outline-offset:3px}
.enviar{width:100%;margin-top:6px}
.enviar[disabled]{opacity:.45;cursor:not-allowed;box-shadow:none;transform:none}
.formu .aviso-f{min-height:1.4em;margin-top:12px;text-align:center;font-size:15.5px;color:#FFB4A8}
.gracias{display:none;text-align:center;padding:10px 0}
.formu[data-invifty-estado=ok] .campos{display:none}
.formu[data-invifty-estado=ok] .gracias{display:block;animation:entra .8s var(--ease)}
@keyframes entra{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
.check{width:92px;height:92px;margin:0 auto 14px}
.check circle{fill:none;stroke:var(--oro-2);stroke-width:2.5;stroke-dasharray:290;stroke-dashoffset:290;transform-origin:center;transform:rotate(-90deg)}
.check path{fill:none;stroke:var(--oro-1);stroke-width:4;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:60;stroke-dashoffset:60}
.formu[data-invifty-estado=ok] .check circle{animation:trazo 1s var(--ease) forwards}
.formu[data-invifty-estado=ok] .check path{animation:trazo .6s var(--ease) .8s forwards}
@keyframes trazo{to{stroke-dashoffset:0}}
.gracias h3{font-size:clamp(34px,8vw,48px);line-height:1.1}
.gracias p{color:var(--texto-suave);margin:10px auto 22px;max-width:24em}
#confeti{position:fixed;inset:0;z-index:150;pointer-events:none;width:100%;height:100%}

/* ---------- cierre ---------- */
.cierre{padding:clamp(80px,14vw,150px) 0 clamp(90px,14vw,150px);text-align:center;overflow:hidden}
.cierre .script{font-size:clamp(54px,14vw,120px);filter:drop-shadow(0 4px 0 rgba(90,55,0,.55)) drop-shadow(0 10px 20px rgba(0,0,0,.45))}
.cierre p.q{margin:16px auto 0;max-width:24em;font-size:clamp(17px,3vw,20px);color:var(--texto-suave)}
.cierre .cuando{margin-top:30px;font-size:14px;letter-spacing:.2em;text-transform:uppercase;font-weight:800;color:var(--oro-1);line-height:1.8}

.calm *,.calm *::before,.calm *::after{animation:none!important;transition:none!important}
.calm.js .rv,.calm.js .hero .rv-h{opacity:1;transform:none}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
`;
