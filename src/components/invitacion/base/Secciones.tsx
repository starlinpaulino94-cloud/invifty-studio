"use client";

import { todosLosDestinatarios } from "@/lib/rsvp";
import { mapaDeLugar } from "@/lib/mapa";
import { ReactNode } from "react";
import type { DatosInvitacion, DensidadOrnamental, FotoInvitacion } from "@/lib/tipos";
import { esVideo } from "@/lib/fotos";
import { Divisor } from "./Ornamentos";
import Texto from "./Texto";
import { Guirnalda, SeparadorFloral } from "./OrnamentosFlorales";
import { Revelar } from "./Efectos";
import { Contador, BotonesMapa, BotonCalendario, CopiarDetalle, Galeria, MapaIncrustado, Rsvp } from "./Piezas";
import { analizarRegalo } from "@/lib/bancos";
import { nombreDeColor } from "@/config/vestimenta";
import { fechaSinDiaSemana } from "@/lib/fechas";
import { etiquetaDressCode, hora12 } from "./Marco";
import { Clock, Gift, Heart, MapPin, Shirt, Sparkles, Users, Info, Camera } from "lucide-react";

type Foto = FotoInvitacion;

/* ============================================================
   Encabezado de sección (con ornamento según la plantilla)
   ============================================================ */

export function TituloSeccion({
  titulo,
  icono,
  variante,
  centrado = true,
  densidad,
}: {
  titulo: string;
  icono?: ReactNode;
  variante: string;
  centrado?: boolean;
  /** Cuánto adorno lleva la invitación (ver config/diseno.ts). */
  densidad?: DensidadOrnamental;
}) {
  const nivel = densidad ?? "equilibrado";
  const esSobrio = nivel === "sobrio";
  const esExtravagante = nivel === "extravagante";

  return (
    <div className={`mb-8 ${centrado ? "text-center" : ""}`}>
      {/* En las invitaciones recargadas, una guirnalda corona el título */}
      {esExtravagante && centrado && (
        <div className="flex justify-center mb-2" style={{ color: "var(--inv-acento)" }}>
          <Guirnalda className="w-44 sm:w-56 opacity-60" />
        </div>
      )}

      {/* El icono en círculo es un detalle: sobra en las sobrias */}
      {icono && !esSobrio && (
        <span
          className="inline-flex items-center justify-center w-10 h-10 rounded-full mb-4"
          style={{ border: "1px solid var(--inv-linea)", color: "var(--inv-acento)" }}
        >
          {icono}
        </span>
      )}

      <h2
        className="text-2xl sm:text-4xl"
        style={{ fontFamily: "var(--inv-display)", color: "var(--inv-texto)" }}
      >
        {titulo}
      </h2>

      {centrado && !esSobrio && (
        <div className="flex justify-center mt-3" style={{ color: "var(--inv-acento)" }}>
          {esExtravagante ? (
            <SeparadorFloral className="w-32 sm:w-40" />
          ) : (
            <Divisor variante={variante} />
          )}
        </div>
      )}
    </div>
  );
}

export function Seccion({
  children,
  className = "",
  campo,
}: {
  children: ReactNode;
  className?: string;
  /**
   * Qué parte del editor controla esta sección. Solo se usa en la vista
   * previa del panel: al señalar un bloque, el editor salta a su tarjeta.
   * Marcarlo aquí cubre las diez plantillas de una vez, porque todas
   * componen su cuerpo con estos mismos bloques.
   */
  campo?: string;
}) {
  return (
    <section className={`px-5 py-14 sm:py-16 ${className}`} data-campo={campo}>
      {children}
    </section>
  );
}

/* ============================================================
   Bloques de contenido
   ============================================================ */

export function BloqueContador({
  datos,
  estiloContador = "tarjetas",
}: {
  datos: DatosInvitacion;
  estiloContador?: "tarjetas" | "lineal" | "circulos";
}) {
  if (!datos.fechaEvento) return null;
  return (
    <Revelar>
      <div className="max-w-2xl mx-auto text-center">
        <p
          className="text-[10px] uppercase tracking-[0.4em] mb-6"
          style={{ color: "var(--inv-texto-suave)" }}
        >
          Falta poco para el gran día
        </p>
        <Contador fecha={datos.fechaEvento} hora={datos.horaEvento} variante={estiloContador} />
        <div className="mt-7">
          <BotonCalendario
            titulo={datos.titulo}
            fecha={datos.fechaEvento}
            hora={datos.horaEvento}
            lugar={datos.lugares[0]?.detalle ?? ""}
          />
        </div>
      </div>
    </Revelar>
  );
}

