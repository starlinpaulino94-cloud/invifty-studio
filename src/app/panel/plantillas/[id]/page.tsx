import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import EditorPlantillaHtml from "@/components/panel/EditorPlantillaHtml";
import { cargarPlantillaHtml } from "@/lib/acciones-plantillas-html";

export const dynamic = "force-dynamic";

/**
 * Una plantilla HTML: su ficha, su código, lo que se puede cambiar de ella y
 * cómo se usa en una invitación. Todo en un mismo lugar, sin necesitar un pedido.
 */
export default async function PaginaPlantilla({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await cargarPlantillaHtml(id);
  if (!r.ok) notFound();

  return (
    <div className="space-y-6">
      <Link
        href="/panel/plantillas"
        className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-900 font-medium"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Volver a las plantillas
      </Link>
      <EditorPlantillaHtml plantillaInicial={r.plantilla} archivosIniciales={r.archivos} />
    </div>
  );
}
