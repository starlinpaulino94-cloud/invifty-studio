"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import { TIPOS_EVENTO, ORDEN_TIPOS_EVENTO } from "@/lib/planes";
import type { TipoEvento } from "@/lib/tipos";

function enlaceCon(urlBase: string, codigo: string, evento: TipoEvento | ""): string {
  const q = new URLSearchParams({ ag: codigo });
  if (evento) q.set("evento", evento);
  return `${urlBase.replace(/\/+$/, "")}/modelos?${q.toString()}`;
}

function BotonCopiar({ texto, etiqueta }: { texto: string; etiqueta: string }) {
  const [hecho, setHecho] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try { await navigator.clipboard.writeText(texto); setHecho(true); setTimeout(() => setHecho(false), 2000); } catch { /* el navegador no dejó copiar */ }
      }}
      className="inline-flex items-center justify-center gap-1.5 w-full sm:w-auto text-sm sm:text-xs font-semibold border border-gray-200 hover:border-gray-400 rounded-xl px-4 sm:px-3 min-h-12 sm:min-h-11 bg-white"
    >
      {hecho ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />} {hecho ? "Copiado" : etiqueta}
    </button>
  );
}

/**
 * «Mi enlace»: el enlace de la agencia con botón de copiar, QR en PNG y SVG para
 * imprimir, el texto de WhatsApp listo y una variante por tipo de evento. TODAS
 * conservan el código de la agencia (así se le atribuyen sus clientes). El enlace
 * solo lleva el código público: nunca datos internos.
 */
export default function EnlaceAgencia({ urlBase, codigo, nombreAgencia }: { urlBase: string; codigo: string; nombreAgencia: string }) {
  const [evento, setEvento] = useState<TipoEvento | "">("");
  const enlace = enlaceCon(urlBase, codigo, evento);
  const [png, setPng] = useState("");
  const [svg, setSvg] = useState("");

  useEffect(() => {
    let vivo = true;
    import("qrcode").then(async (QR) => {
      const [p, s] = await Promise.all([
        QR.toDataURL(enlace, { width: 480, margin: 2, errorCorrectionLevel: "M" }),
        QR.toString(enlace, { type: "svg", margin: 2, errorCorrectionLevel: "M" }),
      ]);
      if (vivo) { setPng(p); setSvg("data:image/svg+xml;charset=utf-8," + encodeURIComponent(s)); }
    });
    return () => { vivo = false; };
  }, [enlace]);

  const texto =
    `¡Hola! 💛 Mira estas plantillas de invitaciones digitales${evento ? ` para ${TIPOS_EVENTO[evento].toLowerCase()}` : ""} y elige la que más te guste:\n\n` +
    `${enlace}\n\nCuando elijas tu plantilla, nosotros te confirmamos el plan y el pago.`;

  return (
    <div className="space-y-5">
      <div className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm space-y-3">
        <div>
          <label htmlFor="en-evento" className="block text-xs font-semibold text-gray-600 mb-1">¿Para qué tipo de evento?</label>
          <select
            id="en-evento" value={evento} onChange={(e) => setEvento(e.target.value as TipoEvento | "")}
            className="w-full sm:w-64 border border-gray-200 focus:border-[#D4AF37] rounded-xl px-3 py-2.5 text-base sm:text-sm bg-white focus:outline-none min-h-11"
          >
            <option value="">Todos (el enlace general)</option>
            {ORDEN_TIPOS_EVENTO.map((t) => <option key={t} value={t}>{TIPOS_EVENTO[t]}</option>)}
          </select>
        </div>
        <code className="block text-xs bg-gray-50 border border-gray-100 rounded-xl px-3 py-2.5 break-all">{enlace}</code>
        <div className="flex flex-wrap gap-2">
          <BotonCopiar texto={enlace} etiqueta="Copiar enlace" />
          <BotonCopiar texto={texto} etiqueta="Copiar mensaje de WhatsApp" />
        </div>
        <pre className="whitespace-pre-wrap text-xs text-gray-600 bg-[#FBF6E6] border border-[#EBDDB0] rounded-xl px-3 py-2.5 font-sans">{texto}</pre>
      </div>

      <div className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm">
        <h3 className="font-serif text-base text-gray-900">Código QR para imprimir</h3>
        <p className="text-xs text-gray-500 mt-1">Al escanearlo con el celular abre el espacio de plantillas y los clientes quedan a nombre de {nombreAgencia}.</p>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          {png ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={png} alt={`Código QR del enlace de ${nombreAgencia}`} width={192} height={192} className="border border-gray-100 rounded-xl" />
          ) : (
            <div className="w-48 h-48 rounded-xl bg-gray-50 border border-gray-100 animate-pulse" aria-hidden />
          )}
          <div className="flex flex-col gap-2">
            {png && <a href={png} download={`qr-${codigo}${evento ? `-${evento}` : ""}.png`} className="inline-flex items-center gap-1.5 text-xs font-semibold border border-gray-200 hover:border-gray-400 rounded-xl px-3 min-h-11 bg-white"><Download className="w-3.5 h-3.5" /> Descargar PNG</a>}
            {svg && <a href={svg} download={`qr-${codigo}${evento ? `-${evento}` : ""}.svg`} className="inline-flex items-center gap-1.5 text-xs font-semibold border border-gray-200 hover:border-gray-400 rounded-xl px-3 min-h-11 bg-white"><Download className="w-3.5 h-3.5" /> Descargar SVG (imprenta)</a>}
          </div>
        </div>
      </div>
    </div>
  );
}
