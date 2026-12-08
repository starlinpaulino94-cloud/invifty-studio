import Link from "next/link";
import { Plus } from "lucide-react";
import { PLANTILLAS } from "@/config/plantillas";
import CatalogoDeDisenos from "@/components/panel/CatalogoDeDisenos";
import ListaPlantillasHtml from "@/components/panel/ListaPlantillasHtml";
import ImportarMuestrasWeb from "@/components/panel/ImportarMuestrasWeb";
import { listarPlantillasHtml } from "@/lib/acciones-plantillas-html";
import { MUESTRAS_DE_LA_WEB } from "@/config/plantillas-web/index";

export const dynamic = "force-dynamic";

/**
 * EL MÓDULO DE PLANTILLAS
 * ========================
 * Dos cosas, en dos pestañas:
 *
 *  · **Mis plantillas HTML**: los diseños que el equipo hace con código fuera
 *    del sistema. Se agregan aquí (sin necesitar un pedido), se convierten en
 *    plantillas editables y quedan listas para usarse en cualquier invitación.
 *  · **Diseños del sistema**: los que ya trae el proyecto.
 */
export default async function ModuloPlantillas({
  searchParams,
}: {
  searchParams: Promise<{ ver?: string }>;
}) {
  const { ver } = await searchParams;
  const verSistema = ver === "sistema";

  // Solo se carga la lista si se va a ver: la otra pestaña no la necesita.
  const lista = verSistema ? null : await listarPlantillasHtml();
  const total = lista?.ok ? lista.plantillas.length : null;

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl text-gray-900">Plantillas</h1>
          <p className="text-sm text-gray-500 mt-1 max-w-xl">
            Agrega los diseños que haces con código HTML y úsalos en cualquier invitación: cambias los
            colores, los textos y las imágenes sin tocar el código.
          </p>
        </div>
        <Link
          href="/panel/plantillas/nueva"
          className="inline-flex items-center gap-2 bg-[#0D0D0F] text-white text-xs font-semibold px-5 py-3 rounded-xl hover:bg-black transition-colors"
        >
          <Plus className="w-4 h-4 text-[#D4AF37]" /> Nueva plantilla HTML
        </Link>
      </div>

      <div className="flex items-center gap-2 text-xs border-b border-gray-100 pb-3">
        <Link
          href="/panel/plantillas"
          className={`rounded-full px-4 py-1.5 font-semibold border ${!verSistema ? "bg-gray-900 text-white border-gray-900" : "border-gray-200 text-gray-600 hover:border-gray-300"}`}
        >
          Mis plantillas HTML{total !== null ? ` (${total})` : ""}
        </Link>
        <Link
          href="/panel/plantillas?ver=sistema"
          className={`rounded-full px-4 py-1.5 font-semibold border ${verSistema ? "bg-gray-900 text-white border-gray-900" : "border-gray-200 text-gray-600 hover:border-gray-300"}`}
        >
          Diseños del sistema ({PLANTILLAS.length})
        </Link>
      </div>

      {verSistema ? (
        <CatalogoDeDisenos />
      ) : lista && lista.ok ? (
        <>
          <ImportarMuestrasWeb
            total={MUESTRAS_DE_LA_WEB.length}
            faltan={
              MUESTRAS_DE_LA_WEB.filter(
                (m) => !lista.plantillas.some((p) => p.nombre.trim().toLowerCase() === m.nombre.trim().toLowerCase())
              ).length
            }
          />
          <ListaPlantillasHtml plantillas={lista.plantillas} />
        </>
      ) : (
        <p className="bg-amber-50 border border-amber-200 text-amber-800 text-xs rounded-xl px-4 py-3">
          {lista && !lista.ok ? lista.error : "No se pudo cargar la lista."}
        </p>
      )}
    </div>
  );
}
