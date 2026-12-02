import { ImageResponse } from "next/og";

/**
 * La tarjeta que se ve al mandar el catálogo por WhatsApp. Sin fotos ni datos
 * de nadie: la marca y lo que encontrarán al abrirlo.
 */
export const alt = "Modelos de invitación digital — Invifty";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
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
          background: "#0B0B0C",
          color: "#F6F3EC",
        }}
      >
        <div style={{ display: "flex", width: 90, height: 2, background: "#D4AF37", marginBottom: 40 }} />
        <div style={{ fontSize: 30, letterSpacing: 12, color: "#D4AF37", textTransform: "uppercase" }}>Invifty</div>
        <div style={{ fontSize: 84, marginTop: 28, fontFamily: "serif" }}>Modelos de invitación</div>
        <div style={{ fontSize: 32, marginTop: 24, color: "#A9A296" }}>Elige el diseño y mira cómo se vería</div>
        <div style={{ display: "flex", width: 90, height: 2, background: "#D4AF37", marginTop: 44 }} />
      </div>
    ),
    { ...size }
  );
}
