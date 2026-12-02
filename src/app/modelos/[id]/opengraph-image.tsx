import { ImageResponse } from "next/og";
import { PALETAS } from "@/config/diseno";
import { PLANTILLAS } from "@/config/plantillas";

/**
 * La tarjeta de UN modelo al compartir su enlace: su nombre y los colores
 * con los que se ve, no la tarjeta genérica del catálogo.
 */
export const alt = "Modelo de invitación digital — Invifty";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const meta = PLANTILLAS.find((p) => p.id === id);
  const paleta = PALETAS[meta?.paletaSugerida ?? ""] ?? PALETAS[Object.keys(PALETAS)[0]];

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: paleta.fondo,
          color: paleta.texto,
        }}
      >
        <div style={{ display: "flex", width: 90, height: 2, background: paleta.acento, marginBottom: 40 }} />
        <div style={{ fontSize: 30, letterSpacing: 12, color: paleta.acento, textTransform: "uppercase" }}>
          Modelo de invitación
        </div>
        <div style={{ fontSize: 96, marginTop: 28, fontFamily: "serif" }}>{meta?.nombre ?? "Modelo"}</div>
        <div style={{ display: "flex", gap: 16, marginTop: 44 }}>
          {[paleta.fondo, paleta.tarjeta, paleta.acento, paleta.acentoClaro, paleta.texto].map((c, i) => (
            <div
              key={i}
              style={{ display: "flex", width: 56, height: 56, borderRadius: 28, background: c, border: `2px solid ${paleta.acento}` }}
            />
          ))}
        </div>
        <div style={{ fontSize: 28, marginTop: 40, color: paleta.textoSuave }}>Invifty</div>
      </div>
    ),
    { ...size }
  );
}
