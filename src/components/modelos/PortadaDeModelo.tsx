import { formatoFecha } from "@/lib/planes";
import type { VistaDeModelo } from "@/config/vitrina";

/**
 * LA PORTADA DE UN MODELO, dibujada
 * ==================================
 * Lo que se ve en cada tarjeta de la vitrina: la paleta y las letras de la
 * plantilla (sus fuentes reales), con la foto de muestra si hay una con
 * licencia verificada. No es la invitación en vivo —esa se abre con «Ver en
 * vivo»—, es su retrato: ligero, nítido y reconocible de un vistazo.
 *
 * Todo es de ejemplo: nombres y fecha inventados.
 */

/** Las iniciales de «Camila & Lucas» → «C & L»; sirve de monograma cuando no hay foto. */
function iniciales(titulo: string): string {
  const partes = titulo.split(/\s*&\s*|\s+y\s+/i).map((p) => p.trim()).filter(Boolean);
  if (partes.length >= 2) return `${partes[0][0]} & ${partes[1][0]}`.toUpperCase();
  return (titulo.trim()[0] ?? "").toUpperCase();
}

export default function PortadaDeModelo({ v, tamano = "tarjeta" }: { v: VistaDeModelo; tamano?: "tarjeta" | "celular" }) {
  const claro = !v.oscura;
  const grande = tamano === "celular";

  return (
    <div className="relative w-full h-full overflow-hidden select-none" style={{ backgroundColor: v.fondo, color: v.texto }}>
      {v.foto ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={v.foto} alt="" loading="lazy" decoding="async" className="absolute inset-0 w-full h-full object-cover" />
          <div
            className="absolute inset-0"
            style={{
              background: `linear-gradient(to bottom, ${v.fondo}00 0%, ${v.fondo}40 28%, ${v.fondo}D9 55%, ${v.fondo} 80%)`,
            }}
          />
        </>
      ) : (
        <>
          <div
            className="absolute inset-0"
            style={{
              background: `radial-gradient(ellipse at 50% 28%, ${v.tarjeta} 0%, ${v.fondo} 70%)`,
            }}
          />
          {/* Monograma grande y tenue: la plantilla sin foto también luce. */}
          <div
            className="absolute inset-x-0 top-[16%] text-center leading-none"
            style={{
              fontFamily: v.fuenteTitulo,
              color: v.acento,
              opacity: 0.16,
              fontSize: grande ? 150 : 124,
            }}
          >
            {iniciales(v.titulo)}
          </div>
        </>
      )}

      {/* Marco fino, como el borde de una tarjeta de papel. */}
      <div className="absolute inset-3 rounded-[14px] pointer-events-none" style={{ border: `1px solid ${v.acento}${claro ? "66" : "55"}` }} />

      <div className="absolute inset-x-0 bottom-0 px-6 pb-9 text-center">
        <p style={{ fontFamily: v.fuenteScript, color: v.acento, fontSize: grande ? 26 : 24, lineHeight: 1.1 }}>{v.frase}</p>
        <h3
          className="mt-2"
          style={{
            fontFamily: v.fuenteTitulo,
            fontSize: grande ? 30 : 27,
            lineHeight: 1.08,
            letterSpacing: "0.04em",
            color: v.texto,
          }}
        >
          {v.titulo}
        </h3>
        <div className="mt-3 mx-auto flex items-center justify-center gap-2" aria-hidden>
          <span className="h-px w-9" style={{ background: v.acento }} />
          <span className="w-1.5 h-1.5 rotate-45" style={{ background: v.acento }} />
          <span className="h-px w-9" style={{ background: v.acento }} />
        </div>
        <p className="mt-3 text-[10px] uppercase tracking-[0.28em]" style={{ color: v.acento }}>
          {formatoFecha(v.fecha)}
        </p>
      </div>
    </div>
  );
}
