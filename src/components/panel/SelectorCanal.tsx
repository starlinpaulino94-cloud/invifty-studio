"use client";

import { useState } from "react";
import { NOMBRE_CANAL, PLATAFORMAS_ANUNCIO, CANALES_ELEGIBLES, type Canal } from "@/lib/canales";

/**
 * «¿DE DÓNDE VINO ESTE CLIENTE?»
 * ===============================
 * El selector de canal del alta de pedidos y de la corrección. Cada canal
 * pide su dato (la agencia, la plataforma del anuncio, quién refirió): sin él
 * el reporte no sabría decir CUÁL agencia ni CUÁL campaña. Los campos viajan
 * con el formulario (names: canal, agencia_id, plataforma, campana, referido);
 * el servidor los vuelve a validar — esto es comodidad, no seguridad.
 */

const inputBase =
  "w-full bg-white border border-gray-200 focus:border-[#D4AF37] rounded-xl px-4 py-3 text-sm text-gray-900 focus:outline-none transition-colors";
const labelBase = "block text-xs font-semibold text-gray-600 mb-1.5";

export interface ValoresCanal {
  canal?: Canal | null;
  agenciaId?: string | null;
  plataforma?: string | null;
  campana?: string | null;
  referido?: string | null;
}

export default function SelectorCanal({
  agencias,
  inicial,
  idBase = "canal",
}: {
  agencias: { id: string; nombre: string }[];
  inicial?: ValoresCanal;
  idBase?: string;
}) {
  const inicialValido = inicial?.canal && (CANALES_ELEGIBLES as readonly string[]).includes(inicial.canal) ? inicial.canal : "";
  const [canal, setCanal] = useState<string>(inicialValido);

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor={`${idBase}-canal`} className={labelBase}>¿De dónde vino el cliente? *</label>
        <select
          id={`${idBase}-canal`}
          name="canal"
          required
          value={canal}
          onChange={(e) => setCanal(e.target.value)}
          className={inputBase}
        >
          <option value="" disabled>Elige una opción…</option>
          {CANALES_ELEGIBLES.map((c) => (
            <option key={c} value={c}>{NOMBRE_CANAL[c]}</option>
          ))}
        </select>
      </div>

      {canal === "agencia" && (
        <div>
          <label htmlFor={`${idBase}-agencia`} className={labelBase}>Agencia *</label>
          <select
            id={`${idBase}-agencia`}
            name="agencia_id"
            required
            defaultValue={inicial?.agenciaId ?? ""}
            className={inputBase}
          >
            <option value="" disabled>Elige la agencia…</option>
            {agencias.map((a) => (
              <option key={a.id} value={a.id}>{a.nombre}</option>
            ))}
          </select>
          {agencias.length === 0 && (
            <p className="text-[11px] text-amber-700 mt-1.5">
              No hay agencias activas. Créalas en Agencias, o elige otro canal.
            </p>
          )}
        </div>
      )}

      {canal === "anuncio" && (
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor={`${idBase}-plataforma`} className={labelBase}>Plataforma *</label>
            <select
              id={`${idBase}-plataforma`}
              name="plataforma"
              required
              defaultValue={inicial?.plataforma ?? ""}
              className={inputBase}
            >
              <option value="" disabled>Elige…</option>
              {PLATAFORMAS_ANUNCIO.map((p) => (
                <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${idBase}-campana`} className={labelBase}>Campaña (opcional)</label>
            <input
              id={`${idBase}-campana`}
              name="campana"
              maxLength={60}
              defaultValue={inicial?.campana ?? ""}
              placeholder="Ej. bodas-dic"
              className={inputBase}
            />
          </div>
        </div>
      )}

      {canal === "referido" && (
        <div>
          <label htmlFor={`${idBase}-referido`} className={labelBase}>¿Quién lo refirió? *</label>
          <input
            id={`${idBase}-referido`}
            name="referido"
            required
            minLength={2}
            maxLength={80}
            defaultValue={inicial?.referido ?? ""}
            placeholder="Nombre de quien lo recomendó"
            className={inputBase}
          />
        </div>
      )}
    </div>
  );
}