export function BloqueHistoria({ datos, variante }: { datos: DatosInvitacion; variante: string }) {
  if (!datos.secciones.historia || !datos.historia) return null;
  return (
    <Seccion campo="historia">
      <div className="max-w-xl mx-auto">
        <Revelar>
          <TituloSeccion titulo="Nuestra Historia" icono={<Heart className="w-4 h-4" />} variante={variante} densidad={datos.densidad} />
        </Revelar>
        <Revelar retraso={120}>
          <p
            className="text-center leading-loose whitespace-pre-line text-[15px]"
            style={{ color: "var(--inv-texto-suave)", fontFamily: "var(--inv-cuerpo)" }}
          >
            <Texto ruta="historia">{datos.historia}</Texto>
          </p>
        </Revelar>
      </div>
    </Seccion>
  );
}

export function BloqueLugares({
  datos,
  variante,
  columnas = true,
}: {
  datos: DatosInvitacion;
  variante: string;
  columnas?: boolean;
}) {
  if (!datos.lugares.length) return null;
  return (
    <Seccion campo="lugares">
      <div className="max-w-3xl mx-auto">
        <Revelar>
          <TituloSeccion titulo="Dónde y cuándo" icono={<MapPin className="w-4 h-4" />} variante={variante} densidad={datos.densidad} />
        </Revelar>

        <div className={columnas && datos.lugares.length > 1 ? "grid sm:grid-cols-2 gap-5" : "space-y-5 max-w-lg mx-auto"}>
          {datos.lugares.map((lugar, i) => (
            <Revelar key={i} retraso={i * 140} desde={i % 2 ? "derecha" : "izquierda"}>
              <div
                className="rounded-lg p-7 text-center h-full flex flex-col justify-between"
                style={{ backgroundColor: "var(--inv-tarjeta)", border: "1px solid var(--inv-linea)" }}
              >
                <div>
                  <p
                    className="text-[10px] uppercase tracking-[0.35em] mb-3"
                    style={{ color: "var(--inv-acento)" }}
                  >
                    <Texto ruta={`lugares.${i}.nombre`}>{lugar.nombre}</Texto>
                  </p>
                  <p
                    className="text-lg mb-1"
                    style={{ fontFamily: "var(--inv-display)", color: "var(--inv-texto)" }}
                  >
                    {lugar.detalle.split(/[,\n]/)[0]}
                  </p>
                  <p className="text-xs whitespace-pre-line mb-5" style={{ color: "var(--inv-texto-suave)" }}>
                    {lugar.detalle.split(/[,\n]/).slice(1).join(", ").trim()}
                  </p>
                </div>
                {/* Sin el enlace de Google Maps del cliente no hay mapa ni botones: solo la dirección de arriba. */}
                {(() => {
                  const mapa = mapaDeLugar(lugar);
                  if (!mapa) return null;
                  return (
                    <>
                      {datos.mapaIncrustado !== false && <MapaIncrustado mapa={mapa} nombre={lugar.detalle.split(/[,\n]/)[0]} />}
                      <BotonesMapa mapa={mapa} />
                    </>
                  );
                })()}
              </div>
            </Revelar>
          ))}
        </div>

        {datos.horaEvento && (
          <Revelar retraso={200}>
            <p
              className="text-center text-xs uppercase tracking-[0.3em] mt-7"
              style={{ color: "var(--inv-texto-suave)" }}
            >
              A las <strong style={{ color: "var(--inv-acento)" }}>{hora12(datos.horaEvento)}</strong>
            </p>
          </Revelar>
        )}
      </div>
    </Seccion>
  );
}

