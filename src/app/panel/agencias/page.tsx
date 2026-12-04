import { Handshake } from "lucide-react";
import { todasLasFilas } from "@/lib/paginar";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import GestionAgencias, { type AgenciaConResumen } from "@/components/panel/GestionAgencias";
import { ahoraEnMs, enlaceDeAgencia, resumirPorAgencia, type PedidoDeAgencia } from "@/lib/agencias";
import { urlBase } from "@/lib/url";
import { haceTiempo } from "@/lib/errores";
import Link from "next/link";
import { cargarDatosDeReporte } from "@/lib/cargar-reporte";
import { describirPeriodo, resolverPeriodo } from "@/lib/periodos";
import { rankingDeAgencias, DIAS_INACTIVIDAD } from "@/lib/reporte-canales";
import { formatoDOP } from "@/lib/planes";

export const dynamic = "force-dynamic";

/**
 * AGENCIAS
 * ========
 * Quienes comparten nuestro espacio de plantillas con sus clientes. Cada una
 * tiene su enlace (/modelos?ag=<codigo>): lo que sus clientes elijan por él
 * llega marcado con su nombre. Aquí se crean, se pausan y se ve cuánto trae
 * cada una.
 */
export default async function PaginaAgencias() {
  const supabase = await crearClienteServidor();

  const [{ data: agenciasData, error }, { data: pedidosData }] = await Promise.all([
    supabase.from("agencias").select("id, nombre, codigo, contacto, notas, activa, creado_en").order("creado_en", { ascending: false }),
    todasLasFilas<Record<string, unknown>>(() => supabase.from("pedidos").select("agencia_id, estado, creado_en").not("agencia_id", "is", null).order("creado_en", { ascending: false }).order("id")),
  ]);

  const migracionFalta = !!error && (error.code === "42P01" || /agencias/.test(error.message));
  const resumen = resumirPorAgencia((pedidosData ?? []) as unknown as PedidoDeAgencia[], ahoraEnMs());
  const base = urlBase();

  // Ranking: lo que cada agencia trae y cobra este año, para ver quién se mueve y quién se enfrió.
  const periodo = resolverPeriodo("anio", ahoraEnMs());
  const reporte = migracionFalta ? null : await cargarDatosDeReporte(supabase);
  const ranking = reporte
    ? rankingDeAgencias({
        agenciaIds: (agenciasData ?? []).map((a) => a.id as string),
        pedidos: reporte.pedidos.map((p) => ({ id: p.id, agenciaId: p.agenciaId, estado: p.estado, creadoEn: p.creadoEn })),
        pagos: reporte.pagos, desde: periodo.desde, hasta: periodo.hasta, ahoraMs: ahoraEnMs(),
      })
    : [];
  const nombreDe = new Map((agenciasData ?? []).map((a) => [a.id as string, a.nombre as string]));
  const activaDe = new Map((agenciasData ?? []).map((a) => [a.id as string, a.activa === true]));

  const agencias: AgenciaConResumen[] = (agenciasData ?? []).map((a) => ({
    id: a.id as string,
    nombre: a.nombre as string,
    codigo: a.codigo as string,
    contacto: (a.contacto as string | null) ?? null,
    notas: (a.notas as string | null) ?? null,
    activa: a.activa === true,
    enlace: enlaceDeAgencia(base, a.codigo as string),
    pedidos: resumen.get(a.id as string)?.pedidos ?? 0,
    ultimos30: resumen.get(a.id as string)?.ultimos30 ?? 0,
    conFormulario: resumen.get(a.id as string)?.conFormulario ?? 0,
    ultimo: resumen.get(a.id as string)?.ultimo ? haceTiempo(resumen.get(a.id as string)!.ultimo!) : null,
  }));

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="font-serif text-3xl text-gray-900 flex items-center gap-3">
          <Handshake className="w-7 h-7 text-[#D4AF37]" /> Agencias
        </h1>
        <p className="text-sm text-gray-500 mt-1 max-w-2xl">
          Cada agencia recibe su propio enlace al espacio de plantillas. Sus clientes eligen el diseño,
          llenan el formulario y todo llega aquí marcado con su nombre, para que lo revises antes de publicar.
        </p>
      </div>

      {migracionFalta ? (
        <p className="bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-xl px-4 py-3">
          Falta correr la migración <code className="font-mono">20261207090000_agencias-y-eleccion</code> en
          Supabase (SQL Editor). Hasta entonces este módulo no puede guardar nada.
        </p>
      ) : (
        <>
          {ranking.length > 0 && (
            <section aria-label="Ranking de agencias" className="bg-white border border-gray-100 rounded-2xl shadow-sm overflow-x-auto">
              <div className="flex items-center justify-between px-5 pt-5">
                <h2 className="font-serif text-lg text-gray-900">Ranking · {describirPeriodo(periodo)}</h2>
                <Link href="/api/panel/canales/exportar?tipo=agencias&periodo=anio" className="text-xs font-semibold text-gray-700 hover:underline">Exportar CSV</Link>
              </div>
              <table className="w-full text-sm mt-3">
                <thead>
                  <tr className="text-[11px] uppercase tracking-wide text-gray-400 text-right">
                    <th className="text-left px-5 py-2">Agencia</th><th className="px-3 py-2">Pedidos</th><th className="px-3 py-2">Cobrado</th>
                    <th className="px-3 py-2">Con formulario</th><th className="px-3 py-2">Sin avanzar</th><th className="px-3 py-2">Último pedido</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {ranking.map((r) => (
                    <tr key={r.agenciaId} className="text-right tabular-nums">
                      <td className="text-left px-5 py-2.5">
                        <Link href={`/panel/agencias/${r.agenciaId}`} className="font-semibold text-gray-900 hover:underline">{nombreDe.get(r.agenciaId)}</Link>
                        {activaDe.get(r.agenciaId) && r.inactiva && (
                          <span className="ml-2 text-[10px] bg-amber-100 text-amber-800 rounded-full px-2 py-0.5" title={`Más de ${DIAS_INACTIVIDAD} días sin pedidos`}>Inactiva</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">{r.pedidos}</td>
                      <td className="px-3 py-2.5">{formatoDOP(r.ingreso)}</td>
                      <td className="px-3 py-2.5">{r.conFormulario}</td>
                      <td className="px-3 py-2.5">{r.estancados}{r.abandonoPct !== null ? ` (${r.abandonoPct} %)` : ""}</td>
                      <td className="px-3 py-2.5 text-gray-500">{r.diasSinPedidos === null ? "nunca" : `hace ${r.diasSinPedidos} d`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
          <GestionAgencias agencias={agencias} enlaceGeneral={enlaceDeAgencia(base, "").replace(/\?ag=$/, "")} />
        </>
      )}
    </div>
  );
}
