import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { ahoraEnMs } from "@/lib/agencias";
import { enTrozos, todasLasFilas } from "@/lib/paginar";
import { etiquetaDeAccion, resumirDetalles } from "@/lib/historial-auditoria";
import { PLANES_CUPO, saldosAlCorte, esPlan, totalDeSaldos } from "@/lib/cupos";
import { PLANES, formatoFecha } from "@/lib/planes";
import type { Plan } from "@/lib/tipos";

export const dynamic = "force-dynamic";

type Fila = { id: string; accion: string; entidad: string; entidad_id: string | null; usuario_email: string | null; detalles: Record<string, unknown> | null; creado_en: string };

/**
 * HISTORIAL DE UNA AGENCIA
 * =========================
 * Todo lo sensible que le ha pasado, en orden: accesos, cupos, abonos, precios de
 * venta, cambios de canal y cada vez que el equipo entró a ver su portal. Más el
 * SALDO DE CUPOS A UNA FECHA, reconstruido del libro (que solo se agrega): con esta
 * pantalla se puede explicar cualquier saldo y cualquier atribución del pasado.
 */
export default async function HistorialDeAgencia({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ corte?: string; solo?: string }>;
}) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const q = await searchParams;
  const supabase = await crearClienteServidor();
  const { data: ag } = await supabase.from("agencias").select("id, nombre").eq("id", id).maybeSingle();
  if (!ag) notFound();

  const hoy = new Date(ahoraEnMs()).toISOString().slice(0, 10);
  const corte = /^\d{4}-\d{2}-\d{2}$/.test(q.corte ?? "") ? (q.corte as string) : hoy;

  // Sus pedidos: la auditoría de un pedido (canal, precio, cupo) también es historial de la agencia.
  const { data: pedidos } = await todasLasFilas<{ id: string; clientes: { nombre: string } | { nombre: string }[] | null }>(
    () => supabase.from("pedidos").select("id, clientes(nombre)").eq("agencia_id", id).order("creado_en", { ascending: false }).order("id"), 5000
  );
  const ids = pedidos.map((p) => p.id);
  const nombreDe = new Map(pedidos.map((p) => [p.id, (Array.isArray(p.clientes) ? p.clientes[0] : p.clientes)?.nombre ?? "—"]));

  const [{ data: propias }, deSusPedidos, { data: libro }] = await Promise.all([
    supabase.from("auditoria").select("id, accion, entidad, entidad_id, usuario_email, detalles, creado_en").eq("entidad", "agencia").eq("entidad_id", id).order("creado_en", { ascending: false }).limit(300),
    // De a 100 ids (una lista larga en la dirección de la petición falla) y de TODOS sus pedidos.
    enTrozos<Fila>(ids, async (trozo) =>
      ((await supabase.from("auditoria").select("id, accion, entidad, entidad_id, usuario_email, detalles, creado_en").eq("entidad", "pedido").in("entidad_id", trozo).order("creado_en", { ascending: false }).limit(300)).data ?? []) as Fila[]
    ),
    todasLasFilas<{ plan: string; delta: number; creado_en: string }>(() => supabase.from("agencia_movimientos").select("plan, delta, creado_en").eq("agencia_id", id).order("creado_en").order("id")),
  ]);

  const filas = [...((propias ?? []) as Fila[]), ...deSusPedidos]
    .filter((f) => f.accion.startsWith("agencia") || f.accion.startsWith("cupo:") || ["pedido:corregir_canal", "pedido:precio_venta_agencia", "pedido:venta_portal"].includes(f.accion))
    .sort((a, b) => (a.creado_en < b.creado_en ? 1 : -1))
    .slice(0, 300);

  const movs = libro
    .filter((m) => esPlan(m.plan)).map((m) => ({ plan: m.plan as Plan, delta: m.delta, creadoEn: m.creado_en }));
  const saldos = saldosAlCorte(movs, corte);

  return (
    <div className="max-w-4xl space-y-6">
      <Link href={`/panel/agencias/${id}`} className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-900"><ArrowLeft className="w-3.5 h-3.5" /> {ag.nombre as string}</Link>
      <h1 className="font-serif text-3xl text-gray-900">Historial de {ag.nombre as string}</h1>

      <section className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm space-y-3" aria-label="Saldo de cupos a una fecha">
        <h2 className="font-serif text-lg text-gray-900">Saldo de cupos a una fecha</h2>
        <form method="get" className="flex items-end gap-2 flex-wrap">
          <label className="text-xs font-semibold text-gray-600">Al final del día
            <input type="date" name="corte" defaultValue={corte} max={hoy} className="block mt-1 border border-gray-200 rounded-xl px-3 py-2 text-sm" />
          </label>
          <button type="submit" className="bg-[#0D0D0F] text-white text-sm font-semibold px-4 py-2.5 rounded-xl">Ver</button>
        </form>
        <ul className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-sm">
          {PLANES_CUPO.map((p) => (
            <li key={p} className="rounded-xl border border-gray-100 p-3"><span className="block text-[11px] text-gray-400">{PLANES[p]?.nombre ?? p}</span><strong className="tabular-nums text-lg">{saldos[p]}</strong></li>
          ))}
          <li className="rounded-xl border border-gray-200 bg-gray-50 p-3"><span className="block text-[11px] text-gray-400">Total</span><strong className="tabular-nums text-lg">{totalDeSaldos(saldos)}</strong></li>
        </ul>
        <p className="text-[11px] text-gray-400">Se calcula sumando el libro de movimientos hasta ese día (que solo se agrega, nunca se edita): coincide con lo que tenía la agencia en ese momento.</p>
      </section>

      <section className="bg-white border border-gray-100 rounded-2xl shadow-sm" aria-label="Cambios">
        <h2 className="font-serif text-lg text-gray-900 px-5 pt-5">Cambios ({filas.length})</h2>
        {filas.length === 0 ? <p className="px-5 py-6 text-sm text-gray-500">Todavía no hay cambios registrados.</p> : (
          <ul className="divide-y divide-gray-50 mt-2">
            {filas.map((f) => (
              <li key={f.id} className="px-5 py-3 text-sm">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <span className="font-medium text-gray-900">{etiquetaDeAccion(f.accion)}{f.entidad === "pedido" && f.entidad_id ? <> · <Link href={`/panel/pedidos/${f.entidad_id}`} className="underline font-normal">{nombreDe.get(f.entidad_id) ?? "pedido"}</Link></> : null}</span>
                  <span className="text-[11px] text-gray-400">{formatoFecha(f.creado_en)} · {f.usuario_email ?? "sistema"}</span>
                </div>
                {resumirDetalles(f.detalles).length > 0 && <p className="text-xs text-gray-500 mt-0.5">{resumirDetalles(f.detalles).join(" · ")}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