export function BloqueDressCode({ datos, variante }: { datos: DatosInvitacion; variante: string }) {
  const detalle = datos.dressCodeDetalle;
  const colores = detalle?.colores ?? [];
  const hayDetalle = colores.length > 0 || !!detalle?.evitar || !!detalle?.nota;
  if (!datos.dressCode && !hayDetalle) return null;

  return (
    <Seccion campo="dresscode">
      <Revelar>
        <div className="max-w-md mx-auto text-center">
          <TituloSeccion titulo="Código de vestimenta" icono={<Shirt className="w-4 h-4" />} variante={variante} densidad={datos.densidad} />
          {datos.dressCode && (
            <p
              className="text-2xl sm:text-3xl"
              style={{ fontFamily: "var(--inv-script)", color: "var(--inv-acento)" }}
            >
              {etiquetaDressCode(datos.dressCode)}
            </p>
          )}

          {detalle?.nota && (
            <p className="text-sm leading-relaxed mt-4" style={{ color: "var(--inv-texto-suave)" }}>
              {detalle.nota}
            </p>
          )}

          {colores.length > 0 && (
            <div className="mt-6">
              <ul className="flex flex-wrap justify-center gap-3" aria-label="Colores sugeridos">
                {colores.map((hex) => (
                  <li
                    key={hex}
                    title={nombreDeColor(hex)}
                    aria-label={nombreDeColor(hex)}
                    className="w-9 h-9 rounded-full"
                    style={{ backgroundColor: hex, border: "1px solid var(--inv-linea)", boxShadow: "0 2px 6px rgba(0,0,0,0.12)" }}
                  />
                ))}
              </ul>
              <p className="text-[11px] uppercase tracking-[0.25em] mt-3" style={{ color: "var(--inv-texto-suave)" }}>
                Paleta sugerida
              </p>
            </div>
          )}

          {detalle?.evitar && (
            <p
              className="inline-block text-xs rounded-full px-4 py-2 mt-6"
              style={{ border: "1px solid var(--inv-linea)", color: "var(--inv-texto-suave)", backgroundColor: "var(--inv-tarjeta)" }}
            >
              Por favor evita <strong style={{ color: "var(--inv-texto)" }}>{detalle.evitar}</strong>
            </p>
          )}
        </div>
      </Revelar>
    </Seccion>
  );
}

export function BloqueCronograma({ datos, variante }: { datos: DatosInvitacion; variante: string }) {
  if (!datos.secciones.cronograma || !datos.cronograma.length) return null;
  return (
    <Seccion campo="cronograma">
      <div className="max-w-lg mx-auto">
        <Revelar>
          <TituloSeccion titulo="Programa del día" icono={<Clock className="w-4 h-4" />} variante={variante} densidad={datos.densidad} />
        </Revelar>

        <div className="relative">
          {/* Línea vertical */}
          <div
            className="absolute left-[7px] top-2 bottom-2 w-px"
            style={{ backgroundColor: "var(--inv-linea)" }}
          />
          {datos.cronograma.map((hito, i) => (
            <Revelar key={i} retraso={i * 110} desde="derecha">
              <div className="flex gap-6 pb-8 last:pb-0 relative">
                <span
                  className="w-4 h-4 rounded-full shrink-0 mt-1 z-10"
                  style={{
                    backgroundColor: "var(--inv-fondo)",
                    border: "2px solid var(--inv-acento)",
                  }}
                />
                <div className="-mt-0.5">
                  <p
                    className="text-sm tracking-[0.2em] mb-1"
                    style={{ color: "var(--inv-acento)", fontFamily: "var(--inv-display)" }}
                  >
                    {hora12(hito.hora)}
                  </p>
                  <p className="text-[15px]" style={{ color: "var(--inv-texto)" }}>
                    <Texto ruta={`cronograma.${i}.actividad`}>{hito.actividad}</Texto>
                  </p>
                </div>
              </div>
            </Revelar>
          ))}
        </div>
      </div>
    </Seccion>
  );
}

export function BloquePadrinos({ datos, variante }: { datos: DatosInvitacion; variante: string }) {
  const lista = datos.padrinos ?? [];
  if (!datos.secciones.padrinos || !lista.length) return null;
  return (
    <Seccion campo="padrinos">
      <div className="max-w-2xl mx-auto">
        <Revelar>
          <TituloSeccion titulo="Personas especiales" icono={<Users className="w-4 h-4" />} variante={variante} densidad={datos.densidad} />
        </Revelar>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-6">
          {lista.map((p, i) => (
            <Revelar key={i} retraso={i * 90} desde="escala">
              <div className="text-center">
                <p
                  className="text-[9px] uppercase tracking-[0.3em] mb-1.5"
                  style={{ color: "var(--inv-acento)" }}
                >
                  <Texto ruta={`padrinos.${i}.rol`}>{p.rol}</Texto>
                </p>
                <p className="text-base" style={{ fontFamily: "var(--inv-display)", color: "var(--inv-texto)" }}>
                  <Texto ruta={`padrinos.${i}.nombre`}>{p.nombre}</Texto>
                </p>
              </div>
            </Revelar>
          ))}
        </div>
      </div>
    </Seccion>
  );
}

