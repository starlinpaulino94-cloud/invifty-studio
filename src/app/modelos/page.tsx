import Link from "next/link";
import type { Metadata } from "next";
import {
  CalendarHeart, Gift, Images, MailOpen, MapPin, Music2, Share2, Timer, ArrowDown, Sparkles,
} from "lucide-react";
import ElegirPlantilla from "@/components/modelos/ElegirPlantilla";
import PortadaDeModelo from "@/components/modelos/PortadaDeModelo";
import { esTipoDeEvento, modelosParaEvento } from "@/config/modelos";
import {
  DESTACADOS, EVENTO_EN_FRASE, PASOS, llevaFoto, urlFuentesDeVista, vistaDeModelo, type VistaDeModelo,
} from "@/config/vitrina";
import { codigoDeEnlace } from "@/lib/agencias";
import RegistrarVista from "@/components/modelos/RegistrarVista";
import { ORDEN_TIPOS_EVENTO, TIPOS_EVENTO } from "@/lib/planes";
import { plantillasPublicas } from "@/lib/plantillas-publicas";
import { avisoParaCliente } from "@/lib/acuerdo-agencia";
import { AVISO_CLIENTE_ACTIVO } from "@/config/acuerdo-agencias";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import type { TipoEvento } from "@/lib/tipos";

export const metadata: Metadata = {
  title: "Elige tu plantilla — Invifty Studio",
  description:
    "Invitaciones digitales para bodas, XV años, bautizos y más. Elige el diseño que te enamora y nosotros lo hacemos tuyo.",
  // Se manda por WhatsApp a quien lo pidió: no es para buscadores.
  robots: { index: false, follow: false },
};

/**
 * EL ESPACIO DE PLANTILLAS
 * =========================
 * La puerta de entrada de Invifty Studio para el cliente de una agencia. Es
 * lo primero que ve, así que tiene que enamorar antes de explicar: una
 * portada con el tono de la marca, las plantillas como protagonistas, y un
 * solo camino —«Elegir esta plantilla»— que lo lleva a su formulario.
 *
 * Público y sin precios a propósito: cada agencia lo comparte con sus
 * clientes, y el plan y el precio se confirman por WhatsApp. TODO lo que se
 * ve es de ejemplo (nombres, lugares y fotos con licencia verificada).
 *
 * `?ag=<codigo>` identifica a la agencia que compartió el enlace: viaja por
 * cada vínculo de la página y llega marcado al pedido.
 */

const ICONOS = [MailOpen, CalendarHeart, MapPin, Timer, Music2, Images, Gift, Share2];

function enlace(evento: TipoEvento, agencia: string | null, ancla = ""): string {
  const q = new URLSearchParams({ evento });
  if (agencia) q.set("ag", agencia);
  return `/modelos?${q.toString()}${ancla}`;
}

function enlaceEnVivo(base: string, evento: TipoEvento, agencia: string | null): string {
  const q = new URLSearchParams({ evento });
  if (agencia) q.set("ag", agencia);
  return `${base}?${q.toString()}`;
}

