"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import { armarEnlaceDeCampana, slugDeCampana } from "@/lib/canales";

/**
 * GENERADOR DE ENLACES DE CAMPAÑA
 * ================================
 * Arma el enlace con sus UTM sin errores de dedo y deja su QR para imprimir.
 * La campaña se escribe siempre igual (lib/canales.ts): sin esto, «bodas-dic»
 * y «Bodas_Dic» serían dos campañas en el reporte. Las campañas ya usadas se
 * ofrecen para repetirlas tal cual.
 */

const input =
  "w-full bg-white border border-gray-200 focus:border-[#D4AF37] rounded-xl px-4 py-3 text-sm text-gray-900 focus:outline-none transition-colors";
const label = "block text-xs font-semibold text-gray-600 mb-1.5";

const EVENTOS = [
  ["", "Todos los eventos"], ["boda", "Boda"], ["xv_anos", "XV años"], ["cumpleanos", "Cumpleaños"],
  ["baby_shower", "Baby shower"], ["bautizo", "Bautizo"], ["comunion", "Primera comunión"],
  ["aniversario", "Aniversario"], ["graduacion", "Graduación"],
] as const;

export default function GeneradorEnlaces({
  urlStudio,
  urlWeb,
  campanasUsadas,
}: {
  urlStudio: string;
  urlWeb: string;
  campanasUsadas: string[];
}) {
  const [destino, setDestino] = useState<"vitrina" | "web" | "otra">("vitrina");
  const [evento, setEvento] = useState("");
  const [otra, setOtra] = useState("");
  const [canal, setCanal] = useState<"anuncio" | "referido" | "web">("anuncio");
  const [plataforma, setPlataforma] = useState("instagram");
  const [campana, setCampana] = useState("");
  const [contenido, setContenido] = useState("");
  const [copiado, setCopiado] = useState(false);
  const [qr, setQr] = useState("");

  const base = useMemo(() => {
    if (destino === "web") return urlWeb;
    if (destino === "otra") return otra.trim();
    return `${urlStudio}/modelos${evento ? `?evento=${evento}` : ""}`;
  }, [destino, evento, otra, urlStudio, urlWeb]);

  const resultado = useMemo(
    () => armarEnlaceDeCampana({ destino: base, canal, plataforma, campana, contenido }),
    [base, canal, plataforma, campana, contenido]
  );
  const enlace = resultado.ok ? resultado.url : "";

  // El QR se vuelve a dibujar cada vez que cambia el enlace; se carga la librería solo al hacer falta.
  useEffect(() => {
    let vigente = true;
    if (!enlace) {
      // Sin enlace válido el QR se retira (un microtask: no es setState síncrono dentro del efecto).
      Promise.resolve().then(() => vigente && setQr(""));
      return () => { vigente = false; };
    }
    import("qrcode")
      .then((m) => m.default.toDataURL(enlace, { width: 720, margin: 2, errorCorrectionLevel: "M" }))
      .then((url) => vigente && setQr(url))
      .catch(() => vigente && setQr(""));
    return () => { vigente = false; };
  }, [enlace]);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(enlace);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2500);
    } catch {
      window.prompt("Copia este enlace:", enlace);
    }
  };

  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <div className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm space-y-4">
        <div>
          <label htmlFor="g-destino" className={label}>¿A dónde lleva el enlace?</label>
          <select id="g-destino" value={destino} onChange={(e) => setDestino(e.target.value as typeof destino)} className={input}>
            <option value="vitrina">Espacio de plantillas</option>
            <option value="web">Página web (invifty.com)</option>
            <option value="otra">Otra dirección</option>
          </select>
        </div>
        {destino === "vitrina" && (
          <div>
            <label htmlFor="g-evento" className={label}>Tipo de evento</label>
            <select id="g-evento" value={evento} onChange={(e) => setEvento(e.target.value)} className={input}>
              {EVENTOS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
            </select>
          </div>
        )}
        {destino === "otra" && (
          <div>
            <label htmlFor="g-otra" className={label}>Dirección completa</label>
            <input id="g-otra" value={otra} onChange={(e) => setOtra(e.target.value)} placeholder="https://…" className={input} />
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="g-canal" className={label}>Tipo de enlace</label>
            <select id="g-canal" value={canal} onChange={(e) => setCanal(e.target.value as typeof canal)} className={input}>
              <option value="anuncio">Anuncio pagado</option>
              <option value="referido">Referido / recomendación</option>
              <option value="web">Publicación orgánica / bio</option>
            </select>
          </div>
          <div>
            <label htmlFor="g-plataforma" className={label}>¿Dónde se publica?</label>
            <input id="g-plataforma" value={plataforma} onChange={(e) => setPlataforma(e.target.value)} placeholder="instagram, facebook, tiktok…" className={input} />
          </div>
        </div>

        <div>
          <label htmlFor="g-campana" className={label}>Campaña *</label>
          <input
            id="g-campana"
            list="g-campanas"
            value={campana}
            onChange={(e) => setCampana(e.target.value)}
            placeholder="Ej. bodas-dic"
            className={input}
          />
          <datalist id="g-campanas">
            {campanasUsadas.map((c) => <option key={c} value={c} />)}
          </datalist>
          {campana && slugDeCampana(campana) !== campana && (
            <p className="text-[11px] text-gray-400 mt-1.5">Se guardará como «{slugDeCampana(campana)}» para que siempre se escriba igual.</p>
          )}
          {campanasUsadas.length > 0 && (
            <p className="text-[11px] text-gray-400 mt-1.5">Ya usadas: {campanasUsadas.slice(0, 8).join(", ")}</p>
          )}
        </div>
        <div>
          <label htmlFor="g-contenido" className={label}>Anuncio o pieza (opcional)</label>
          <input id="g-contenido" value={contenido} onChange={(e) => setContenido(e.target.value)} placeholder="Ej. historia-mamas" className={input} />
        </div>
      </div>

      <div className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm space-y-4">
        <h2 className="font-serif text-lg text-gray-900">Tu enlace</h2>
        {resultado.ok ? (
          <>
            <p className="text-xs text-gray-600 break-all bg-gray-50 border border-gray-100 rounded-xl p-3 font-mono">{enlace}</p>
            <button
              type="button"
              onClick={copiar}
              className="inline-flex items-center gap-2 text-sm font-semibold bg-[#0D0D0F] text-white px-5 py-2.5 rounded-xl hover:bg-black"
            >
              {copiado ? <Check className="w-4 h-4 text-[#D4AF37]" /> : <Copy className="w-4 h-4 text-[#D4AF37]" />}
              {copiado ? "Copiado" : "Copiar enlace"}
            </button>
            {qr && (
              <div className="pt-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qr} alt="Código QR del enlace" width={192} height={192} className="border border-gray-100 rounded-xl" />
                <a
                  href={qr}
                  download={`qr-${slugDeCampana(campana) || "enlace"}.png`}
                  className="mt-3 inline-flex items-center gap-2 text-xs font-semibold text-gray-700 border border-gray-200 hover:border-gray-900 px-4 py-2 rounded-xl"
                >
                  <Download className="w-3.5 h-3.5" /> Descargar QR (PNG)
                </a>
              </div>
            )}
            <p className="text-[11px] text-gray-400 leading-relaxed">
              Pruébalo en tu celular antes de publicarlo: debe abrir el destino y, al elegir una plantilla,
              el pedido nace con este canal y esta campaña.
            </p>
          </>
        ) : (
          <p className="text-sm text-gray-400">{campana ? resultado.error : "Completa los datos para ver el enlace y su QR."}</p>
        )}
      </div>
    </div>
  );
}
