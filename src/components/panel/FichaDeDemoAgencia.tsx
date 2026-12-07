import Link from "next/link";
import { ArrowLeft, ExternalLink, Presentation, StickyNote, MessageCircle, Flag, Sparkles } from "lucide-react";
import {
  ROTULO_CANAL, ROTULO_ESTADO, estaOlvidada, esEstadoDemo, seguimientoDeHoy, seguimientoVencido,
  type DemoFila,
} from "@/lib/demos-agencia";
import { formatoFecha, TIPOS_EVENTO } from "@/lib/planes";
import { haceTiempo } from "@/lib/tiempo";
import { AnotarEnDemo, CambiarEstadoDemo, FormularioDemo, type ValoresDeDemo } from "./FormulariosDemosAgencia";
import InsigniaEstadoDemo from "./InsigniaEstadoDemo";
import type { TipoEvento } from "@/lib/tipos";

/**
 * UNA DEMO A UNA AGENCIA
 * =======================
 * Sus datos, el estado y la bitácora completa: quién la creó, cada cambio de
 * estado y cada contacto o nota, con fecha y autor.
 */

export interface Anotacion {
  id: string;
  tipo: "creada" | "estado" | "nota" | "contacto";
  estado_anterior: string | null;
  estado_nuevo: string | null;
  texto: string | null;
  por_email: string | null;
  creado_en: string;
}

function rotulo(e: string | null): string {
  return e && esEstadoDemo(e) ? ROTULO_ESTADO[e] : (e ?? "");
}

function LineaDeBitacora({ a }: { a: Anotacion }) {
  const Icono = a.tipo === "nota" ? StickyNote : a.tipo === "contacto" ? MessageCircle : a.tipo === "creada" ? Sparkles : Flag;
  const titulo =
    a.tipo === "creada"
      ? `Demo registrada (${rotulo(a.estado_nuevo)})`
      : a.tipo === "estado"
        ? `${rotulo(a.estado_anterior)} → ${rotulo(a.estado_nuevo)}`
        : a.tipo === "contacto"
          ? "Se habló con la agencia"
          : "Nota";
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 w-7 h-7 shrink-0 rounded-full bg-[#D4AF37]/15 flex items-center justify-center">
        <Icono className="w-3.5 h-3.5 text-[#8a6d12]" />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-gray-900">{titulo}</p>
        {a.texto && <p className="text-sm text-gray-700 whitespace-pre-line mt-0.5">{a.texto}</p>}
        <p className="text-[11px] text-gray-400 mt-0.5">
          {haceTiempo(a.creado_en)} · {new Date(a.creado_en).toLocaleString("es-DO", { timeZone: "America/Santo_Domingo", dateStyle: "medium", timeStyle: "short" })}
          {a.por_email ? ` · ${a.por_email}` : ""}
        </p>
      </div>
    </li>
  );
}

