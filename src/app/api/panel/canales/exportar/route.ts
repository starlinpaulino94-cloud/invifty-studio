import { NextRequest, NextResponse } from "next/server";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { haySesion } from "@/lib/sesion";
import { nombreArchivo } from "@/lib/exportar";
import { ahoraEnMs } from "@/lib/agencias";
import { gananciasPorCanal } from "@/lib/ganancias";
import { cargarDatosDeReporte } from "@/lib/cargar-reporte";
import { resolverPeriodo } from "@/lib/periodos";
import { rankingDeAgencias } from "@/lib/reporte-canales";
import { csvDeAgencias, csvDeCanales } from "@/lib/csv-canales";

/**
 * EXPORTAR LOS REPORTES DE CANALES — /api/panel/canales/exportar?tipo=canales|agencias&periodo=…
 * ===============================================================================================
 * El mismo cálculo que la pantalla, en un CSV que Excel abre con tildes y ñ
 * (BOM). Doble cerradura, como la exportación de contabilidad: la sesión se
 * comprueba aquí y las consultas van con el cliente de SESIÓN (si quien pide no
 * es del equipo, el RLS le devuelve un archivo vacío).
 */
export async function GET(req: NextRequest) {
  if (!(await haySesion())) return NextResponse.json({ error: "Sin sesión" }, { status: 401 });

  const q = req.nextUrl.searchParams;
  const ahora = ahoraEnMs();
  const periodo = resolverPeriodo(q.get("periodo"), ahora, { desde: q.get("desde"), hasta: q.get("hasta") });
  const tipo = q.get("tipo") === "agencias" ? "agencias" : "canales";

  const supabase = await crearClienteServidor();
  const datos = await cargarDatosDeReporte(supabase);
  let csv: string;

  if (tipo === "agencias") {
    const { data } = await supabase.from("agencias").select("id, nombre");
    const agencias = (data ?? []) as { id: string; nombre: string }[];
    csv = csvDeAgencias(
      rankingDeAgencias({
        agenciaIds: agencias.map((a) => a.id),
        pedidos: datos.pedidos.map((p) => ({ id: p.id, agenciaId: p.agenciaId, estado: p.estado, creadoEn: p.creadoEn })),
        pagos: datos.pagos, desde: periodo.desde, hasta: periodo.hasta, ahoraMs: ahora,
      }),
      new Map(agencias.map((a) => [a.id, a.nombre])),
      periodo
    );
  } else {
    const r = gananciasPorCanal({ pedidos: datos.pedidos, pagos: datos.pagos, gastos: datos.gastos, desde: periodo.desde, hasta: periodo.hasta });
    csv = csvDeCanales(r.filas, r.total, periodo);
  }

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nombreArchivo(`${tipo}-${periodo.id}`, new Date(ahora))}"`,
      "Cache-Control": "no-store",
    },
  });
}
