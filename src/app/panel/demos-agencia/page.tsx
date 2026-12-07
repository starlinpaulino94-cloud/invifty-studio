import { crearClienteServidor } from "@/lib/supabase/servidor";
import { cargarDemosDeAgencias } from "@/lib/cargar-demos-agencia";
import { ahoraEnMs } from "@/lib/agencias";
import { hoyEnRD } from "@/lib/fechas";
import ListadoDemosAgencia from "@/components/panel/ListadoDemosAgencia";

export const dynamic = "force-dynamic";

/**
 * DEMOS A AGENCIAS — el cuaderno de control
 * ==========================================
 * Todas las demos que se le hacen a las agencias, cada una con su estado, su
 * seguimiento y su bitácora. Aquí solo se cargan los datos; la pantalla vive
 * en ListadoDemosAgencia.
 */
export default async function PaginaDemosAgencia({
  searchParams,
}: {
  searchParams: Promise<{ estado?: string; agencia?: string; vencidas?: string; q?: string }>;
}) {
  const q = await searchParams;
  const supabase = await crearClienteServidor();

  const [{ demos, error }, { data: agenciasData }, { data: plantillasData }] = await Promise.all([
    cargarDemosDeAgencias(supabase),
    supabase.from("agencias").select("id, nombre").order("nombre"),
    supabase.from("plantillas_html").select("id, nombre").order("nombre").limit(200),
  ]);

  return (
    <ListadoDemosAgencia
      demos={demos}
      agencias={(agenciasData ?? []) as { id: string; nombre: string }[]}
      plantillas={(plantillasData ?? []) as { id: string; nombre: string }[]}
      error={error}
      q={q}
      hoy={hoyEnRD()}
      ahoraMs={ahoraEnMs()}
    />
  );
}
