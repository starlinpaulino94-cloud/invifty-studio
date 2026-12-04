"use client";

import { useState } from "react";
import { Check, Link2 } from "lucide-react";

/**
 * «COPIAR ENLACE» DE UNA PLANTILLA
 * =================================
 * La agencia (o el cliente) copia el enlace de ESTA plantilla para mandarlo
 * por WhatsApp. El enlace abre exactamente esta plantilla y conserva el
 * código de la agencia (`ag`), para que quien lo abra quede atribuido a ella.
 * No arrastra nada más: ni los UTM de quien lo copia ni su cookie.
 */
export default function CopiarEnlace({ evento, agencia }: { evento: string; agencia: string | null }) {
  const [copiado, setCopiado] = useState(false);

  const copiar = async () => {
    const q = new URLSearchParams({ evento });
    if (agencia) q.set("ag", agencia);
    const url = `${window.location.origin}${window.location.pathname}?${q.toString()}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Sin permiso de portapapeles (navegador viejo o iframe): el aviso del prompt lo deja copiar a mano.
      window.prompt("Copia este enlace:", url);
    }
    setCopiado(true);
    window.setTimeout(() => setCopiado(false), 2500);
  };

  return (
    <button
      type="button"
      onClick={copiar}
      aria-live="polite"
      className="inline-flex items-center gap-1.5 rounded-full border border-white/25 px-3 py-2 text-xs font-semibold text-[#D8D0BF] hover:text-white hover:border-white/60 transition"
    >
      {copiado ? <Check className="w-4 h-4 text-[#E2C46B]" /> : <Link2 className="w-4 h-4" />}
      <span className="hidden sm:inline">{copiado ? "Enlace copiado" : "Copiar enlace"}</span>
    </button>
  );
}
