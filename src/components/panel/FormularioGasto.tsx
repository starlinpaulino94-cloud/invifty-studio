"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus } from "lucide-react";
import { registrarGasto } from "@/lib/acciones-gastos";
import { CANALES_CON_GASTO } from "@/lib/gastos";
import { NOMBRE_CANAL } from "@/lib/canales";

const input =
  "w-full bg-white border border-gray-200 focus:border-[#D4AF37] rounded-xl px-4 py-3 text-sm text-gray-900 focus:outline-none transition-colors";
const label = "block text-xs font-semibold text-gray-600 mb-1.5";

/** Carga manual de un gasto: lo que cuesta un canal en un periodo. */
export default function FormularioGasto({
  agencias,
  desdePorDefecto,
  hastaPorDefecto,
}: {
  agencias: { id: string; nombre: string }[];
  desdePorDefecto: string;
  hastaPorDefecto: string;
}) {
  const router = useRouter();
  const formulario = useRef<HTMLFormElement>(null);
  const [canal, setCanal] = useState("anuncio");
  const [moneda, setMoneda] = useState("DOP");
  const [ocupado, empezar] = useTransition();
  const [error, setError] = useState("");
  const [hecho, setHecho] = useState(false);
  // Una clave por intento: el doble clic trae la misma y no duplica el gasto.
  const clave = useRef(crypto.randomUUID().replace(/-/g, ""));

  return (
    <form
      ref={formulario}
      className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const datos = new FormData(e.currentTarget);
        datos.set("clave_idempotencia", clave.current);
        empezar(async () => {
          setError("");
          setHecho(false);
          const r = await registrarGasto(datos);
          if (!r.ok) return setError(r.error ?? "No se pudo registrar.");
          clave.current = crypto.randomUUID().replace(/-/g, "");
          formulario.current?.reset();
          setCanal("anuncio");
          setMoneda("DOP");
          setHecho(true);
          router.refresh();
        });
      }}
    >
      <h2 className="font-serif text-lg text-gray-900">Cargar un gasto</h2>
      <div className="grid sm:grid-cols-3 gap-4">
        <div>
          <label htmlFor="gc-canal" className={label}>Canal *</label>
          <select id="gc-canal" name="canal" value={canal} onChange={(e) => setCanal(e.target.value)} className={input}>
            {CANALES_CON_GASTO.map((c) => <option key={c} value={c}>{NOMBRE_CANAL[c]}</option>)}
          </select>
        </div>
        {canal === "agencia" ? (
          <div>
            <label htmlFor="gc-agencia" className={label}>Agencia *</label>
            <select id="gc-agencia" name="agencia_id" required className={input} defaultValue="">
              <option value="" disabled>Elige…</option>
              {agencias.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
            </select>
          </div>
        ) : (
          <div>
            <label htmlFor="gc-plataforma" className={label}>Plataforma</label>
            <input id="gc-plataforma" name="plataforma" maxLength={40} placeholder="instagram, tiktok, google…" className={input} />
          </div>
        )}
        <div>
          <label htmlFor="gc-campana" className={label}>Campaña</label>
          <input id="gc-campana" name="campana" maxLength={120} placeholder="Ej. bodas-dic" className={input} />
        </div>
        <div>
          <label htmlFor="gc-desde" className={label}>Desde *</label>
          <input id="gc-desde" name="desde" type="date" required defaultValue={desdePorDefecto} className={input} />
        </div>
        <div>
          <label htmlFor="gc-hasta" className={label}>Hasta *</label>
          <input id="gc-hasta" name="hasta" type="date" required defaultValue={hastaPorDefecto} className={input} />
        </div>
        <div>
          <label htmlFor="gc-monto" className={label}>Monto *</label>
          <input id="gc-monto" name="monto" type="number" min="0.01" step="0.01" required inputMode="decimal" className={input} />
        </div>
        <div>
          <label htmlFor="gc-moneda" className={label}>Moneda</label>
          <select id="gc-moneda" name="moneda" value={moneda} onChange={(e) => setMoneda(e.target.value)} className={input}>
            <option value="DOP">Pesos (RD$)</option>
            <option value="USD">Dólares (US$)</option>
          </select>
        </div>
        {moneda === "USD" && (
          <div>
            <label htmlFor="gc-tasa" className={label}>Tasa: pesos por dólar *</label>
            <input id="gc-tasa" name="tasa_cambio" type="number" min="0.0001" step="0.0001" required inputMode="decimal" placeholder="Ej. 58.50" className={input} />
          </div>
        )}
        <div className="sm:col-span-3">
          <label htmlFor="gc-nota" className={label}>Nota (opcional)</label>
          <input id="gc-nota" name="nota" maxLength={300} className={input} />
        </div>
      </div>
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
      {hecho && <p role="status" className="text-xs text-emerald-700">Gasto guardado.</p>}
      <button
        type="submit"
        disabled={ocupado}
        className="inline-flex items-center gap-2 text-sm font-semibold bg-[#0D0D0F] text-white px-5 py-2.5 rounded-xl hover:bg-black disabled:opacity-60"
      >
        {ocupado ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4 text-[#D4AF37]" />}
        Guardar gasto
      </button>
    </form>
  );
}
