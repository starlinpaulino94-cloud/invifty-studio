"use client";

import { useEffect } from "react";

/**
 * Avisa al servidor de que alguien abrió esta página del espacio de plantillas.
 * No pinta nada, no espera respuesta y no puede romper la página: si falla,
 * nadie lo nota. Se hace desde el navegador (no al renderizar) para que los
 * rastreadores y las vistas previas de enlaces no cuenten como visitas.
 */
export default function RegistrarVista({
  evento,
  plantilla,
  tipoEvento,
  agencia,
}: {
  evento: "vista_espacio" | "vista_plantilla";
  plantilla?: string;
  tipoEvento?: string;
  agencia: string | null;
}) {
  useEffect(() => {
    try {
      void fetch("/api/public/vista", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ evento, plantilla, tipo_evento: tipoEvento, agencia }),
        keepalive: true,
      }).catch(() => {});
    } catch {
      // Contar visitas nunca estorba.
    }
  }, [evento, plantilla, tipoEvento, agencia]);

  return null;
}
