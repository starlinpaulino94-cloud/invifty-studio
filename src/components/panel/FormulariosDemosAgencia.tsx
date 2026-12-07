"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Loader2, MessageSquarePlus, Plus, Save } from "lucide-react";
import {
  actualizarDemoAgencia, anotarEnDemoAgencia, cambiarEstadoDemoAgencia, crearDemoAgencia,
} from "@/lib/acciones-demos-agencia";
import {
  CANALES_DEMO, ESTADOS_DEMO, ROTULO_CANAL, ROTULO_ESTADO, exigeMotivo, type EstadoDemo,
} from "@/lib/demos-agencia";
import { ORDEN_TIPOS_EVENTO, TIPOS_EVENTO } from "@/lib/planes";

const campo =
  "w-full bg-white border border-gray-200 focus:border-[#D4AF37] rounded-lg px-3 py-2.5 text-sm text-gray-900 focus:outline-none";
const etiqueta = "block text-xs font-semibold text-gray-700 mb-1.5";
const boton =
  "inline-flex items-center gap-2 text-xs font-semibold px-4 py-2.5 rounded-xl border transition-colors disabled:opacity-50";

export interface OpcionAgencia {
  id: string;
  nombre: string;
}
export interface OpcionPlantilla {
  id: string;
  nombre: string;
}

export interface ValoresDeDemo {
  agencia_id: string;
  prospecto: string;
  titulo: string;
  tipo_evento: string;
  plantilla_html_id: string;
  enlace: string;
  canal: string;
  contacto: string;
  enviada_en: string;
  proximo_contacto: string;
  notas: string;
}

export const DEMO_VACIA: ValoresDeDemo = {
  agencia_id: "", prospecto: "", titulo: "", tipo_evento: "", plantilla_html_id: "", enlace: "", canal: "",
  contacto: "", enviada_en: "", proximo_contacto: "", notas: "",
};