export function BloqueGaleria({
  datos,
  fotos,
  variante,
  disposicion = "mosaico",
}: {
  datos: DatosInvitacion;
  fotos: Foto[];
  variante: string;
  disposicion?: "mosaico" | "rejilla" | "tira";
}) {
  // El video va de portada, no en la cuadrícula: ahí abriría el visor de
  // fotos con un archivo que no es una foto.
  const soloFotos = fotos.filter((f) => !esVideo(f.nombre));
  if (!datos.secciones.galeria || soloFotos.length < 2) return null;
  return (
    <Seccion campo="galeria">
      <div className="max-w-3xl mx-auto">
        <Revelar>
          <TituloSeccion titulo="Galería" icono={<Camera className="w-4 h-4" />} variante={variante} densidad={datos.densidad} />
        </Revelar>
        <Revelar retraso={100}>
          <Galeria fotos={soloFotos} disposicion={disposicion} />
        </Revelar>
        <p className="text-center text-[10px] mt-4" style={{ color: "var(--inv-texto-suave)" }}>
          Toca cualquier fotografía para ampliarla
        </p>
      </div>
    </Seccion>
  );
}

/** «ejemplo.com/lista» en vez de la dirección entera, para leerlo de un vistazo. */
function etiquetaDeEnlace(url: string): string {
  try {
    const u = new URL(url);
    const texto = u.host.replace(/^www\./, "") + (u.pathname !== "/" ? u.pathname : "");
    return texto.length > 28 ? `${texto.slice(0, 27)}…` : texto;
  } catch {
    return url;
  }
}

/** Una opción de regalo como tarjeta: banco, número para copiar y titular. */
function TarjetaRegalo({ regalo, indice }: { regalo: { titulo: string; detalle: string }; indice: number }) {
  const r = analizarRegalo(regalo);
  const caja = { backgroundColor: "var(--inv-tarjeta)", border: "1px solid var(--inv-linea)" };
  const nombre = (regalo.titulo ?? "").trim();

  // Un enlace sin nombre es solo el enlace: la sección ya dice que es la lista.
  if (r.tipo === "enlace" && r.url && !nombre) {
    return (
      <div className="rounded-lg px-5 py-4 h-full flex items-center justify-between gap-3" style={caja}>
        <span className="flex items-center gap-3 min-w-0">
          <span
            className="w-10 h-10 rounded-xl shrink-0 flex items-center justify-center"
            style={{ border: "1px solid var(--inv-linea)", color: "var(--inv-acento)" }}
            aria-hidden
          >
            <Gift className="w-4 h-4" />
          </span>
          <span className="text-sm truncate block" style={{ color: "var(--inv-texto)" }}>{etiquetaDeEnlace(r.url)}</span>
        </span>
        <CopiarDetalle detalle={r.url} />
      </div>
    );
  }

  return (
    <div className="rounded-lg p-5 h-full" style={caja}>
      <div className="flex items-center gap-3">
        {r.banco ? (
          <span
            className="w-12 h-12 rounded-xl shrink-0 flex items-center justify-center text-[13px] font-bold text-white"
            style={{ backgroundColor: r.banco.color }}
            aria-hidden
          >
            {r.banco.iniciales}
          </span>
        ) : (
          <span
            className="w-12 h-12 rounded-xl shrink-0 flex items-center justify-center"
            style={{ border: "1px solid var(--inv-linea)", color: "var(--inv-acento)" }}
            aria-hidden
          >
            <Gift className="w-5 h-5" />
          </span>
        )}
        <div className="min-w-0">
          {nombre && (
            <p className="text-base leading-tight" style={{ fontFamily: "var(--inv-display)", color: "var(--inv-texto)" }}>
              <Texto ruta={`regalos.${indice}.titulo`}>{regalo.titulo}</Texto>
            </p>
          )}
          {r.tipoCuenta && (
            <p className="text-[11px] mt-0.5" style={{ color: "var(--inv-texto-suave)" }}>
              Cuenta de {r.tipoCuenta.toLowerCase()}
            </p>
          )}
        </div>
      </div>

      {r.tipo === "cuenta" && r.numero && (
        <>
          <div
            className="mt-4 flex items-center justify-between gap-3 rounded-lg px-4 py-3"
            style={{ backgroundColor: "var(--inv-fondo)", border: "1px solid var(--inv-linea)" }}
          >
            <span className="text-sm tracking-wide break-all" style={{ color: "var(--inv-texto)" }}>{r.numero}</span>
            <CopiarDetalle detalle={r.numero} />
          </div>
          {r.titular && (
            <p className="text-xs mt-3" style={{ color: "var(--inv-texto-suave)" }}>
              Titular: <strong style={{ color: "var(--inv-texto)" }}>{r.titular}</strong>
            </p>
          )}
        </>
      )}

      {r.tipo === "enlace" && r.url && (
        <div className="mt-4 flex justify-end">
          <CopiarDetalle detalle={r.url} />
        </div>
      )}

      {r.tipo === "texto" && regalo.detalle && (
        <p className="text-xs mt-4 leading-relaxed break-words" style={{ color: "var(--inv-texto-suave)" }}>
          <Texto ruta={`regalos.${indice}.detalle`}>{regalo.detalle}</Texto>
        </p>
      )}
    </div>
  );
}

