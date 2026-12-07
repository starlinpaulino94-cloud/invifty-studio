"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { registrarPaquete, registrarAbono, ajustarCupos, regalarCupos, guardarModeloDeAgencia } from "@/lib/acciones-cupos";
import { PRECIO_MAYORISTA_SUGERIDO } from "@/config/mayorista";
import { PLANES_CUPO, RAZONES_CORTESIA, MAX_CORTESIA } from "@/lib/cupos";
import { PLANES } from "@/lib/planes";
import type { Plan } from "@/lib/tipos";

const input =
  "w-full bg-white border border-gray-200 focus:border-[#D4AF37] rounded-xl px-3 py-2.5 text-sm text-gray-900 focus:outline-none transition-colors";
const label = "block text-xs font-semibold text-gray-600 mb-1";
const boton =
  "inline-flex items-center gap-2 text-sm font-semibold bg-[#0D0D0F] text-white px-4 py-2.5 rounded-xl hover:bg-black disabled:opacity-50";

type Accion = (agenciaId: string, datos: FormData) => Promise<{ ok: boolean; error?: string; aviso?: string }>;

/** Envoltorio común: clave de idempotencia por intento, estado, error y refresco. */
function Formulario({
  agenciaId, titulo, accion, ayuda, children, textoBoton, alExito,
}: {
  agenciaId: string; titulo: string; accion: Accion; ayuda?: string; textoBoton: string;
  children: React.ReactNode; alExito?: () => void;
}) {
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  const clave = useRef(crypto.randomUUID().replace(/-/g, ""));
  const [ocupado, empezar] = useTransition();
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [hecho, setHecho] = useState(false);

  return (
    <form
      ref={ref}
      className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const datos = new FormData(e.currentTarget);
        datos.set("clave_idempotencia", clave.current);
        empezar(async () => {
          setError(""); setAviso(""); setHecho(false);
          const r = await accion(agenciaId, datos);
          if (!r.ok) return setError(r.error ?? "No se pudo guardar.");
          clave.current = crypto.randomUUID().replace(/-/g, "");
          ref.current?.reset();
          alExito?.();
          setAviso(r.aviso ?? "");
          setHecho(true);
          router.refresh();
        });
      }}
    >
      <h3 className="font-serif text-base text-gray-900">{titulo}</h3>
      {ayuda && <p className="text-[11px] text-gray-400 -mt-1">{ayuda}</p>}
      {children}
      <div className="flex items-center gap-3 flex-wrap">
        <button type="submit" disabled={ocupado} className={boton}>
          {ocupado && <Loader2 className="w-4 h-4 animate-spin" />} {textoBoton}
        </button>
        {hecho && !error && <span role="status" className="text-xs text-emerald-700">Guardado.</span>}
        {aviso && <span role="status" className="text-xs text-amber-700">{aviso}</span>}
      </div>
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    </form>
  );
}

const nombrePlan = (p: Plan) => PLANES[p]?.nombre ?? p;

