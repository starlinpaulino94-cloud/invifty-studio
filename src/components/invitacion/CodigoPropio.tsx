"use client";

import { useEffect, useRef, useState } from "react";
import {
  ATRIBUTOS_SANDBOX, CANAL, aplicarMarcadores, esMensajeRsvp, inyectarMusica, inyectarPuente,
} from "@/lib/codigo";
import { fechaLarga } from "@/lib/fechas";
import { aplicarCampos } from "@/lib/plantilla-html";
import { enlacesDeAvisoWhatsApp, todosLosDestinatarios } from "@/lib/rsvp";
import { useInvitacion } from "./base/Contexto";
import type { DatosInvitacion, FotoInvitacion } from "@/lib/tipos";

/**
 * Muestra una invitación hecha fuera del sistema (por ejemplo con IA).
 *
 * Va dentro de un iframe con `sandbox` y SIN `allow-same-origin`: el
 * navegador le da un origen opaco, así que el código pegado no puede leer
 * la sesión del equipo ni tocar la página que lo contiene. Ver lib/codigo.ts.
 *
 * El contador de visitas y la vista previa al compartir viven en la página
 * de fuera, así que siguen funcionando igual que en las demás invitaciones.
 *
 * PUENTE DE CONFIRMACIONES
 * -------------------------
 * Ese mismo aislamiento impide que el código pegado llame a nuestra API.
 * Por eso manda un mensaje y es este componente quien guarda. Se acepta el
 * mensaje SOLO si viene de nuestro propio iframe (`event.source`): el
 * origen no sirve para comprobarlo, porque en un iframe aislado siempre
 * llega como "null" y cualquier página podría falsificarlo.
 */
export default function CodigoPropio({
  html,
  datos,
  fotos,
  archivos,
  seccionesDisponibles,
}: {
  html: string | null;
  datos: DatosInvitacion;
  fotos: FotoInvitacion[];
  /** Archivos alojados aparte (id → dirección firmada); ver lib/codigo-medios.ts. */
  archivos?: Record<string, string>;
  /**
   * Las secciones del plan que el pedido tiene (ids de lib/secciones.ts). Las
   * partes del diseño ligadas a otra se ocultan. Sin esto no se aplica el plan.
   */
  seccionesDisponibles?: string[];
}) {
  const { slug, esBorrador } = useInvitacion();
  const marco = useRef<HTMLIFrameElement>(null);
  // Tras guardar una confirmación se ofrece avisar al anfitrión por WhatsApp (si tiene número puesto).
  const [avisosWhatsApp, setAvisosWhatsApp] = useState<{ etiqueta: string; url: string }[]>([]);
  const destinatarios = todosLosDestinatarios(datos.rsvp);
  // Una clave estable para no volver a montar el oyente en cada dibujo.
  const clavesDestinatarios = JSON.stringify(destinatarios);

  // Primero los campos de la plantilla editable (colores, textos, imágenes…)
  // y después los marcadores de siempre: un campo puede valer {{FOTO_2}}.
  const opcionesDePlan = seccionesDisponibles
    ? { seccionDisponible: (id: string) => seccionesDisponibles.includes(id) }
    : undefined;

  const base = aplicarMarcadores(aplicarCampos(html ?? "", datos.plantillaHtml, datos, opcionesDePlan), {
    fotos,
    archivos,
    titulo: datos.titulo,
    fecha: datos.fechaEvento ? fechaLarga(datos.fechaEvento) : "",
  });
  // La canción que se subió desde el panel: si el HTML no trae su propia música, se le
  // añade un botón flotante para activarla (si ya la trae, se cambia ahí, sin duplicar).
  const direccionMusica = datos.efectos?.musica ? (datos.musicaUrl ?? "") : "";
  const contenido = inyectarPuente(direccionMusica ? inyectarMusica(base, direccionMusica) : base);

  useEffect(() => {
    const alRecibir = async (evento: MessageEvent) => {
      // La comprobación que sostiene todo: solo hablamos con NUESTRO iframe.
      if (!marco.current || evento.source !== marco.current.contentWindow) return;
      if (!esMensajeRsvp(evento.data)) return;

      const { id, datos: enviados } = evento.data;

      const responder = (resultado: { ok: boolean; error?: string }) =>
        marco.current?.contentWindow?.postMessage(
          { canal: CANAL, accion: "rsvp:respuesta", id, resultado },
          "*"
        );

      // En la vista previa del equipo no se guardan confirmaciones de prueba.
      if (esBorrador || !slug) {
        responder({ ok: true });
        return;
      }

      try {
        const res = await fetch(`/api/invitacion/${slug}/rsvp`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nombre: String(enviados.nombre ?? ""),
            asiste: enviados.asiste !== false,
            cantidad: Number(enviados.cantidad ?? 1),
            nota: String(enviados.nota ?? ""),
          }),
        });
        const cuerpo = await res.json().catch(() => ({}));
        responder(res.ok ? { ok: true } : { ok: false, error: cuerpo.error });
        if (res.ok) {
          setAvisosWhatsApp(
            enlacesDeAvisoWhatsApp(
              {
                titulo: datos.titulo,
                nombre: String(enviados.nombre ?? ""),
                asiste: enviados.asiste !== false,
                cantidad: Number(enviados.cantidad ?? 1),
                nota: String(enviados.nota ?? ""),
              },
              JSON.parse(clavesDestinatarios)
            )
          );
        }
      } catch {
        responder({ ok: false, error: "No pudimos guardar tu confirmación. Revisa tu conexión." });
      }
    };

    window.addEventListener("message", alRecibir);
    return () => window.removeEventListener("message", alRecibir);
  }, [slug, esBorrador, clavesDestinatarios, datos.titulo]);

  if (!contenido.trim()) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#0D0D0F] px-6 text-center">
        <div>
          <p className="text-white/70 text-sm">Esta invitación todavía no tiene contenido.</p>
          {esBorrador && (
            <p className="text-white/35 text-xs mt-2">
              Pega el código en el editor del panel para verla aquí.
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col bg-white">
      {esBorrador && slug && (
        <div className="bg-amber-500 text-black text-center text-xs font-bold py-2 px-4 shrink-0">
          ⚠ BORRADOR — Solo visible para el equipo Invifty. Publica la invitación para compartirla.
        </div>
      )}
      <iframe
        ref={marco}
        srcDoc={contenido}
        sandbox={ATRIBUTOS_SANDBOX}
        title={datos.titulo || "Invitación"}
        className="flex-1 w-full border-0"
      />
      {avisosWhatsApp.length > 0 && (
        <div
          role="status"
          className="fixed left-3 right-3 bottom-3 z-50 mx-auto max-w-sm rounded-2xl bg-white shadow-xl border border-gray-200 px-4 py-3"
        >
          <div className="flex items-start gap-3">
            <p className="text-xs text-gray-700 flex-1 leading-snug">
              ¡Gracias! Tu respuesta quedó registrada. Si quieres, avísale también por WhatsApp.
            </p>
            <button type="button" onClick={() => setAvisosWhatsApp([])} aria-label="Cerrar" className="shrink-0 text-gray-400 hover:text-gray-700 text-lg leading-none">
              ×
            </button>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {avisosWhatsApp.map((a) => (
              <a
                key={a.url}
                href={a.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl px-3 py-2"
              >
                {a.etiqueta}
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