export default function FichaDeDemoAgencia({
  d,
  prospecto,
  bitacora,
  agencias,
  plantillas,
  hoy,
  ahoraMs,
  urlBase,
}: {
  d: DemoFila;
  prospecto: string | null;
  bitacora: Anotacion[];
  agencias: { id: string; nombre: string }[];
  plantillas: { id: string; nombre: string }[];
  hoy: string;
  ahoraMs: number;
  urlBase: string;
}) {
  const vencida = seguimientoVencido(d, hoy);
  const deHoy = seguimientoDeHoy(d, hoy);
  const olvidada = estaOlvidada(d, ahoraMs);
  const nombrePlantilla = plantillas.find((p) => p.id === d.plantilla_html_id)?.nombre ?? null;

  const inicial: ValoresDeDemo = {
    agencia_id: d.agencia_id ?? "",
    prospecto: prospecto ?? "",
    titulo: d.titulo,
    tipo_evento: d.tipo_evento ?? "",
    plantilla_html_id: d.plantilla_html_id ?? "",
    enlace: d.enlace ?? "",
    canal: d.canal ?? "",
    contacto: d.contacto ?? "",
    enviada_en: d.enviada_en ?? "",
    proximo_contacto: d.proximo_contacto ?? "",
    notas: d.notas ?? "",
  };

  const dato = (titulo: string, valor: React.ReactNode) => (
    <div>
      <dt className="text-[11px] font-semibold text-gray-500">{titulo}</dt>
      <dd className="text-sm text-gray-900 mt-0.5">{valor || <span className="text-gray-400">—</span>}</dd>
    </div>
  );

  return (
    <div className="space-y-6 max-w-4xl">
      <Link href="/panel/demos-agencia" className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-800">
        <ArrowLeft className="w-3.5 h-3.5" /> Demos a agencias
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-serif text-3xl text-gray-900 flex items-center gap-2">
            <Presentation className="w-6 h-6 text-[#D4AF37] shrink-0" /> <span className="truncate">{d.titulo}</span>
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            {d.agencia_id ? (
              <Link href={`/panel/agencias/${d.agencia_id}`} className="hover:text-[#B08D2A] underline-offset-2 hover:underline">{d.agencia}</Link>
            ) : (
              <>{d.agencia} <span className="text-gray-400">(todavía no dada de alta)</span></>
            )}
            {" · "}creada {haceTiempo(d.creado_en)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {vencida && <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-red-50 text-red-600">Tocaba escribirle el {formatoFecha(d.proximo_contacto)}</span>}
          {deHoy && <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-amber-50 text-amber-700">Escribirle hoy</span>}
          {olvidada && <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-orange-50 text-orange-700">Nadie la mueve</span>}
          <InsigniaEstadoDemo estado={d.estado} />
        </div>
      </div>

      <section className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm">
        <dl className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4">
          {dato("Tipo de evento", d.tipo_evento && TIPOS_EVENTO[d.tipo_evento as TipoEvento])}
          {dato("Cómo se la mandaron", d.canal && ROTULO_CANAL[d.canal])}
          {dato("Con quién se habla", d.contacto)}
          {dato("Enviada el", d.enviada_en && formatoFecha(d.enviada_en))}
          {dato("Volver a escribirle el", d.proximo_contacto && formatoFecha(d.proximo_contacto))}
          {dato("Último cambio de estado", haceTiempo(d.estado_cambiado_en))}
          {(d.estado === "ganada" || d.estado === "perdida") && dato(d.estado === "perdida" ? "Por qué se perdió" : "Cómo se cerró", d.resultado)}
        </dl>
        {d.notas && <p className="text-sm text-gray-700 whitespace-pre-line mt-4 pt-4 border-t border-gray-100">{d.notas}</p>}
        <div className="flex flex-wrap gap-3 mt-4 pt-4 border-t border-gray-100">
          {d.enlace && (
            <a href={d.enlace} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8a6d12] hover:underline">
              <ExternalLink className="w-3.5 h-3.5" /> Abrir la demo que se mandó
            </a>
          )}
          {d.plantilla_html_id && (
            <>
              <Link href={`/panel/plantillas/${d.plantilla_html_id}`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8a6d12] hover:underline">
                <ExternalLink className="w-3.5 h-3.5" /> Plantilla{nombrePlantilla ? `: ${nombrePlantilla}` : ""}
              </Link>
              <a href={`${urlBase}/modelos/a/${d.plantilla_html_id}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8a6d12] hover:underline">
                <ExternalLink className="w-3.5 h-3.5" /> Verla en el catálogo público
              </a>
            </>
          )}
          {d.invitacion_id && (
            <Link href={`/panel/invitaciones/${d.invitacion_id}`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8a6d12] hover:underline">
              <ExternalLink className="w-3.5 h-3.5" /> Invitación de la demo
            </Link>
          )}
          {!d.enlace && !d.plantilla_html_id && !d.invitacion_id && (
            <span className="text-xs text-gray-400">Sin enlace a la demo: añádelo en «Datos de la demo».</span>
          )}
        </div>
      </section>

      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <CambiarEstadoDemo demoId={d.id} estado={d.estado} />
        <AnotarEnDemo demoId={d.id} />
      </div>

      <section className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm">
        <h2 className="font-serif text-lg text-gray-900 mb-4">Bitácora</h2>
        {bitacora.length === 0 ? (
          <p className="text-xs text-gray-400">Todavía no hay anotaciones.</p>
        ) : (
          <ol className="space-y-4">{bitacora.map((a) => <LineaDeBitacora key={a.id} a={a} />)}</ol>
        )}
      </section>

      <details className="group">
        <summary className="cursor-pointer text-sm font-semibold text-gray-800 bg-white border border-gray-100 rounded-2xl px-5 py-3.5 shadow-sm list-none flex items-center justify-between">
          Corregir los datos de la demo
          <span className="text-xs text-[#B08D2A] group-open:hidden">Abrir</span>
          <span className="text-xs text-[#B08D2A] hidden group-open:inline">Cerrar</span>
        </summary>
        <div className="mt-3">
          <FormularioDemo agencias={agencias} plantillas={plantillas} demoId={d.id} inicial={inicial} />
        </div>
      </details>
    </div>
  );
}
