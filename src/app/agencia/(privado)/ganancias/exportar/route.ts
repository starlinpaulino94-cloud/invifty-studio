import { NextResponse } from "next/server";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { cargarDesdeVistas } from "@/lib/cargar-portal-agencia";
import { csvDeGanancias, ventasDeAgencia } from "@/lib/portal-agencia";
import { PLANES } from "@/lib/planes";

export const dynamic = "force-dynamic";

/**
 * Las ganancias de la agencia en CSV para Excel. Va con la SESIÓN de la agencia
 * y sus vistas: si no hay sesión de agencia no hay datos. Nunca con el cliente
 * administrador.
 */
export async function GET() {
  const supabase = await crearClienteServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new NextResponse("Sin sesión", { status: 401 });
  const datos = await cargarDesdeVistas(supabase);
  if (!datos) return new NextResponse("Sin acceso", { status: 403 });

  const csv = csvDeGanancias(ventasDeAgencia(datos), (p) => PLANES[p]?.nombre ?? p);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="ganancias-${datos.agencia.codigo}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