export default async function PaginaModelos({
  searchParams,
}: {
  searchParams: Promise<{ evento?: string; ag?: string }>;
}) {
  const q = await searchParams;
  const evento: TipoEvento = esTipoDeEvento(q.evento) ? q.evento : "boda";
  const agencia = codigoDeEnlace(q.ag);
  const nombreEvento = EVENTO_EN_FRASE[evento];

  // Aviso al cliente final (apagado hasta la revisión legal): solo si llegó por una agencia activa.
  let avisoDeAgencia: string | null = null;
  if (AVISO_CLIENTE_ACTIVO && agencia) {
    try {
      const { data } = await crearClienteAdmin().from("agencias").select("nombre").eq("codigo", agencia).eq("activa", true).maybeSingle();
      avisoDeAgencia = avisoParaCliente((data?.nombre as string | undefined) ?? null);
    } catch { /* sin aviso: el catálogo sigue funcionando */ }
  }

  const ahora = new Date();
  const vistas = modelosParaEvento(evento)
    .map((m, i) => vistaDeModelo(evento, m.id, ahora, { conFoto: llevaFoto(evento, m.id, i) }))
    .filter((v): v is VistaDeModelo => v !== null);
  // Diseños hechos a medida que el equipo aprobó para este evento.
  const aMedida = await plantillasPublicas(evento);

  // Los tres primeros diseños, en abanico, son la imagen de la portada.
  const abanico = vistas.slice(0, 3);

  return (
    <main className="min-h-dvh bg-[#FBF8F2] text-[#2E2A24] font-sans">
      <RegistrarVista evento="vista_espacio" tipoEvento={evento} agencia={agencia} />
      {/* Las fuentes reales de cada plantilla, en una sola petición. */}
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      <link rel="stylesheet" href={urlFuentesDeVista(vistas)} />

      {/* ============ PORTADA ============ */}
      <header className="relative isolate overflow-hidden bg-[#0B0B0C] text-[#F6F3EC]">
        <div
          aria-hidden
          className="absolute inset-0 -z-10"
          style={{
            background:
              "radial-gradient(ellipse 70% 60% at 50% 0%, rgba(212,175,55,0.22), transparent 70%), radial-gradient(ellipse 50% 40% at 85% 90%, rgba(212,175,55,0.08), transparent 70%)",
          }}
        />
        <div className="max-w-6xl mx-auto px-6 sm:px-8">
          <div className="flex items-center justify-center pt-8">
            <div className="text-center">
              <p className="font-serif text-xl tracking-[0.42em] uppercase pl-[0.42em]">Invifty</p>
              <p className="text-[9px] uppercase tracking-[0.5em] text-[#D4AF37] font-semibold pl-[0.5em] mt-0.5">Studio</p>
            </div>
          </div>

          <div className="pt-14 sm:pt-20 text-center max-w-3xl mx-auto">
            <p className="text-[11px] sm:text-xs uppercase tracking-[0.36em] text-[#D4AF37] font-semibold">Invitaciones digitales</p>
            <h1 className="font-serif text-[40px] leading-[1.05] sm:text-6xl lg:text-7xl mt-5 text-balance">
              La invitación que tus invitados{" "}
              <span className="italic text-[#E8CF82]">no van a olvidar</span>
            </h1>
            <p className="mt-6 text-base sm:text-lg text-[#BDB5A5] leading-relaxed max-w-xl mx-auto text-pretty">
              Elige el diseño que te enamora. Nosotros lo hacemos tuyo: tus nombres, tu historia, tus fotos y tu fecha.
            </p>
            <div className="mt-9 flex flex-col sm:flex-row items-center justify-center gap-4">
              <a
                href="#plantillas"
                className="inline-flex items-center gap-2 rounded-full px-8 py-4 text-[15px] font-semibold bg-gradient-to-b from-[#E8CF82] to-[#C9A24A] text-[#1A1508] shadow-[0_12px_30px_-10px_rgba(212,175,55,0.7)] hover:from-[#F0D88F] hover:to-[#D2AB52] transition"
              >
                Ver las plantillas <ArrowDown className="w-4 h-4" />
              </a>
              <p className="text-[13px] text-[#8F887A]">Elegir no te compromete a nada</p>
            </div>
          </div>

          {/* El abanico de celulares: la invitación, tal como llega. */}
          {abanico.length > 0 && (
            <div className="relative mt-14 sm:mt-20 h-[300px] sm:h-[420px] flex items-end justify-center" aria-hidden>
              {abanico.map((v, i) => {
                const centro = abanico.length === 3 ? i === 1 : i === 0;
                const giro = abanico.length === 3 ? (i - 1) * 7 : 0;
                const desplazar = abanico.length === 3 ? (i - 1) * 54 : 0;
                return (
                  <div
                    key={v.id}
                    className={`absolute bottom-0 w-[170px] sm:w-[236px] aspect-[9/17] rounded-[26px] sm:rounded-[32px] p-[5px] sm:p-[6px] bg-[#1B1B1E] shadow-[0_-10px_60px_-10px_rgba(0,0,0,0.8)] ring-1 ring-white/10 ${
                      centro ? "z-10" : "z-0 hidden sm:block"
                    }`}
                    style={{
                      transform: `translateX(${desplazar * (centro ? 0 : 3.1)}px) rotate(${giro}deg) translateY(${centro ? 22 : 54}px)`,
                      transformOrigin: "bottom center",
                    }}
                  >
                    <div className="w-full h-full rounded-[21px] sm:rounded-[26px] overflow-hidden">
                      <PortadaDeModelo v={v} tamano="celular" />
                    </div>
                  </div>
                );
              })}
              <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0B0B0C] to-transparent z-20" />
            </div>
          )}
        </div>
      </header>

      {/* ============ CÓMO FUNCIONA ============ */}
      <section aria-labelledby="como" className="bg-[#FBF8F2] border-b border-[#EDE6D6]">
        <div className="max-w-5xl mx-auto px-6 sm:px-8 py-14 sm:py-16">
          <h2 id="como" className="sr-only">Cómo funciona</h2>
          <ol className="grid sm:grid-cols-3 gap-8 sm:gap-10">
            {PASOS.map((p, i) => (
              <li key={p.titulo} className="flex sm:flex-col items-start gap-4 sm:gap-3 sm:text-center sm:items-center">
                <span className="font-serif text-4xl leading-none text-[#B79049] w-10 sm:w-auto shrink-0">{i + 1}</span>
                <div>
                  <p className="font-serif text-xl text-[#2E2A24]">{p.titulo}</p>
                  <p className="mt-1.5 text-sm text-[#867E70] leading-relaxed max-w-[26ch] sm:mx-auto">{p.texto}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ============ LAS PLANTILLAS ============ */}
      <section id="plantillas" aria-labelledby="plantillas-titulo" className="scroll-mt-4">
        <div className="max-w-6xl mx-auto px-6 sm:px-8 pt-16 sm:pt-20 pb-6">
          <div className="text-center max-w-2xl mx-auto">
            <p className="text-[11px] uppercase tracking-[0.34em] text-[#B79049] font-semibold">Nuestras plantillas</p>
            <h2 id="plantillas-titulo" className="font-serif text-4xl sm:text-5xl mt-3 text-balance">
              Encuentra la tuya
            </h2>
            <p className="mt-4 text-[#867E70] leading-relaxed">
              Todas se ven y se comportan como la invitación real. Ábrelas, tócalas y elige la que sea como tú.
            </p>
          </div>

          <nav aria-label="Tipo de evento" className="mt-10 flex gap-2 overflow-x-auto pb-2 -mx-6 px-6 sm:mx-0 sm:px-0 sm:flex-wrap sm:justify-center">
            {ORDEN_TIPOS_EVENTO.map((t) => (
              <Link
                key={t}
                href={enlace(t, agencia, "#plantillas")}
                scroll={false}
                aria-current={t === evento ? "page" : undefined}
                className={`shrink-0 whitespace-nowrap rounded-full px-5 py-2.5 text-[13px] font-semibold tracking-wide transition-all ${
                  t === evento
                    ? "bg-[#0B0B0C] text-[#F6F3EC] shadow-lg"
                    : "bg-white text-[#6F675A] ring-1 ring-[#E6DFD0] hover:ring-[#B79049] hover:text-[#2E2A24]"
                }`}
              >
                {TIPOS_EVENTO[t]}
              </Link>
            ))}
          </nav>
        </div>

        <div className="max-w-6xl mx-auto px-6 sm:px-8 pb-20">
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-7 sm:gap-8">
            {vistas.map((v) => (
              <li key={v.id}>
                <article className="group h-full flex flex-col bg-white rounded-[28px] overflow-hidden shadow-[0_2px_4px_rgba(46,42,36,0.04),0_18px_40px_-18px_rgba(46,42,36,0.25)] ring-1 ring-[#EFE8D8] transition-all duration-300 hover:-translate-y-1.5 hover:shadow-[0_2px_4px_rgba(46,42,36,0.04),0_28px_50px_-18px_rgba(46,42,36,0.35)]">
                  <Link
                    href={enlaceEnVivo(`/modelos/${v.id}`, evento, agencia)}
                    aria-label={`Ver ${v.nombre} en vivo`}
                    className="block aspect-[4/5] overflow-hidden"
                  >
                    <div className="w-full h-full transition-transform duration-700 group-hover:scale-[1.03]">
                      <PortadaDeModelo v={v} />
                    </div>
                  </Link>
                  <div className="flex-1 flex flex-col p-6">
                    <h3 className="font-serif text-2xl text-[#2E2A24]">{v.nombre}</h3>
                    <p className="mt-1.5 text-sm text-[#867E70] leading-relaxed flex-1">{v.descripcion}</p>
                    <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
                      <ElegirPlantilla
                        plantilla={v.id}
                        nombrePlantilla={v.nombre}
                        tipoEvento={evento}
                        nombreEvento={nombreEvento}
                        agencia={agencia}
                      />
                      <Link
                        href={enlaceEnVivo(`/modelos/${v.id}`, evento, agencia)}
                        className="text-[13px] font-semibold text-[#8A6D1F] hover:text-[#2E2A24] underline underline-offset-4 decoration-[#D4AF37]/50"
                      >
                        Ver en vivo
                      </Link>
                    </div>
                  </div>
                </article>
              </li>
            ))}
          </ul>

          {aMedida.length > 0 && (
            <div className="mt-20">
              <div className="text-center max-w-xl mx-auto">
                <p className="text-[11px] uppercase tracking-[0.34em] text-[#B79049] font-semibold flex items-center justify-center gap-2">
                  <Sparkles className="w-3.5 h-3.5" /> Diseños exclusivos
                </p>
                <h3 className="font-serif text-3xl sm:text-4xl mt-3">Hechos a mano por nuestro estudio</h3>
              </div>
              <ul className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-7 sm:gap-8">
                {aMedida.map((m) => {
                  const [c1, c2, c3] = [m.colores[0] ?? "#1B1B1E", m.colores[1] ?? "#D4AF37", m.colores[2] ?? "#F6F3EC"];
                  return (
                    <li key={m.id}>
                      <article className="group h-full flex flex-col bg-white rounded-[28px] overflow-hidden shadow-[0_2px_4px_rgba(46,42,36,0.04),0_18px_40px_-18px_rgba(46,42,36,0.25)] ring-1 ring-[#EFE8D8] transition-all duration-300 hover:-translate-y-1.5">
                        <Link
                          href={enlaceEnVivo(`/modelos/a/${m.id}`, evento, agencia)}
                          aria-label={`Ver ${m.nombre} en vivo`}
                          className="block aspect-[4/5] relative overflow-hidden"
                          style={{ background: `linear-gradient(160deg, ${c1} 0%, ${c1} 45%, ${c2} 130%)` }}
                        >
                          <span className="absolute inset-3 rounded-[14px]" style={{ border: `1px solid ${c3}55` }} />
                          <span className="absolute inset-x-0 top-[38%] text-center px-6">
                            <span className="block font-serif text-3xl leading-tight" style={{ color: c3 }}>{m.nombre}</span>
                            <span className="mt-4 flex items-center justify-center gap-2.5">
                              {m.colores.slice(0, 5).map((c, i) => (
                                <span key={i} className="w-5 h-5 rounded-full ring-1 ring-white/40" style={{ backgroundColor: c }} />
                              ))}
                            </span>
                          </span>
                        </Link>
                        <div className="flex-1 flex flex-col p-6">
                          <h3 className="font-serif text-2xl">{m.nombre}</h3>
                          {m.descripcion && <p className="mt-1.5 text-sm text-[#867E70] leading-relaxed flex-1">{m.descripcion}</p>}
                          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
                            <ElegirPlantilla
                              plantilla={m.id}
                              nombrePlantilla={m.nombre}
                              tipoEvento={evento}
                              nombreEvento={nombreEvento}
                              agencia={agencia}
                            />
                            <Link
                              href={enlaceEnVivo(`/modelos/a/${m.id}`, evento, agencia)}
                              className="text-[13px] font-semibold text-[#8A6D1F] hover:text-[#2E2A24] underline underline-offset-4 decoration-[#D4AF37]/50"
                            >
                              Ver en vivo
                            </Link>
                          </div>
                        </div>
                      </article>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </section>

      {/* ============ LO QUE PUEDE LLEVAR ============ */}
      <section aria-labelledby="incluye" className="bg-[#0B0B0C] text-[#F6F3EC] relative overflow-hidden">
        <div
          aria-hidden
          className="absolute inset-0"
          style={{ background: "radial-gradient(ellipse 60% 70% at 50% 100%, rgba(212,175,55,0.14), transparent 70%)" }}
        />
        <div className="relative max-w-6xl mx-auto px-6 sm:px-8 py-20">
          <div className="text-center max-w-2xl mx-auto">
            <p className="text-[11px] uppercase tracking-[0.34em] text-[#D4AF37] font-semibold">Todo en un solo enlace</p>
            <h2 id="incluye" className="font-serif text-4xl sm:text-5xl mt-3 text-balance">
              Mucho más que una imagen bonita
            </h2>
          </div>
          <ul className="mt-12 grid sm:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-10">
            {DESTACADOS.map((d, i) => {
              const Icono = ICONOS[i] ?? Sparkles;
              return (
                <li key={d.titulo} className="text-center sm:text-left">
                  <span className="inline-flex w-11 h-11 rounded-full items-center justify-center ring-1 ring-[#D4AF37]/50 text-[#D4AF37]">
                    <Icono className="w-5 h-5" />
                  </span>
                  <p className="mt-4 font-serif text-xl">{d.titulo}</p>
                  <p className="mt-1.5 text-sm text-[#A29A8A] leading-relaxed">{d.texto}</p>
                </li>
              );
            })}
          </ul>
          <p className="mt-12 text-center text-xs text-[#7D766A]">
            Lo que incluye cada invitación depende del plan que confirmemos contigo.
          </p>
        </div>
      </section>

      {/* ============ CIERRE ============ */}
      <section className="bg-[#FBF8F2]">
        <div className="max-w-3xl mx-auto px-6 sm:px-8 py-20 text-center">
          <div className="mx-auto w-12 h-px bg-[#B79049]" />
          <h2 className="font-serif text-3xl sm:text-4xl mt-8 text-balance">¿Ya sabes cuál es la tuya?</h2>
          <p className="mt-4 text-[#867E70] leading-relaxed">
            Elígela y en dos minutos estás llenando tu formulario. ¿Prefieres que te asesoremos? Escríbele a quien te
            compartió este enlace y te acompañamos.
          </p>
          <div className="mt-8">
            <a
              href="#plantillas"
              className="inline-flex items-center gap-2 rounded-full px-8 py-4 text-[15px] font-semibold bg-[#0B0B0C] text-[#F6F3EC] hover:bg-black transition"
            >
              Volver a las plantillas
            </a>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#EDE6D6] bg-[#FBF8F2]">
        <p className="max-w-3xl mx-auto px-6 py-8 text-center text-[11px] text-[#A39A88] leading-relaxed">
          Los nombres, lugares y fotos de las plantillas son de ejemplo: tu invitación llevará tus datos y tus fotos.
          {avisoDeAgencia && (<><br /><span className="block mt-3 text-[#7A7160]">{avisoDeAgencia}</span></>)}
          <br />
          © Invifty Studio
        </p>
      </footer>
    </main>
  );
}
