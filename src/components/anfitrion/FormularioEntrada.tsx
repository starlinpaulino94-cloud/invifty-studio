"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Lock } from "lucide-react";
import EnlacesLegales from "@/components/EnlacesLegales";

const campo =
  "w-full bg-black/30 border border-white/15 focus:border-[#D4AF37] rounded-xl px-4 py-3 text-white text-sm focus:outline-none";

export default function FormularioEntrada() {
  const router = useRouter();
  const [usuario, setUsuario] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  const entrar = async (e: FormEvent) => {
    e.preventDefault();
    if (cargando) return;
    setError("");
    setCargando(true);
    try {
      const res = await fetch("/api/anfitrion/entrar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ usuario, pin }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && typeof json.ruta === "string") {
        router.push(json.ruta);
        return;
      }
      setError(json.error ?? "No pudimos revisar tu acceso. Inténtalo otra vez.");
    } catch {
      setError("No pudimos conectar. Revisa tu internet e inténtalo otra vez.");
    }
    setCargando(false);
  };

  return (
    <div className="min-h-dvh bg-[#0D0D0F] flex items-center justify-center px-5">
      <div className="w-full max-w-sm">
        <div className="text-center mb-10">
          <span className="font-serif text-3xl tracking-[0.3em] text-white uppercase block">Invifty</span>
          <span className="text-[10px] uppercase tracking-[0.4em] text-[#D4AF37] font-semibold">Tu panel de confirmaciones</span>
        </div>

        <form onSubmit={entrar} className="bg-white/5 border border-white/10 rounded-3xl p-8 space-y-5">
          <div>
            <label htmlFor="usuario" className="block text-xs text-white/60 mb-2 font-medium">Usuario</label>
            <input
              id="usuario"
              required
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="username"
              value={usuario}
              onChange={(e) => setUsuario(e.target.value)}
              className={campo}
            />
          </div>
          <div>
            <label htmlFor="pin" className="block text-xs text-white/60 mb-2 font-medium">PIN (4 o 6 números)</label>
            <input
              id="pin"
              type="password"
              required
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              autoComplete="current-password"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
              className={`${campo} tracking-[0.4em]`}
            />
          </div>

          {error && (
            <p role="alert" className="text-red-300 text-xs text-center bg-red-950/40 border border-red-500/30 rounded-xl py-2 px-3">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={cargando}
            className="w-full bg-[#D4AF37] hover:bg-[#F2D06B] disabled:opacity-60 text-black font-semibold text-xs uppercase tracking-[0.2em] py-3.5 rounded-xl transition-all active:scale-[0.98] flex items-center justify-center gap-2"
          >
            {cargando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
            Entrar
          </button>
        </form>

        <p className="text-white/25 text-[11px] text-center mt-6">
          ¿Olvidaste tu PIN? Escríbenos por WhatsApp y te ayudamos.
        </p>
        <EnlacesLegales className="mt-3 text-white/25" />
      </div>
    </div>
  );
}
