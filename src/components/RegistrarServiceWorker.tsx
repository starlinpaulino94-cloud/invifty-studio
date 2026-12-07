"use client";

import { useEffect } from "react";

/**
 * Registra el service worker de las apps instalables (solo pantalla «sin conexión»: no guarda datos).
 * `alcance` lo limita a su propia app: «/agencia/» o «/portal/». Si el navegador no lo soporta, no pasa nada.
 */
export default function RegistrarServiceWorker({ alcance }: { alcance: string }) {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: alcance }).catch(() => { /* sin SW la app funciona igual */ });
  }, [alcance]);
  return null;
}
