"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2 } from "lucide-react";
import EnlacesLegales from "@/components/EnlacesLegales";

/**
 * PASO 1 DE 2 — DATOS DE CONTACTO
 * ================================
 * Lo primero que ve el cliente al volver de pagar en PayPal. Pide solo lo
 * necesario para poder escribirle y para saber qué formulario mostrarle
 * (el tipo de evento decide las preguntas del paso 2). Al continuar, la ruta
 * crea su pedido y lo lleva a /f/<token>.
 *
 * La ruta (/api/public/empezar) se defiende sola: honeypot, freno por IP e
 * idempotencia. Aquí solo se cuida que recargar o el doble clic manden la
 * misma clave (guardada en la pestaña) y que, si algo falla, el cliente lo lea
 * en claro y no pierda lo que escribió.
 */

const campo =
  "w-full bg-white border border-[#E6DFD0] focus:border-[#B79049] focus:ring-2 focus:ring-[#D4AF37]/25 rounded-xl px-4 py-3 text-[15px] text-[#2E2A24] placeholder:text-[#B9B09E] outline-none transition";
const etiquetaCampo = "block text-[11px] uppercase tracking-[0.18em] font-semibold text-[#867E70] mb-1.5";

/** Una clave por intento, que sobrevive a recargar la página: así no se duplica el pedido. */
function claveDeEnvio(plan: string): string {
  const llave = `invifty:empezar:${plan}`;
  try {
    const guardada = sessionStorage.getItem(llave);
    if (guardada && /^[A-Za-z0-9_-]{16,64}$/.test(guardada)) return guardada;
    const nueva = crypto.randomUUID().replace(/-/g, "");
    sessionStorage.setItem(llave, nueva);
    return nueva;
  } catch {
    // Almacenamiento bloqueado: una clave en memoria sigue evitando el doble clic.
    return crypto.randomUUID().replace(/-/g, "");
  }
}

