import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import EditorPlantillaHtml from "@/components/panel/EditorPlantillaHtml";
import { cargarPlantillaHtml } from "@/lib/acciones-plantillas-html";
import { listarEnlacesDePlantilla } from "@/lib/acciones-enlaces-plantilla";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { urlBase } from "@/lib/url";

export const dynamic = "force-dynamic";

/**
 * Una plantilla HTML: su ficha, su código, lo que se puede cambiar de ella y
 * cómo se usa en una invitación. Todo en un mismo lugar, sin necesitar un pedido.
 */
export default async function PaginaPlantilla({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await cargarPlantillaHtml(id);
  if (!r.ok) notFound();

  // Para el bloque «Enviar»: si la migración de enlaces aún no corrió, simplemente no se ofrece.
  const supabase = await crearClienteServidor();
  const [enlaces, { data: agenciasData }] = await Promise.all([
    listarEnlacesDePlantilla(id),
    supabase.from("agencias").select("id, nombre, codigo").order("nombre"),
  ]);
  const envio = enlaces.ok
    ? { agencias: (agenciasData ?? []) as { id: string; nombre: string; codigo: string }[], enlaces: enlaces.enlaces, urlBase: urlBase() }
    : undefined;

  return (
    <div className="space-y-6">
      <Link
        href="/panel/plantillas"
        className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-900 font-medium"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Volver a las plantillas
      </Link>
      <EditorPlantillaHtml plantillaInicial={r.plantilla} archivosIniciales={r.archivos} envio={envio} />
    </div>
  );
}
