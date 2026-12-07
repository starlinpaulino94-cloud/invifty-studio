"use client";

import { MessageCircle } from "lucide-react";
import { enlaceWhatsApp, instagramDe, type CreditosAgencia as Datos } from "@/lib/creditos-agencia";

/**
 * LA SECCIÓN DE CRÉDITOS DE LA AGENCIA
 * =====================================
 * Va en lo último de la invitación y es deliberadamente callada: mucho aire,
 * un logo pequeño, una línea fina. Todo el color sale de la paleta del
 * diseño (variables --inv-*), así que se integra con cualquier plantilla.
 *
 * El logo es negro sobre transparente y se pinta como máscara con el color
 * del texto de la paleta: sobre un fondo claro queda casi negro y sobre uno
 * oscuro se vuelve claro, sin cuadro blanco en ningún caso.
 *
 * Las líneas opcionales (Instagram, zona) no se dibujan si no hay dato.
 */
const ANCHO_LOGO = 92; // px: entre 80 y 100

export default function CreditosAgencia({ datos }: { datos: Datos }) {
  const wa = enlaceWhatsApp(datos.whatsapp);
  const ig = instagramDe(datos.instagram);
  const zona = datos.zona?.trim();

  return (
    <section
      aria-label="Organización y coordinación"
      className="relative z-10 px-6 pt-4 pb-24 text-center"
      data-creditos-agencia
    >
      <div className="max-w-xs mx-auto flex flex-col items-center">
        <div className="w-10 h-px mb-10" style={{ backgroundColor: "var(--inv-linea)" }} />

        <p className="text-[9px] uppercase tracking-[0.42em] mb-7" style={{ color: "var(--inv-texto-suave)" }}>
          ORGANIZACIÓN Y COORDINACIÓN
        </p>

        <div
          role="img"
          aria-label={datos.logoAlt}
          style={{
            width: ANCHO_LOGO,
            height: ANCHO_LOGO,
            backgroundColor: "var(--inv-texto)",
            opacity: 0.85,
            WebkitMaskImage: `url(${datos.logo})`,
            maskImage: `url(${datos.logo})`,
            WebkitMaskRepeat: "no-repeat",
            maskRepeat: "no-repeat",
            WebkitMaskPosition: "center",
            maskPosition: "center",
            WebkitMaskSize: "contain",
            maskSize: "contain",
          }}
        />

        <p
          className="mt-6 text-[13px] leading-relaxed tracking-[0.12em]"
          style={{ fontFamily: "var(--inv-display)", color: "var(--inv-texto)" }}
        >
          {datos.nombre}
        </p>

        {wa && (
          <a
            href={wa}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-7 inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[10px] uppercase tracking-[0.22em] transition-opacity hover:opacity-70"
            style={{ border: "0.5px solid var(--inv-acento)", color: "var(--inv-acento)" }}
          >
            <MessageCircle className="w-3.5 h-3.5" aria-hidden />
            Contactar por WhatsApp
          </a>
        )}

        <p className="mt-5 text-xs tracking-[0.18em]" style={{ color: "var(--inv-texto-suave)" }}>
          {datos.telefono}
        </p>

        {ig && (
          <a
            href={ig.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 text-xs tracking-[0.12em] transition-opacity hover:opacity-70"
            style={{ color: "var(--inv-texto-suave)" }}
          >
            {ig.texto}
          </a>
        )}

        {zona && (
          <p className="mt-2 text-[10px] uppercase tracking-[0.3em]" style={{ color: "var(--inv-texto-suave)" }}>
            {zona}
          </p>
        )}
      </div>
    </section>
  );
}
