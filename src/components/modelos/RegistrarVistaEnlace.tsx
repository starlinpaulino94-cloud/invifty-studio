"use client";

import { useEffect } from "react";

/**
 * Avisa al servidor de que alguien abrió este enlace privado. No pinta nada y
 * no puede romper la página. Cuenta UNA vez por pestaña: recargar no suma.
 */
export default function RegistrarVistaEnlace({ token }: { token: string }) {
  useEffect(() => {
    const clave = `enlace-visto:${token}`;
    try {
      if (sessionStorage.getItem(clave)) return;
      sessionStorage.setItem(clave, "1");
    } catch {
      // Sin sessionStorage se cuenta igual: mejor una apertura de más que ninguna.
    }
    try {
      void fetch("/api/public/enlace-vista", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token }),
        keepalive: true,
      }).catch(() => {});
    } catch {
      // Contar aperturas nunca estorba.
    }
  }, [token]);

  return null;
}
