"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Loader2, X } from "lucide-react";

/**
 * «ELEGIR ESTA PLANTILLA»
 * ========================
 * El paso que convierte al curioso en cliente. Le pide lo mínimo —nombre y
 * WhatsApp— y avisa al equipo. El formulario NO se abre aquí: el equipo lo
 * contacta por WhatsApp, confirma el plan y el pago, y entonces le envía el
 * formulario. Nada de precios ni de planes en esta pantalla.
 *
 * La ruta (/api/public/elegir) se defiende sola: honeypot, freno por IP e
 * idempotencia. Aquí solo se cuida que el doble clic mande la misma clave y
 * que, si algo falla, el cliente lo lea en claro y no pierda lo que escribió.
 */

const campo =
  "w-full bg-white border border-[#E6DFD0] focus:border-[#B79049] focus:ring-2 focus:ring-[#D4AF37]/25 rounded-xl px-4 py-3 text-[15px] text-[#2E2A24] placeholder:text-[#B9B09E] outline-none transition";

export default function ElegirPlantilla({
  plantilla,
  nombrePlantilla,
  tipoEvento,
  nombreEvento,
  agencia,
  variante = "solido",
  etiqueta = "Elegir esta plantilla",
}: {
  plantilla: string;
  nombrePlantilla: string;
  tipoEvento: string;
  nombreEvento: string;
  /** Código de la agencia por cuyo enlace llegó (si llegó por uno). */
  agencia: string | null;
  variante?: "solido" | "oscuro";
  etiqueta?: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [acepto, setAcepto] = useState(false);
  const [trampa, setTrampa] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [listo, setListo] = useState(false);
  const [error, setError] = useState("");
  // Una clave por intento: el doble clic trae la misma y no duplica el pedido.
  const clave = useRef("");
  const primero = useRef<HTMLInputElement>(null);
  const abridor = useRef<HTMLButtonElement>(null);

  const abrir = () => {
    if (!clave.current) clave.current = crypto.randomUUID().replace(/-/g, "");
    setError("");
    setAbierto(true);
  };

  const cerrar = () => {
    if (enviando) return;
    setAbierto(false);
    abridor.current?.focus();
  };

  useEffect(() => {
    if (!abierto) return;
    primero.current?.focus();
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !enviando) {
        setAbierto(false);
        abridor.current?.focus();
      }
    };
    document.addEventListener("keydown", alTeclear);
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", alTeclear);
      document.body.style.overflow = antes;
    };
  }, [abierto, enviando]);

  const enviar = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (enviando) return;
    setError("");
    setEnviando(true);
    try {
      const res = await fetch("/api/public/elegir", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          nombre,
          telefono,
          tipo_evento: tipoEvento,
          plantilla,
          agencia,
          consentimiento: acepto,
          clave_idempotencia: clave.current,
          web: trampa,
        }),
      });
      const datos = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !datos.ok) {
        setError(datos.error ?? "No se pudo continuar. Inténtalo de nuevo en un momento.");
        setEnviando(false);
        return;
      }
      // Ya está: el equipo recibió el aviso. Se queda en «listo» (sin segundo envío posible).
      setListo(true);
      setEnviando(false);
    } catch {
      setError("No hay conexión. Revisa tu internet e inténtalo de nuevo.");
      setEnviando(false);
    }
  };

  const clases =
    variante === "oscuro"
      ? "bg-[#0B0B0C] text-[#F6F3EC] hover:bg-black border border-[#0B0B0C]"
      : "bg-gradient-to-b from-[#E2C46B] to-[#C9A24A] text-[#1A1508] hover:from-[#EBCF7E] hover:to-[#D2AB52] shadow-[0_6px_18px_-6px_rgba(183,144,73,0.7)]";

  return (
    <>
      <button
        ref={abridor}
        type="button"
        onClick={abrir}
        className={`inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-[13px] font-semibold tracking-wide transition-all active:scale-[0.98] ${clases}`}
      >
        {etiqueta}
        <ArrowRight className="w-4 h-4" />
      </button>

      {/* En el body, no dentro de la tarjeta: una tarjeta que se eleva al pasar el
          mouse (transform) atrapa a sus hijos «fixed» y la ventana quedaría pegada a ella. */}
      {abierto && createPortal(
        <div
          className="fixed inset-0 z-[300] flex items-end sm:items-center justify-center bg-[#0B0B0C]/70 backdrop-blur-sm p-0 sm:p-5"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) cerrar();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="elegir-titulo"
            className="relative w-full sm:max-w-md bg-[#FBF8F2] rounded-t-[28px] sm:rounded-[28px] shadow-2xl max-h-dvh overflow-y-auto font-sans"
          >
            <button
              type="button"
              onClick={cerrar}
              aria-label="Cerrar"
              className="absolute top-4 right-4 w-9 h-9 rounded-full flex items-center justify-center text-[#867E70] hover:bg-black/5"
            >
              <X className="w-5 h-5" />
            </button>

            {listo ? (
              <div className="px-7 pt-10 pb-8 sm:px-9 text-center">
                <div className="w-10 h-px bg-[#B79049] mb-5 mx-auto" />
                <h2 id="elegir-titulo" className="font-serif text-[26px] leading-tight text-[#2E2A24]">
                  ¡Recibimos tu elección!
                </h2>
                <p className="mt-3 text-sm text-[#6F675A] leading-relaxed">
                  Elegiste <strong className="text-[#2E2A24] font-semibold">{nombrePlantilla}</strong>. En breve te
                  escribimos por WhatsApp al <strong className="text-[#2E2A24] font-semibold">{telefono}</strong> para
                  confirmar tu plan y el pago. Cuando esté confirmado te enviamos el formulario para crear tu invitación.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setAbierto(false);
                    abridor.current?.focus();
                  }}
                  className="mt-6 inline-flex items-center justify-center rounded-full px-6 py-3 text-[14px] font-semibold bg-[#0B0B0C] text-[#F6F3EC] hover:bg-black transition"
                >
                  Seguir viendo plantillas
                </button>
              </div>
            ) : (
            <div className="px-7 pt-9 pb-7 sm:px-9">
              <div className="w-10 h-px bg-[#B79049] mb-5" />
              <h2 id="elegir-titulo" className="font-serif text-[26px] leading-tight text-[#2E2A24]">
                Excelente elección
              </h2>
              <p className="mt-2 text-sm text-[#867E70] leading-relaxed">
                Vas a crear tu invitación con <strong className="text-[#2E2A24] font-semibold">{nombrePlantilla}</strong>{" "}
                para tu <span className="lowercase">{nombreEvento}</span>. Déjanos dos datos y te escribimos por WhatsApp para confirmar los detalles.
              </p>

              <form onSubmit={enviar} className="mt-6 space-y-4" noValidate>
                <div>
                  <label htmlFor="el-nombre" className="block text-[11px] uppercase tracking-[0.18em] font-semibold text-[#867E70] mb-1.5">
                    Tu nombre
                  </label>
                  <input
                    ref={primero}
                    id="el-nombre"
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    autoComplete="name"
                    maxLength={100}
                    placeholder="Cómo te llamas"
                    className={campo}
                  />
                </div>
                <div>
                  <label htmlFor="el-tel" className="block text-[11px] uppercase tracking-[0.18em] font-semibold text-[#867E70] mb-1.5">
                    Tu WhatsApp
                  </label>
                  <input
                    id="el-tel"
                    type="tel"
                    inputMode="tel"
                    value={telefono}
                    onChange={(e) => setTelefono(e.target.value)}
                    autoComplete="tel"
                    maxLength={30}
                    placeholder="809 555 0100"
                    className={campo}
                  />
                </div>

                {/* Honeypot: un humano no lo ve ni lo toca. */}
                <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                  <label>
                    No llenar
                    <input tabIndex={-1} autoComplete="off" value={trampa} onChange={(e) => setTrampa(e.target.value)} />
                  </label>
                </div>

                <label className="flex items-start gap-3 text-[13px] text-[#6F675A] leading-snug cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acepto}
                    onChange={(e) => setAcepto(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#B79049] shrink-0"
                  />
                  <span>Acepto que me escriban por WhatsApp para confirmar los detalles de mi invitación.</span>
                </label>

                {error && (
                  <p role="alert" className="text-[13px] text-[#B4412F] bg-[#FBEDEA] border border-[#F0CFC8] rounded-xl px-4 py-3">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={enviando || nombre.trim().length < 2 || telefono.replace(/\D/g, "").length < 10 || !acepto}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full px-6 py-3.5 text-[15px] font-semibold bg-gradient-to-b from-[#E2C46B] to-[#C9A24A] text-[#1A1508] shadow-[0_8px_22px_-8px_rgba(183,144,73,0.8)] hover:from-[#EBCF7E] hover:to-[#D2AB52] disabled:opacity-45 disabled:shadow-none transition"
                >
                  {enviando ? <Loader2 className="w-5 h-5 animate-spin" /> : null}
                  {enviando ? "Enviando tu elección…" : "Elegir y que me contacten"}
                  {!enviando && <ArrowRight className="w-5 h-5" />}
                </button>

                <p className="text-[12px] text-[#A39A88] text-center leading-relaxed">
                  Elegir no te compromete a nada. Confirmamos contigo el plan y los detalles por WhatsApp.
                </p>
              </form>
            </div>
            )}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
