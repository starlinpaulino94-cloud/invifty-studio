"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  crearAccesoAgencia, reenviarActivacionAgencia, suspenderAgencia, reactivarAgencia, generarRecuperacionAgencia,
} from "@/lib/acciones-agencia";
import { mensajeActivacionAgencia, mensajeRecuperacionAgencia, etiquetaAccesoAgencia } from "@/lib/agencia-acceso";
import { activacionVigente, HORAS_RECUPERACION } from "@/lib/cuentas";
import { BotonCopiar } from "@/components/panel/Interactivos";
import { Loader2, UserPlus, RefreshCw, Ban, Undo2, KeyRound } from "lucide-react";

interface CuentaAgencia {
  estado: string;
  email: string;
  token_activacion: string | null;
  activacion_expira: string | null;
}

/**
 * EL ACCESO DE LA AGENCIA a su portal, en su ficha: crear el acceso (el
 * correo será su usuario), copiar el mensaje de WhatsApp con el enlace de
 * activación, reenviar cuando venza, generar una recuperación y suspender o
 * reactivar. Las contraseñas no aparecen por ningún lado: la elige ella.
 */
export default function AccesoAgencia({
  agenciaId, nombreAgencia, emailSugerido, cuenta, urlBase,
}: { agenciaId: string; nombreAgencia: string; emailSugerido: string; cuenta: CuentaAgencia | null; urlBase: string }) {
  const router = useRouter();
  const [email, setEmail] = useState(emailSugerido);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);
  const [tokenFresco, setTokenFresco] = useState("");
  const [tokenRecuperacion, setTokenRecuperacion] = useState("");

  const ejecutar = async (accion: () => Promise<unknown>) => {
    setError("");
    setCargando(true);
    try {
      await accion();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo completar la acción.");
    } finally {
      setCargando(false);
    }
  };

  const crear = async (e: FormEvent) => {
    e.preventDefault();
    await ejecutar(async () => {
      const { token } = await crearAccesoAgencia(agenciaId, email);
      setTokenFresco(token);
    });
  };

  const token = tokenFresco || cuenta?.token_activacion || "";
  const urlActivacion = token ? `${urlBase}/activar/${token}` : "";
  const urlRecuperacion = tokenRecuperacion ? `${urlBase}/recuperar/${tokenRecuperacion}` : "";
  const vigente = cuenta !== null && activacionVigente({ ...cuenta, token_activacion: token || cuenta.token_activacion }, new Date());
  const boton = "text-xs font-semibold text-gray-700 border border-gray-200 hover:border-gray-400 rounded-xl px-3 py-2 flex items-center gap-2 disabled:opacity-60";

  return (
    <section aria-label="Acceso al portal" className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 className="font-serif text-lg text-gray-900">Acceso de la agencia a su portal</h2>
        {cuenta && (
          <span className={`text-[10px] uppercase tracking-[0.15em] rounded-full px-3 py-1 ${
            cuenta.estado === "activa" ? "bg-green-100 text-green-700" : cuenta.estado === "suspendida" ? "bg-red-100 text-red-600" : "bg-amber-100 text-amber-700"
          }`}>{etiquetaAccesoAgencia(cuenta.estado)}</span>
        )}
      </div>

      {!cuenta ? (
        <form onSubmit={crear} className="space-y-3">
          <p className="text-xs text-gray-500">
            Crea el acceso y mándale el enlace de activación por WhatsApp. La contraseña la elige la agencia al activar: nunca viaja por chat.
          </p>
          <div className="flex gap-2 flex-wrap">
            <input
              type="email" required placeholder="correo de la agencia" aria-label="Correo de la agencia" value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="flex-1 min-w-[12rem] border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-[#D4AF37]"
            />
            <button type="submit" disabled={cargando} className="bg-gray-900 hover:bg-black disabled:opacity-60 text-white text-xs font-semibold px-4 py-2 rounded-xl flex items-center gap-2">
              {cargando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />} Crear acceso
            </button>
          </div>
        </form>
      ) : cuenta.estado === "pendiente" ? (
        <div className="space-y-3">
          <p className="text-xs text-gray-500">
            Usuario: <span className="text-gray-800">{cuenta.email}</span>.{" "}
            {vigente ? "El enlace de activación está vigente." : "El enlace venció: genera uno nuevo y reenvíalo."}
          </p>
          {vigente && urlActivacion && (
            <div className="flex flex-wrap items-center gap-2">
              <code className="text-[11px] bg-gray-50 border border-gray-100 rounded-lg px-2 py-1 break-all">{urlActivacion}</code>
              <BotonCopiar texto={mensajeActivacionAgencia(nombreAgencia, urlActivacion)} etiqueta="Copiar mensaje de WhatsApp" />
            </div>
          )}
          <button
            onClick={() => ejecutar(async () => { const { token } = await reenviarActivacionAgencia(agenciaId); setTokenFresco(token); })}
            disabled={cargando} className={boton}
          >
            {cargando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />} Generar enlace nuevo
          </button>
        </div>
      ) : cuenta.estado === "activa" ? (
        <div className="space-y-3">
          <p className="text-xs text-gray-500">
            Cuenta activa con el correo <span className="text-gray-800">{cuenta.email}</span>. Entra por <span className="text-gray-800">{urlBase}/agencia</span>.
          </p>
          {urlRecuperacion && (
            <div className="flex flex-wrap items-center gap-2 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2">
              <code className="text-[11px] break-all">{urlRecuperacion}</code>
              <BotonCopiar texto={mensajeRecuperacionAgencia(nombreAgencia, urlRecuperacion)} etiqueta="Copiar mensaje de WhatsApp" />
              <span className="text-[10px] text-amber-700 w-full">Vence en {HORAS_RECUPERACION} horas y se usa una sola vez.</span>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => ejecutar(async () => { const { token } = await generarRecuperacionAgencia(agenciaId); setTokenRecuperacion(token); })}
              disabled={cargando} className={boton}
            >
              {cargando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />} Enlace de recuperación
            </button>
            <button
              onClick={() => ejecutar(() => suspenderAgencia(agenciaId))} disabled={cargando}
              className="text-xs font-semibold text-red-600 border border-red-200 hover:border-red-400 rounded-xl px-3 py-2 flex items-center gap-2 disabled:opacity-60"
            >
              {cargando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Ban className="w-3.5 h-3.5" />} Suspender acceso
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-gray-500">El acceso está suspendido: la agencia no puede entrar ni ver nada, pero no se borró nada.</p>
          <button onClick={() => ejecutar(() => reactivarAgencia(agenciaId))} disabled={cargando} className={boton}>
            {cargando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Undo2 className="w-3.5 h-3.5" />} Reactivar acceso
          </button>
        </div>
      )}

      {error && <p role="alert" className="text-red-600 text-xs bg-red-50 border border-red-100 rounded-xl px-3 py-2">{error}</p>}
    </section>
  );
}