export function BloqueRegalos({ datos, variante }: { datos: DatosInvitacion; variante: string }) {
  if (!datos.secciones.regalos || !datos.regalos.length) return null;
  // Con solo enlaces la sección es la «Lista de regalos»; con cuentas, la mesa completa.
  const soloEnlaces = datos.regalos.every((g) => analizarRegalo(g).tipo === "enlace");
  return (
    <Seccion campo="regalos">
      <div className="max-w-3xl mx-auto">
        <Revelar>
          <TituloSeccion titulo={soloEnlaces ? "Lista de regalos" : "Mesa de regalos"} icono={<Gift className="w-4 h-4" />} variante={variante} densidad={datos.densidad} />
        </Revelar>
        <Revelar retraso={100}>
          <p className="text-center text-sm mb-7 leading-relaxed max-w-lg mx-auto" style={{ color: "var(--inv-texto-suave)" }}>
            Tu presencia es el mejor regalo. Si además deseas obsequiarnos algo,
            aquí tienes algunas opciones.
          </p>
        </Revelar>
        <div className={datos.regalos.length > 1 ? "grid sm:grid-cols-2 gap-4" : "max-w-lg mx-auto"}>
          {datos.regalos.map((regalo, i) => (
            <Revelar key={i} retraso={i * 100}>
              <TarjetaRegalo regalo={regalo} indice={i} />
            </Revelar>
          ))}
        </div>
      </div>
    </Seccion>
  );
}

export function BloqueNotas({ datos, variante }: { datos: DatosInvitacion; variante: string }) {
  const lista = datos.notas ?? [];
  if (!datos.secciones.notas || !lista.length) return null;
  return (
    <Seccion campo="notas">
      <div className="max-w-2xl mx-auto">
        <Revelar>
          <TituloSeccion titulo="Detalles a tener en cuenta" icono={<Info className="w-4 h-4" />} variante={variante} densidad={datos.densidad} />
        </Revelar>
        <div className="grid sm:grid-cols-2 gap-4">
          {lista.map((nota, i) => (
            <Revelar key={i} retraso={i * 100}>
              <div
                className="rounded-lg p-5 h-full"
                style={{ backgroundColor: "var(--inv-tarjeta)", border: "1px solid var(--inv-linea)" }}
              >
                <p
                  className="text-[10px] uppercase tracking-[0.28em] mb-2"
                  style={{ color: "var(--inv-acento)" }}
                >
                  <Texto ruta={`notas.${i}.titulo`}>{nota.titulo}</Texto>
                </p>
                <p className="text-sm leading-relaxed" style={{ color: "var(--inv-texto-suave)" }}>
                  <Texto ruta={`notas.${i}.texto`}>{nota.texto}</Texto>
                </p>
              </div>
            </Revelar>
          ))}
        </div>
      </div>
    </Seccion>
  );
}

export function BloqueRsvp({ datos, variante }: { datos: DatosInvitacion; variante: string }) {
  // Sin número de WhatsApp la confirmación sigue valiendo si el cliente la recibe en su panel.
  const destinatarios = todosLosDestinatarios(datos.rsvp);
  if (!datos.secciones.rsvp || (destinatarios.length === 0 && !datos.rsvp.whatsapp && datos.rsvp.canal !== "panel")) return null;
  return (
    <Seccion campo="rsvp">
      <div className="max-w-md mx-auto">
        <Revelar>
          <TituloSeccion titulo="Confirma tu asistencia" icono={<Sparkles className="w-4 h-4" />} variante={variante} densidad={datos.densidad} />
        </Revelar>
        <Revelar retraso={100}>
          <Rsvp
            titulo={datos.titulo}
            whatsapp={datos.rsvp.whatsapp ?? ""}
            destinatarios={destinatarios}
            fechaLimite={datos.rsvp.fechaLimite}
            acompanantes={datos.rsvp.acompanantes}
            preguntas={datos.rsvp.preguntas}
          />
        </Revelar>
      </div>
    </Seccion>
  );
}

