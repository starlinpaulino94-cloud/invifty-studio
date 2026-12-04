import { cache } from "react";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { cargarDesdeVistas } from "@/lib/cargar-portal-agencia";
import { ahoraEnMs } from "@/lib/agencias";
import { urlBase } from "@/lib/url";
import Portal from "@/components/agencia/Portal";
import { plantillasParaVenta } from "@/lib/plantillas-venta-agencia";

export const dynamic = "force-dynamic";

const datosDeSesion = cache(async () => cargarDesdeVistas(await crearClienteServidor()));

/** Una sola página para todas las secciones del portal: /agencia, /agencia/cupos, /agencia/invitaciones/<id>… */
export default async function PaginaAgencia({
  params,
  searchParams,
}: {
  params: Promise<{ ruta?: string[] }>;
  searchParams: Promise<{ q?: string; estado?: string; plan?: string; evento?: string }>;
}) {
  const { ruta = [] } = await params;
  const q = await searchParams;
  const datos = await datosDeSesion();
  if (!datos) {
    return (
      <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
        El portal todavía no está listo. Escríbenos por WhatsApp para resolverlo.
      </p>
    );
  }
  // Las plantillas solo se cargan donde se usan.
  const plantillas = ruta[0] === "nueva-venta" ? await plantillasParaVenta() : undefined;
  return (
    <Portal
      plantillas={plantillas}
      ruta={ruta}
      datos={datos}
      base="/agencia"
      ahoraMs={ahoraEnMs()}
      soloLectura={false}
      urlBase={urlBase()}
      filtros={{ q: q.q, estado: q.estado, plan: q.plan, evento: q.evento }}
    />
  );
}
