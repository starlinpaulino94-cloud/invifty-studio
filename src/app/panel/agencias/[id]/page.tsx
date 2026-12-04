import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Handshake } from "lucide-react";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { ahoraEnMs, enlaceDeAgencia } from "@/lib/agencias";
import { cargarDatosDeReporte } from "@/lib/cargar-reporte";
import { describirPeriodo, resolverPeriodo } from "@/lib/periodos";
import { DIAS_INACTIVIDAD, rankingDeAgencias } from "@/lib/reporte-canales";
import { formatoDOP, formatoFecha, nombreEstado, PLANES, TIPOS_EVENTO } from "@/lib/planes";
import { urlBase } from "@/lib/url";
import SelectorPeriodo from "@/components/panel/SelectorPeriodo";
import InsigniaCanal from "@/components/panel/InsigniaCanal";
import type { EstadoPedido, Plan, TipoEvento } from "@/lib/tipos";

export const dynamic = "force-dynamic";

/**
 * FICHA DE UNA AGENCIA
 * =====================
 * Todo lo de una agencia en un sitio: cuánto trae, cuánto ha cobrado, en qué
 * estado están sus clientes y si lleva tiempo sin movimiento. Sus cupos, su
 * estado de cuenta y «entrar como la agencia» llegan con las Fases 5 y 6
 * (el libro de cupos y el portal todavía no existen): aquí se dice claro.
 */
export default async function FichaDeAgencia({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ periodo?: string; desde?: string; hasta?: string }>;
}) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const q = await searchParams;
  const ahora = ahoraEnMs();
  const periodo = resolverPeriodo(q.periodo ?? "anio", ahora, { desde: q.desde, hasta: q.hasta });

  const supabase = await crearClienteServidor();
  const { data: ag } = await supabase.from("agencias").select("id, nombre, codigo, contacto, notas, activa, creado_en").eq("id", id).maybeSingle();
  if (!ag) notFound();

  const datos = await cargarDatosDeReporte(supabase);
  const delAgencia = datos.pedidos.filter((p) => p.agenciaId === id);
  const [fila] = rankingDeAgencias({
    agenciaIds: [id],
    pedidos: datos.pedidos.map((p) => ({ id: p.id, agenciaId: p.agenciaId, estado: p.estado, creadoEn: p.creadoEn })),
    pagos: datos.pagos, desde: periodo.desde, hasta: periodo.hasta, ahoraMs: ahora,
  });

  const ids = delAgencia.slice(0, 200).map((p) => p.id);
  const { data: nombresData } = ids.length ? await supabase.from("pedidos").select("id, clientes(nombre)").in("id", ids) : { data: [] };
  const nombreDe = new Map(((nombresData ?? []) as unknown as { id: string; clientes: { nombre: string } | null }[]).map((x) => [x.id, x.clientes?.nombre ?? "—"]));

  return (
    <div className="space-y-6 max-w-5xl">
      <Link href="/panel/agencias" className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-900"><ArrowLeft className="w-3.5 h-3.5" /> Agencias</Link>
      <div>
        <h1 className="font-serif text-3xl text-gray-900 flex items-center gap-3">
          <Handshake className="w-7 h-7 text-[#D4AF37]" /> {ag.nombre as string}
          {ag.activa !== true && <span className="text-xs bg-gray-200 text-gray-600 rounded-full px-2.5 py-1">En pausa</span>}
          {fila?.inactiva && ag.activa === true && <span className="text-xs bg-amber-100 text-amber-800 rounded-full px-2.5 py-1">Inactiva +{DIAS_INACTIVIDAD} días</span>}
        </h1>
        <p className="text-sm text-gray-500 mt-1">
          Enlace: <code className="font-mono text-xs break-all">{enlaceDeAgencia(urlBase(), ag.codigo as string)}</code>
          {ag.contacto ? ` · ${ag.contacto as string}` : ""}
        </p>
        {ag.notas && <p className="text-xs text-gray-500 mt-1">Notas: {ag.notas as string}</p>}
      </div>

      <SelectorPeriodo base={`/panel/agencias/${id}`} actual={periodo.id} desde={q.desde} hasta={q.hasta} />
      <p className="text-xs text-gray-400">{describirPeriodo(periodo)}</p>

      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
        {[
          ["Pedidos (siempre)", String(fila?.pedidos ?? 0)], ["Pedidos en el periodo", String(fila?.pedidosEnPeriodo ?? 0)],
          ["Cobrado en el periodo", formatoDOP(fila?.ingreso ?? 0)], ["Con formulario completo", String(fila?.conFormulario ?? 0)],
          ["Sin avanzar (+7 días)", `${fila?.estancados ?? 0}${fila?.abandonoPct != null ? ` (${fila.abandonoPct} %)` : ""}`],
          ["Último pedido", fila?.ultimoPedido ? `hace ${fila.diasSinPedidos} día${fila.diasSinPedidos === 1 ? "" : "s"}` : "nunca"],
        ].map(([t, v]) => (
          <div key={t} className="bg-white border border-gray-100 rounded-xl p-4 shadow-sm"><dt className="text-[11px] text-gray-400">{t}</dt><dd className="text-lg font-bold text-gray-900 tabular-nums mt-0.5">{v}</dd></div>
        ))}
      </dl>

      <section className="bg-[#FBF6E6] border border-[#EBDDB0] rounded-2xl p-5 text-sm text-[#7A5F14]" aria-label="Lo que llega en las próximas fases">
        <p className="font-semibold">Cupos, estado de cuenta y acceso de la agencia</p>
        <p className="mt-1 text-xs leading-relaxed">
          Los cupos por plan, su libro de movimientos, el estado de cuenta y el botón «Entrar como la agencia» (solo lectura, auditado) se
          construyen en las Fases 5 y 6. Hasta entonces, esta ficha muestra lo que ya se sabe de sus clientes.
        </p>
      </section>

      <section className="bg-white border border-gray-100 rounded-2xl shadow-sm overflow-x-auto">
        <h2 className="font-serif text-lg text-gray-900 px-5 pt-5">Sus clientes</h2>
        <table className="w-full text-sm mt-3">
          <thead><tr className="text-[11px] uppercase tracking-wide text-gray-400 text-left"><th className="px-5 py-2">Cliente</th><th className="px-3 py-2">Evento</th><th className="px-3 py-2">Estado</th><th className="px-3 py-2">Canal</th><th className="px-3 py-2">Llegó</th></tr></thead>
          <tbody className="divide-y divide-gray-50">
            {delAgencia.length === 0 && <tr><td colSpan={5} className="px-5 py-6 text-center text-xs text-gray-400">Todavía no ha traído ningún cliente.</td></tr>}
            {delAgencia.slice(0, 200).map((p) => (
              <tr key={p.id}>
                <td className="px-5 py-2.5"><Link href={`/panel/pedidos/${p.id}`} className="font-semibold text-gray-900 hover:underline">{nombreDe.get(p.id) ?? "—"}</Link></td>
                <td className="px-3 py-2.5 text-gray-600">{TIPOS_EVENTO[p.tipoEvento as TipoEvento] ?? "—"} · {PLANES[p.plan as Plan]?.nombre ?? "—"}</td>
                <td className="px-3 py-2.5 text-gray-600">{nombreEstado(p.estado as EstadoPedido)}</td>
                <td className="px-3 py-2.5"><InsigniaCanal canal={p.canal} detalle={null} compacta /></td>
                <td className="px-3 py-2.5 text-gray-500">{formatoFecha(p.creadoEn)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