export function BloqueMensajeFinal({ datos, fotos = [] }: { datos: DatosInvitacion; fotos?: Foto[] }) {
  if (!datos.mensajeFinal) return null;
  const foto = fotos.find((f) => f.url && !esVideo(f.nombre));

  // Sin foto, el cierre de siempre: la despedida sola.
  if (!foto) {
    return (
      <Seccion className="pt-4" campo="cierre">
        <Revelar>
          <p
            className="max-w-lg mx-auto text-center text-2xl sm:text-3xl leading-snug"
            style={{ fontFamily: "var(--inv-script)", color: "var(--inv-acento)" }}
          >
            <Texto ruta="mensajeFinal">{datos.mensajeFinal}</Texto>
          </p>
        </Revelar>
      </Seccion>
    );
  }

  // Con foto: la portada vuelve, atenuada con el color del fondo, para cerrar
  // con la despedida, los nombres y el cuándo y dónde.
  const lugar = datos.lugares[0]?.detalle.split(/[,\n]/)[0]?.trim();
  const cuando = [datos.fechaEvento ? fechaSinDiaSemana(datos.fechaEvento) : "", lugar].filter(Boolean).join(" · ");
  return (
    <section className="relative overflow-hidden px-5 py-24 text-center" data-campo="cierre">
      {/* eslint-disable-next-line @next/next/no-img-element -- la foto del cliente, ya optimizada */}
      <img src={foto.url} alt="" aria-hidden className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
      <div className="absolute inset-0" style={{ backgroundColor: "color-mix(in srgb, var(--inv-fondo) 88%, transparent)" }} />
      <Revelar>
        <div className="relative max-w-lg mx-auto">
          <p className="text-2xl sm:text-3xl leading-snug" style={{ fontFamily: "var(--inv-script)", color: "var(--inv-acento)" }}>
            <Texto ruta="mensajeFinal">{datos.mensajeFinal}</Texto>
          </p>
          <div className="w-14 h-px mx-auto my-6" style={{ backgroundColor: "var(--inv-acento)", opacity: 0.6 }} />
          <p className="text-[11px] uppercase tracking-[0.35em] mb-3" style={{ color: "var(--inv-texto-suave)" }}>Con amor</p>
          <p className="text-3xl sm:text-4xl" style={{ fontFamily: "var(--inv-display)", color: "var(--inv-texto)" }}>
            {datos.titulo}
          </p>
          {cuando && (
            <p className="text-[11px] uppercase tracking-[0.25em] mt-5" style={{ color: "var(--inv-texto)", opacity: 0.8 }}>
              {cuando}
            </p>
          )}
        </div>
      </Revelar>
    </section>
  );
}

/** Cuerpo estándar: el orden que usan casi todas las plantillas. */
export function CuerpoEstandar({
  datos,
  fotos,
  variante,
  disposicionGaleria = "mosaico",
  estiloContador = "tarjetas",
}: {
  datos: DatosInvitacion;
  fotos: Foto[];
  variante: string;
  disposicionGaleria?: "mosaico" | "rejilla" | "tira";
  estiloContador?: "tarjetas" | "lineal" | "circulos";
}) {
  return (
    <main className="relative z-10">
      {/* La cuenta regresiva se alimenta de la fecha y la hora, que se
          editan en la tarjeta "Portada". */}
      <Seccion className="pb-4" campo="portada">
        <BloqueContador datos={datos} estiloContador={estiloContador} />
      </Seccion>
      <BloqueHistoria datos={datos} variante={variante} />
      <BloqueLugares datos={datos} variante={variante} />
      <BloqueDressCode datos={datos} variante={variante} />
      <BloqueCronograma datos={datos} variante={variante} />
      <BloquePadrinos datos={datos} variante={variante} />
      <BloqueGaleria datos={datos} fotos={fotos} variante={variante} disposicion={disposicionGaleria} />
      <BloqueRegalos datos={datos} variante={variante} />
      <BloqueNotas datos={datos} variante={variante} />
      <BloqueRsvp datos={datos} variante={variante} />
      <BloqueMensajeFinal datos={datos} fotos={fotos} />
    </main>
  );
}