export function FormularioPaquete({ agenciaId }: { agenciaId: string }) {
  const [plan, setPlan] = useState<Plan>("popular");
  const [precio, setPrecio] = useState(String(PRECIO_MAYORISTA_SUGERIDO.popular));
  return (
    <Formulario
      agenciaId={agenciaId} titulo="Registrar un paquete" accion={registrarPaquete} textoBoton="Registrar paquete"
      ayuda="Suma cupos al libro. El precio por invitación es el de ESTE paquete; el sugerido sale de la lista mayorista y puedes cambiarlo."
      alExito={() => { setPlan("popular"); setPrecio(String(PRECIO_MAYORISTA_SUGERIDO.popular)); }}
    >
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div>
          <label htmlFor="pq-plan" className={label}>Plan *</label>
          <select id="pq-plan" name="plan" value={plan} className={input}
            onChange={(e) => { const p = e.target.value as Plan; setPlan(p); setPrecio(String(PRECIO_MAYORISTA_SUGERIDO[p])); }}>
            {PLANES_CUPO.map((p) => <option key={p} value={p}>{nombrePlan(p)}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="pq-cant" className={label}>Cantidad *</label>
          <input id="pq-cant" name="cantidad" type="number" min={1} max={10000} step={1} required inputMode="numeric" className={input} />
        </div>
        <div>
          <label htmlFor="pq-precio" className={label}>Precio c/u (RD$) *</label>
          <input id="pq-precio" name="precio_unitario" type="number" min={0} step="0.01" required value={precio} onChange={(e) => setPrecio(e.target.value)} className={input} />
        </div>
        <div>
          <label htmlFor="pq-nota" className={label}>Nota</label>
          <input id="pq-nota" name="nota" maxLength={300} className={input} />
        </div>
      </div>
    </Formulario>
  );
}

export function FormularioAbono({ agenciaId }: { agenciaId: string }) {
  return (
    <Formulario agenciaId={agenciaId} titulo="Registrar un abono" accion={registrarAbono} textoBoton="Registrar abono"
      ayuda="Dinero que la agencia pagó por sus paquetes. Se resta de lo que debe.">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div>
          <label htmlFor="ab-monto" className={label}>Monto (RD$) *</label>
          <input id="ab-monto" name="monto" type="number" min={0.01} step="0.01" required className={input} />
        </div>
        <div>
          <label htmlFor="ab-fecha" className={label}>Fecha en que entró</label>
          <input id="ab-fecha" name="fecha_efectiva" type="date" className={input} />
        </div>
        <div>
          <label htmlFor="ab-metodo" className={label}>Método</label>
          <input id="ab-metodo" name="metodo" maxLength={40} placeholder="Transferencia, efectivo…" className={input} />
        </div>
        <div>
          <label htmlFor="ab-ref" className={label}>Referencia</label>
          <input id="ab-ref" name="referencia" maxLength={80} className={input} />
        </div>
      </div>
    </Formulario>
  );
}

export function FormularioCortesia({ agenciaId }: { agenciaId: string }) {
  const [razon, setRazon] = useState<string>(RAZONES_CORTESIA[0].id);
  return (
    <Formulario agenciaId={agenciaId} titulo="🎁 Regalar invitaciones" accion={regalarCupos} textoBoton="Regalar"
      ayuda="Suma cupos de regalo a la agencia: no son una compra, no suman deuda y se gastan primero (le salen gratis). Ella ve «Regalo de Invifty» y recibe un correo; la razón es solo para nosotros.">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div>
          <label htmlFor="rg-plan" className={label}>Plan *</label>
          <select id="rg-plan" name="plan" defaultValue="popular" className={input}>
            {PLANES_CUPO.map((p) => <option key={p} value={p}>{nombrePlan(p)}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="rg-cant" className={label}>Cuántas *</label>
          <input id="rg-cant" name="cantidad" type="number" inputMode="numeric" min={1} max={MAX_CORTESIA} step={1} required className={input} />
        </div>
        <div className="col-span-2">
          <label htmlFor="rg-razon" className={label}>Razón *</label>
          <select id="rg-razon" name="razon" value={razon} onChange={(e) => setRazon(e.target.value)} className={input}>
            {RAZONES_CORTESIA.map((r) => <option key={r.id} value={r.id}>{r.texto}</option>)}
          </select>
        </div>
        <div className="col-span-2 sm:col-span-4">
          <label htmlFor="rg-detalle" className={label}>{razon === "otra" ? "Explica la razón *" : "Detalle (opcional)"}</label>
          <input id="rg-detalle" name="detalle" maxLength={250} required={razon === "otra"} minLength={razon === "otra" ? 5 : undefined}
            placeholder="Ej.: vendió 12 en noviembre" className={input} />
        </div>
      </div>
    </Formulario>
  );
}

export function FormularioAjuste({ agenciaId }: { agenciaId: string }) {
  return (
    <Formulario agenciaId={agenciaId} titulo="Ajuste de cupos" accion={ajustarCupos} textoBoton="Aplicar"
      ayuda="Corrige el conteo (suma o resta) sin que haya una compra. Para REGALAR invitaciones usa «Regalar invitaciones». Siempre con motivo: queda en el libro y en la auditoría.">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div>
          <label htmlFor="aj-tipo" className={label}>Tipo *</label>
          <select id="aj-tipo" name="tipo" defaultValue="ajuste" className={input}>
            <option value="ajuste">Ajuste (corrige el conteo)</option>
          </select>
        </div>
        <div>
          <label htmlFor="aj-plan" className={label}>Plan *</label>
          <select id="aj-plan" name="plan" defaultValue="popular" className={input}>
            {PLANES_CUPO.map((p) => <option key={p} value={p}>{nombrePlan(p)}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="aj-delta" className={label}>Cantidad (+ o −) *</label>
          <input id="aj-delta" name="delta" type="number" step={1} required className={input} />
        </div>
        <div>
          <label htmlFor="aj-nota" className={label}>Motivo *</label>
          <input id="aj-nota" name="nota" maxLength={300} required minLength={5} className={input} />
        </div>
      </div>
    </Formulario>
  );
}

export function FormularioModelo({
  agenciaId, modelo, comisionPct, creditoPermitido, limiteCredito,
}: { agenciaId: string; modelo: string; comisionPct: number | null; creditoPermitido: boolean; limiteCredito: number }) {
  const [m, setM] = useState(modelo);
  const [credito, setCredito] = useState(creditoPermitido);
  return (
    <Formulario agenciaId={agenciaId} titulo="Modelo y crédito" accion={guardarModeloDeAgencia} textoBoton="Guardar"
      ayuda="«Cupos»: compra paquetes. «Comisión»: no usa cupos. El crédito permite que su saldo baje de cero hasta el límite.">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
        <div>
          <label htmlFor="md-modelo" className={label}>Modelo</label>
          <select id="md-modelo" name="modelo" value={m} onChange={(e) => setM(e.target.value)} className={input}>
            <option value="cupos">Cupos prepagados</option>
            <option value="comision">Comisión</option>
            <option value="mixto">Mixto</option>
          </select>
        </div>
        <div>
          <label htmlFor="md-com" className={label}>Comisión (%)</label>
          <input id="md-com" name="comision_pct" type="number" min={0} max={100} step="0.01" defaultValue={comisionPct ?? ""} disabled={m === "cupos"} className={input} />
        </div>
        <label className="flex items-center gap-2 text-sm text-gray-700 pb-2.5">
          <input type="checkbox" name="credito_permitido" checked={credito} onChange={(e) => setCredito(e.target.checked)} /> Puede deber cupos
        </label>
        <div>
          <label htmlFor="md-lim" className={label}>Límite de crédito (cupos)</label>
          <input id="md-lim" name="limite_credito" type="number" min={0} max={10000} step={1} defaultValue={limiteCredito} disabled={!credito} className={input} />
        </div>
      </div>
    </Formulario>
  );
}
