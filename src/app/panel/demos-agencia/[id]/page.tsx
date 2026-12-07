import { notFound } from "next/navigation";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { aDemoFila } from "@/lib/cargar-demos-agencia";
import { ahoraEnMs } from "@/lib/agencias";
import { hoyEnRD } from "@/lib/fechas";
import { urlBase } from "@/lib/url";
import FichaDeDemoAgencia, { type Anotacion } from "@/components/panel/FichaDeDemoAgencia";

export const dynamic = "force-dynamic";

/** Una demo a una agencia: aquí solo se cargan los datos; la pantalla vive en FichaDeDemoAgencia. */
export default async function DetalleDeDemoAgencia({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await crearClienteServidor();
  const [{ data: fila }, { data: bitacoraData }, { data: agenciasData }, { data: plantillasData }] = await Promise.all([
    supabase
      .from("demos_agencia")
      .select(
        "id, agencia_id, prospecto, titulo, tipo_evento, plantilla_html_id, invitacion_id, enlace, estado, canal, contacto, enviada_en, proximo_contacto, resultado, notas, estado_cambiado_en, creado_en, agencias(nombre)"
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("demos_agencia_bitacora")
      .select("id, tipo, estado_anterior, estado_nuevo, texto, por_email, creado_en")
      .eq("demo_id", id)
      .order("creado_en", { ascending: false })
      .limit(300),
    supabase.from("agencias").select("id, nombre").order("nombre"),
    supabase.from("plantillas_html").select("id, nombre").order("nombre").limit(200),
  ]);
  if (!fila) notFound();

  return (
    <FichaDeDemoAgencia
      d={aDemoFila(fila as unknown as Parameters<typeof aDemoFila>[0])}
      prospecto={(fila as { prospecto: string | null }).prospecto}
      bitacora={(bitacoraData ?? []) as Anotacion[]}
      agencias={(agenciasData ?? []) as { id: string; nombre: string }[]}
      plantillas={(plantillasData ?? []) as { id: string; nombre: string }[]}
      hoy={hoyEnRD()}
      ahoraMs={ahoraEnMs()}
      urlBase={urlBase()}
    />
  );
}
