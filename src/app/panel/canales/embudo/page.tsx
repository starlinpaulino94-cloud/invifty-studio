import Link from "next/link";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { ahoraEnMs } from "@/lib/agencias";
import { CANALES, NOMBRE_CANAL, esCanal, type Canal } from "@/lib/canales";
import { cargarEmbudo } from "@/lib/cargar-reporte";
import { ETAPAS, conversiones, porAgencia, porCanal, tasa, volverMonotona, type Etapa, type FilaEmbudo } from "@/lib/embudo";
import { describirPeriodo, resolverPeriodo } from "@/lib/periodos";
import { mayorFuga } from "@/lib/reporte-canales";
import SelectorPeriodo from "@/components/panel/SelectorPeriodo";

export const dynamic = "force-dynamic";

const TRAMOS: { titulo: string; etapas: Etapa[] }[] = [
  { titulo: "En el espacio de plantillas", etapas: ["visitas", "plantillas", "elecciones"] },
  { titulo: "En la venta", etapas: ["pedidos", "pagados", "formularios", "entregados"] },
];
const NOMBRE = Object.fromEntries(ETAPAS.map((e) => [e.id, e.nombre])) as Record<Etapa, string>;

/** Un tramo con barras PROPORCIONALES a la primera etapa y el % de paso entre etapas. «Sin datos» no es 0 %. */
function Tramo({ fila, titulo, etapas }: { fila: FilaEmbudo; titulo: string; etapas: Etapa[] }) {
  const tope = fila[etapas[0]!];
  const hayDatos = etapas.some((e) => fila[e] > 0);
  return (
    <div>
      <h3 className="text-[11px] uppercase tracking-wide text-gray-400 font-semibold mb-2">{titulo}</h3>
      {!hayDatos ? (
        <p className="text-xs text-gray-400 italic">Sin datos en este periodo.</p>
      ) : (
        <ul className="space-y-2">
          {etapas.map((e, i) => {
            const valor = fila[e];
            const previa = i > 0 ? fila[etapas[i - 1]!] : null;
            const paso = previa !== null ? tasa(valor, previa) : null;
            const ancho = tope > 0 ? Math.max(valor > 0 ? 2 : 0, Math.round((valor / tope) * 100)) : valor > 0 ? 100 : 0;
            return (
              <li key={e}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-gray-600 font-medium">{NOMBRE[e]}</span>
                  <span className="text-gray-900 font-bold tabular-nums">
                    {valor}
                    {previa !== null && (
                      <span className="ml-2 font-normal text-gray-400">{paso === null ? "sin datos" : `${paso} % del paso anterior`}</span>
                    )}
                  </span>
                </div>
                <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden" role="img" aria-label={`${NOMBRE[e]}: ${valor}`}>
                  <div className="h-full bg-gradient-to-r from-[#D4AF37] to-[#F2D06B] rounded-full" style={{ width: `${ancho}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Embudo({ fila, titulo }: { fila: FilaEmbudo; titulo: string }) {
  const { fila: f } = volverMonotona(fila);
  const fuga = mayorFuga(f);
  const c = conversiones(f);
  return (
    <section className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm space-y-5" aria-label={`Embudo de ${titulo}`}>
      <h2 className="font-serif text-xl text-gray-900">{titulo}</h2>
      {TRAMOS.map((t) => <Tramo key={t.titulo} fila={f} titulo={t.titulo} etapas={t.etapas} />)}
      {fuga ? (
        <p className="text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-3 py-2">
          <strong>Donde más se pierde:</strong> de «{fuga.de}» a «{fuga.a}» ({fuga.pct} %, {fuga.perdidos} personas o pedidos).
        </p>
      ) : (
        <p className="text-xs text-gray-400">Sin fugas que señalar con estos datos.</p>
      )}
      <p className="text-[11px] text-gray-400">
        Visita → plantilla: {c.verPlantilla === null ? "sin datos" : `${c.verPlantilla} %`} · Plantilla → elección: {c.elegir === null ? "sin datos" : `${c.elegir} %`} ·
        Pedido → pago: {c.pagar === null ? "sin datos" : `${c.pagar} %`} · Pago → entrega: {c.entregar === null ? "sin datos" : `${c.entregar} %`}
      </p>
    </section>
  );
}

/**
 * EMBUDO POR CANAL
 * =================
 * Visitas → plantillas vistas → elecciones, y pedidos → pagos → formulario →
 * entrega, con el % de paso entre etapas y el punto donde más gente se queda.
 * Se pueden comparar dos canales lado a lado. Las barras son proporcionales;
 * una etapa sin datos dice «sin datos», no «0 %». Cifras: lib/embudo.ts.
 */
export default async function PaginaEmbudo({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string; desde?: string; hasta?: string; a?: string; b?: string }>;
}) {
  const q = await searchParams;
  const periodo = resolverPeriodo(q.periodo ?? "mes", ahoraEnMs(), { desde: q.desde, hasta: q.hasta });

  const supabase = await crearClienteServidor();
  const { error: errorRpc } = await supabase.rpc("embudo_canales", { p_desde: periodo.desde.toISOString(), p_hasta: periodo.hasta.toISOString() });
  if (errorRpc) {
    return (
      <div className="max-w-2xl space-y-3">
        <h1 className="font-serif text-3xl text-gray-900">Embudo por canal</h1>
        <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
          Faltan las migraciones <code>20261208090000_canal-de-origen</code> y <code>20261209090000_visitas-espacio-y-embudo</code> en Supabase.
        </p>
      </div>
    );
  }
  const filas = await cargarEmbudo(supabase, periodo.desde, periodo.hasta);
  const canales = porCanal(filas);
  const { data: agenciasData } = await supabase.from("agencias").select("id, nombre");
  const nombresAgencia = new Map(((agenciasData ?? []) as { id: string; nombre: string }[]).map((x) => [x.id, x.nombre]));
  const total = { ...canales.reduce((s, f) => { for (const { id } of ETAPAS) s[id] += f[id]; return s; }, { canal: "sin_clasificar" as Canal, agenciaId: null, visitas: 0, plantillas: 0, elecciones: 0, pedidos: 0, pagados: 0, formularios: 0, entregados: 0 } as FilaEmbudo) };

  const elegir = (v: string | undefined, porDefecto: Canal | "todos"): Canal | "todos" => (v === "todos" ? "todos" : esCanal(v) ? v : porDefecto);
  const a = elegir(q.a, "todos");
  const b = elegir(q.b, canales[0]?.canal ?? "todos");
  const filaDe = (sel: Canal | "todos"): { fila: FilaEmbudo; titulo: string } =>
    sel === "todos"
      ? { fila: total, titulo: "Todos los canales" }
      : { fila: canales.find((f) => f.canal === sel) ?? { ...total, canal: sel, visitas: 0, plantillas: 0, elecciones: 0, pedidos: 0, pagados: 0, formularios: 0, entregados: 0 }, titulo: NOMBRE_CANAL[sel] };
  const izquierda = filaDe(a);
  const derecha = filaDe(b);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl text-gray-900">Embudo por canal</h1>
        <p className="text-sm text-gray-500 mt-1">{describirPeriodo(periodo)}. «Visitas» son dispositivos por día (no se puede seguir a nadie de un día a otro).</p>
      </div>

      <SelectorPeriodo base="/panel/canales/embudo" actual={periodo.id} parametros={{ a: q.a, b: q.b }} desde={q.desde} hasta={q.hasta} />

      <form method="get" className="flex flex-wrap items-end gap-3 text-xs">
        <input type="hidden" name="periodo" value={periodo.id} />
        {q.desde && <input type="hidden" name="desde" value={q.desde} />}
        {q.hasta && <input type="hidden" name="hasta" value={q.hasta} />}
        {([["a", a], ["b", b]] as const).map(([nombre, valor]) => (
          <label key={nombre} className="text-gray-500">
            Comparar {nombre === "a" ? "este canal" : "con este"}
            <select name={nombre} defaultValue={valor} className="ml-1 border border-gray-200 rounded-lg px-2 py-1.5 text-gray-800 bg-white">
              <option value="todos">Todos los canales</option>
              {CANALES.map((c) => <option key={c} value={c}>{NOMBRE_CANAL[c]}</option>)}
            </select>
          </label>
        ))}
        <button type="submit" className="px-3 py-1.5 rounded-full border border-gray-900 font-semibold text-gray-900">Comparar</button>
      </form>

      <div className="grid lg:grid-cols-2 gap-4">
        <Embudo fila={izquierda.fila} titulo={izquierda.titulo} />
        <Embudo fila={derecha.fila} titulo={derecha.titulo} />
      </div>

      <details className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm">
        <summary className="cursor-pointer text-sm font-semibold text-gray-900">Por agencia</summary>
        <ul className="mt-4 divide-y divide-gray-50 text-sm">
          {porAgencia(filas).length === 0 && <li className="py-3 text-xs text-gray-400">Sin datos de agencias en este periodo.</li>}
          {porAgencia(filas).map((f) => (
            <li key={f.agenciaId} className="py-3 flex flex-wrap justify-between gap-2">
              <Link href={`/panel/agencias/${f.agenciaId}`} className="font-semibold text-gray-900 hover:underline">{nombresAgencia.get(f.agenciaId ?? "") ?? "Agencia"}</Link>
              <span className="text-xs text-gray-500 tabular-nums">{f.visitas} visitas · {f.elecciones} eligieron · {f.pedidos} pedidos · {f.pagados} pagaron · {f.entregados} entregados</span>
            </li>
          ))}
        </ul>
      </details>

      <p className="text-[11px] text-gray-400 max-w-2xl leading-relaxed">
        Los dos tramos vienen de fuentes distintas y no se encadenan: la web, los pedidos que arma el equipo y los navegadores que bloquean el conteo
        solo aparecen en la venta. «Pagaron» incluye a quien ya recibió su entrega.
      </p>
    </div>
  );
}