export default function DatosDeContacto({
  plan,
  nombrePlan,
  tipos,
}: {
  /** Id del plan en la web (esencial, popular, premium). */
  plan: string;
  nombrePlan: string;
  tipos: { valor: string; etiqueta: string }[];
}) {
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [email, setEmail] = useState("");
  const [tipoEvento, setTipoEvento] = useState("");
  const [acepto, setAcepto] = useState(false);
  const [trampa, setTrampa] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const clave = useRef("");
  const router = useRouter();

  const enviar = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (enviando) return;
    setError("");
    setEnviando(true);
    if (!clave.current) clave.current = claveDeEnvio(plan);
    try {
      const res = await fetch("/api/public/empezar", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          plan,
          nombre,
          telefono,
          email,
          tipo_evento: tipoEvento,
          consentimiento: acepto,
          clave_idempotencia: clave.current,
          web: trampa,
        }),
      });
      const datos = (await res.json().catch(() => ({}))) as { ok?: boolean; token?: string; error?: string };
      if (!res.ok || !datos.ok || !datos.token) {
        setError(datos.error ?? "No se pudo continuar. Inténtalo de nuevo en un momento.");
        setEnviando(false);
        return;
      }
      // Paso 2: las características de su evento. Se queda cargando mientras navega.
      router.push(`/f/${datos.token}`);
    } catch {
      setError("No hay conexión. Revisa tu internet e inténtalo de nuevo.");
      setEnviando(false);
    }
  };

  return (
    <main className="min-h-dvh bg-[#FBF8F2] px-5 py-10 font-sans">
      <div className="max-w-md mx-auto">
        <div className="text-center">
          <span className="font-serif text-2xl tracking-[0.3em] text-[#2E2A24] uppercase block">Invifty</span>
          <span className="text-[10px] uppercase tracking-[0.4em] text-[#B79049] font-semibold">
            Paso 1 de 2 · Tus datos
          </span>
        </div>

        <div className="mt-8 bg-white border border-[#EFE8D8] rounded-[28px] shadow-sm px-7 py-8 sm:px-9">
          <div className="w-10 h-px bg-[#B79049] mb-5" />
          <h1 className="font-serif text-[26px] leading-tight text-[#2E2A24]">Empecemos tu invitación</h1>
          <p className="mt-2 text-sm text-[#867E70] leading-relaxed">
            Plan <strong className="text-[#2E2A24] font-semibold">{nombrePlan}</strong>. Primero tus datos de contacto;
            en el siguiente paso nos cuentas todo de tu evento.
          </p>

          <form onSubmit={enviar} className="mt-6 space-y-4" noValidate>
            <div>
              <label htmlFor="em-nombre" className={etiquetaCampo}>Tu nombre completo</label>
              <input
                id="em-nombre"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                autoComplete="name"
                required
                maxLength={100}
                placeholder="Ej. María Pérez"
                className={campo}
              />
            </div>

            <div>
              <label htmlFor="em-telefono" className={etiquetaCampo}>Tu WhatsApp</label>
              <input
                id="em-telefono"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                maxLength={30}
                placeholder="Ej. 809-555-1234"
                className={campo}
              />
              <p className="mt-1.5 text-[12px] text-[#9A917F]">Por aquí te avisamos cuando tu invitación esté lista.</p>
            </div>

            <div>
              <label htmlFor="em-email" className={etiquetaCampo}>
                Tu correo <span className="normal-case tracking-normal font-normal">(opcional)</span>
              </label>
              <input
                id="em-email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                type="email"
                inputMode="email"
                autoComplete="email"
                maxLength={120}
                placeholder="Ej. maria@correo.com"
                className={campo}
              />
            </div>

            <div>
              <label htmlFor="em-tipo" className={etiquetaCampo}>¿Qué vas a celebrar?</label>
              <select
                id="em-tipo"
                value={tipoEvento}
                onChange={(e) => setTipoEvento(e.target.value)}
                required
                className={campo}
              >
                <option value="" disabled>Elige el tipo de evento</option>
                {tipos.map((t) => (
                  <option key={t.valor} value={t.valor}>{t.etiqueta}</option>
                ))}
              </select>
            </div>

            {/* Honeypot: invisible para personas. Un bot que lo rellena se delata. */}
            <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
              <label htmlFor="em-web">No lo llenes</label>
              <input id="em-web" value={trampa} onChange={(e) => setTrampa(e.target.value)} tabIndex={-1} autoComplete="off" />
            </div>

            <label className="flex items-start gap-3 text-[13px] text-[#6F675A] leading-snug cursor-pointer">
              <input
                type="checkbox"
                checked={acepto}
                onChange={(e) => setAcepto(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#B79049]"
              />
              <span>Acepto que Invifty me contacte por WhatsApp o correo para crear mi invitación.</span>
            </label>

            {error && (
              <p role="alert" className="text-[13px] text-[#9B2C2C] bg-[#FDF0EE] border border-[#F3D2CC] rounded-xl px-4 py-3">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={enviando}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full px-6 py-3.5 text-[14px] font-semibold tracking-wide bg-gradient-to-b from-[#E2C46B] to-[#C9A24A] text-[#1A1508] hover:from-[#EBCF7E] hover:to-[#D2AB52] shadow-[0_6px_18px_-6px_rgba(183,144,73,0.7)] disabled:opacity-60 disabled:cursor-not-allowed transition-all active:scale-[0.99]"
            >
              {enviando ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Un momento…
                </>
              ) : (
                <>
                  Continuar con los datos de mi evento <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </>
              )}
            </button>
          </form>
        </div>

        <EnlacesLegales prefijo="Al continuar aceptas:" className="mt-5 text-[#8A8272]" />

        <p className="mt-6 text-center text-[11px] text-[#B0A794]">
          Invifty · tu pago se confirma con PayPal antes de empezar a producir tu invitación
        </p>
      </div>
    </main>
  );
}