function Mensaje({ m }: { m: { tipo: "ok" | "error"; texto: string } | null }) {
  if (!m) return null;
  return (
    <p
      role={m.tipo === "error" ? "alert" : "status"}
      className={`text-xs px-4 py-3 rounded-xl flex items-start gap-2 border ${
        m.tipo === "ok" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-red-50 text-red-600 border-red-200"
      }`}
    >
      {m.tipo === "ok" ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
      {m.texto}
    </p>
  );
}

/**
 * Crear una demo, o corregir una existente (`demoId`). Si la agencia todavía
 * no está dada de alta se escribe su nombre en «prospecto».
 */
export function FormularioDemo({
  agencias,
  plantillas,
  demoId,
  inicial = DEMO_VACIA,
  agenciaFija,
}: {
  agencias: OpcionAgencia[];
  plantillas: OpcionPlantilla[];
  demoId?: string;
  inicial?: ValoresDeDemo;
  /** Para crear desde la ficha de una agencia: ya viene elegida. */
  agenciaFija?: string;
}) {
  const router = useRouter();
  const [pendiente, empezar] = useTransition();
  const [v, setV] = useState<ValoresDeDemo>({ ...inicial, agencia_id: agenciaFija ?? inicial.agencia_id });
  const [mensaje, setMensaje] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const edita = !!demoId;
  const poner = (k: keyof ValoresDeDemo) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setV((p) => ({ ...p, [k]: e.target.value }));

  const guardar = (ev: React.FormEvent) => {
    ev.preventDefault();
    setMensaje(null);
    empezar(async () => {
      const r = edita ? await actualizarDemoAgencia(demoId, { ...v }) : await crearDemoAgencia({ ...v });
      if (!r.ok) return setMensaje({ tipo: "error", texto: r.error });
      if (edita) {
        setMensaje({ tipo: "ok", texto: "Cambios guardados." });
      } else {
        // Se conservan la agencia y el canal: lo normal es hacerle varias seguidas a la misma.
        setV({ ...DEMO_VACIA, agencia_id: v.agencia_id, prospecto: v.prospecto, canal: v.canal });
        setMensaje({ tipo: "ok", texto: "Demo registrada." });
      }
      router.refresh();
    });
  };

  return (
    <form onSubmit={guardar} className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm space-y-4">
      <h2 className="font-serif text-lg text-gray-900">{edita ? "Datos de la demo" : "Nueva demo"}</h2>

      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="dm-titulo" className={etiqueta}>Qué demo es</label>
          <input id="dm-titulo" value={v.titulo} onChange={poner("titulo")} maxLength={120} placeholder="Demo XV años rosa" className={campo} />
        </div>
        <div>
          <label htmlFor="dm-agencia" className={etiqueta}>Agencia</label>
          <select id="dm-agencia" value={v.agencia_id} onChange={poner("agencia_id")} disabled={!!agenciaFija} className={campo}>
            <option value="">— Aún no está dada de alta —</option>
            {agencias.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
          </select>
        </div>
        {!v.agencia_id && (
          <div className="sm:col-span-2">
            <label htmlFor="dm-prospecto" className={etiqueta}>Nombre de la agencia <span className="font-normal text-gray-400">(todavía no dada de alta)</span></label>
            <input id="dm-prospecto" value={v.prospecto} onChange={poner("prospecto")} maxLength={80} placeholder="Bodas del Este" className={campo} />
          </div>
        )}
        <div>
          <label htmlFor="dm-evento" className={etiqueta}>Tipo de evento <span className="font-normal text-gray-400">(opcional)</span></label>
          <select id="dm-evento" value={v.tipo_evento} onChange={poner("tipo_evento")} className={campo}>
            <option value="">—</option>
            {ORDEN_TIPOS_EVENTO.map((t) => <option key={t} value={t}>{TIPOS_EVENTO[t]}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="dm-plantilla" className={etiqueta}>Plantilla usada <span className="font-normal text-gray-400">(opcional)</span></label>
          <select id="dm-plantilla" value={v.plantilla_html_id} onChange={poner("plantilla_html_id")} className={campo}>
            <option value="">—</option>
            {plantillas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="dm-enlace" className={etiqueta}>Enlace de la demo <span className="font-normal text-gray-400">(si le mandaste uno)</span></label>
          <input id="dm-enlace" value={v.enlace} onChange={poner("enlace")} maxLength={500} placeholder="https://…" inputMode="url" className={campo} />
        </div>
        <div>
          <label htmlFor="dm-canal" className={etiqueta}>Cómo se la mandaste</label>
          <select id="dm-canal" value={v.canal} onChange={poner("canal")} className={campo}>
            <option value="">—</option>
            {CANALES_DEMO.map((c) => <option key={c} value={c}>{ROTULO_CANAL[c]}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="dm-contacto" className={etiqueta}>Con quién hablas</label>
          <input id="dm-contacto" value={v.contacto} onChange={poner("contacto")} maxLength={120} placeholder="Marta · 809…" className={campo} />
        </div>
        <div>
          <label htmlFor="dm-enviada" className={etiqueta}>Fecha de envío <span className="font-normal text-gray-400">(vacía si aún no)</span></label>
          <input id="dm-enviada" type="date" value={v.enviada_en} onChange={poner("enviada_en")} className={campo} />
        </div>
        <div>
          <label htmlFor="dm-proximo" className={etiqueta}>Volver a escribirle el</label>
          <input id="dm-proximo" type="date" value={v.proximo_contacto} onChange={poner("proximo_contacto")} className={campo} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="dm-notas" className={etiqueta}>Notas <span className="font-normal text-gray-400">(opcional)</span></label>
          <textarea id="dm-notas" value={v.notas} onChange={poner("notas")} maxLength={500} rows={2} className={`${campo} resize-y`} />
        </div>
      </div>

      <Mensaje m={mensaje} />
      <button type="submit" disabled={pendiente} className={`${boton} bg-[#0D0D0F] text-white border-[#0D0D0F] hover:bg-black`}>
        {pendiente ? <Loader2 className="w-4 h-4 animate-spin" /> : edita ? <Save className="w-4 h-4 text-[#D4AF37]" /> : <Plus className="w-4 h-4 text-[#D4AF37]" />}
        {edita ? "Guardar cambios" : "Registrar demo"}
      </button>
    </form>
  );
}

/** Mover la demo de estado. Perderla pide el motivo. */
export function CambiarEstadoDemo({ demoId, estado }: { demoId: string; estado: EstadoDemo }) {
  const router = useRouter();
  const [pendiente, empezar] = useTransition();
  const [nuevo, setNuevo] = useState<EstadoDemo>(estado);
  const [texto, setTexto] = useState("");
  const [mensaje, setMensaje] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);

  const cambiar = (ev: React.FormEvent) => {
    ev.preventDefault();
    setMensaje(null);
    empezar(async () => {
      const r = await cambiarEstadoDemoAgencia(demoId, nuevo, texto);
      if (!r.ok) return setMensaje({ tipo: "error", texto: r.error });
      setTexto("");
      setMensaje({ tipo: "ok", texto: `Ahora está en «${ROTULO_ESTADO[nuevo]}».` });
      router.refresh();
    });
  };

  const cierra = nuevo === "ganada" || nuevo === "perdida";
  return (
    <form onSubmit={cambiar} className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm space-y-3">
      <h2 className="font-serif text-lg text-gray-900">Cambiar de estado</h2>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Estado de la demo">
        {ESTADOS_DEMO.map((e) => (
          <button
            key={e}
            type="button"
            aria-pressed={nuevo === e}
            onClick={() => setNuevo(e)}
            className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
              nuevo === e ? "bg-[#0D0D0F] text-white border-[#0D0D0F]" : "bg-white text-gray-600 border-gray-200 hover:border-gray-400"
            }`}
          >
            {ROTULO_ESTADO[e]}{e === estado ? " (actual)" : ""}
          </button>
        ))}
      </div>
      {cierra && (
        <div>
          <label htmlFor="est-texto" className={etiqueta}>
            {exigeMotivo(nuevo) ? "¿Por qué se perdió?" : "¿Cómo se cerró?"}{" "}
            <span className="font-normal text-gray-400">{exigeMotivo(nuevo) ? "(obligatorio)" : "(opcional)"}</span>
          </label>
          <textarea id="est-texto" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={300} rows={2} className={`${campo} resize-y`} />
        </div>
      )}
      <Mensaje m={mensaje} />
      <button type="submit" disabled={pendiente || nuevo === estado} className={`${boton} bg-[#D4AF37] text-black border-[#D4AF37] hover:bg-[#F2D06B]`}>
        {pendiente && <Loader2 className="w-4 h-4 animate-spin" />}
        Guardar estado
      </button>
    </form>
  );
}

/** Una nota o un contacto en la bitácora, con el próximo contacto si toca. */
export function AnotarEnDemo({ demoId }: { demoId: string }) {
  const router = useRouter();
  const [pendiente, empezar] = useTransition();
  const [tipo, setTipo] = useState<"nota" | "contacto">("contacto");
  const [texto, setTexto] = useState("");
  const [proximo, setProximo] = useState("");
  const [mensaje, setMensaje] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);

  const enviar = (ev: React.FormEvent) => {
    ev.preventDefault();
    setMensaje(null);
    empezar(async () => {
      const r = await anotarEnDemoAgencia(demoId, tipo, texto, proximo || null);
      if (!r.ok) return setMensaje({ tipo: "error", texto: r.error });
      setTexto("");
      setProximo("");
      setMensaje({ tipo: "ok", texto: "Anotado en la bitácora." });
      router.refresh();
    });
  };

  return (
    <form onSubmit={enviar} className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm space-y-3">
      <h2 className="font-serif text-lg text-gray-900">Anotar en la bitácora</h2>
      <div className="flex gap-2" role="group" aria-label="Tipo de anotación">
        {(["contacto", "nota"] as const).map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={tipo === t}
            onClick={() => setTipo(t)}
            className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
              tipo === t ? "bg-[#0D0D0F] text-white border-[#0D0D0F]" : "bg-white text-gray-600 border-gray-200 hover:border-gray-400"
            }`}
          >
            {t === "contacto" ? "Hablé con ellos" : "Nota"}
          </button>
        ))}
      </div>
      <div>
        <label htmlFor="an-texto" className={etiqueta}>{tipo === "contacto" ? "¿Qué dijeron?" : "Nota"}</label>
        <textarea id="an-texto" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={500} rows={3} className={`${campo} resize-y`} />
      </div>
      <div className="max-w-xs">
        <label htmlFor="an-proximo" className={etiqueta}>Volver a escribirle el <span className="font-normal text-gray-400">(opcional)</span></label>
        <input id="an-proximo" type="date" value={proximo} onChange={(e) => setProximo(e.target.value)} className={campo} />
      </div>
      <Mensaje m={mensaje} />
      <button type="submit" disabled={pendiente} className={`${boton} bg-white text-gray-700 border-gray-200 hover:border-gray-400`}>
        {pendiente ? <Loader2 className="w-4 h-4 animate-spin" /> : <MessageSquarePlus className="w-4 h-4 text-[#B08D2A]" />}
        Anotar
      </button>
    </form>
  );
}
