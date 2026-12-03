import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import NuevaPlantillaHtml from "@/components/panel/NuevaPlantillaHtml";

export const dynamic = "force-dynamic";

/**
 * Agregar una plantilla HTML al sistema. Antes había que crear un pedido,
 * pegar el código en su invitación y «guardar como plantilla». Ahora se crea
 * directo: nombre y para qué eventos sirve; en el siguiente paso, el código.
 */
export default function PaginaNuevaPlantilla() {
  return (
    <div className="space-y-6 max-w-2xl">
      <Link
        href="/panel/plantillas"
        className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-900 font-medium"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Volver a las plantillas
      </Link>
      <div>
        <h1 className="font-serif text-3xl text-gray-900">Nueva plantilla HTML</h1>
        <p className="text-sm text-gray-500 mt-1">
          Primero ponle nombre. En el siguiente paso pegas el código y el sistema detecta lo que se
          puede cambiar: colores, tipografías, textos, imágenes, enlaces y secciones.
        </p>
      </div>
      <NuevaPlantillaHtml />
    </div>
  );
}
