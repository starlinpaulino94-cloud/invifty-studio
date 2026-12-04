import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import ElegirPlantilla from "./ElegirPlantilla";
import CopiarEnlace from "./CopiarEnlace";
import RegistrarVista from "./RegistrarVista";
import { EVENTO_EN_FRASE } from "@/config/vitrina";
import type { TipoEvento } from "@/lib/tipos";

/**
 * La barra de arriba de un modelo en vivo: volver a las plantillas, qué se
 * está viendo y el botón para elegirla. Va por ENCIMA del sobre de apertura
 * (z-200): quien llegó hasta aquí puede decidir sin abrirlo primero.
 *
 * Sin planes ni precios: el espacio se comparte con agencias.
 */
export default function BarraDeModelo({
  id, nombre, evento, agencia,
}: { id: string; nombre: string; evento: TipoEvento; agencia: string | null }) {
  const q = new URLSearchParams({ evento });
  if (agencia) q.set("ag", agencia);

  return (
    <>
    <RegistrarVista evento="vista_plantilla" plantilla={id} tipoEvento={evento} agencia={agencia} />
    <header className="sticky top-0 z-[200] bg-[#0B0B0C]/92 backdrop-blur-md border-b border-white/10 font-sans text-[#F6F3EC]">
      <div className="max-w-5xl mx-auto px-4 sm:px-5 py-2.5 flex items-center gap-3 sm:gap-5">
        <Link
          href={`/modelos?${q.toString()}#plantillas`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D8D0BF] hover:text-white shrink-0"
        >
          <ArrowLeft className="w-4 h-4" /> <span className="hidden sm:inline">Plantillas</span>
        </Link>
        <p className="text-xs text-[#A29A8A] min-w-0 truncate flex-1">
          <span className="font-semibold text-[#F6F3EC]">{nombre}</span>
          <span className="hidden sm:inline"> · Ejemplo de {EVENTO_EN_FRASE[evento].toLowerCase()}</span>
        </p>
        <div className="shrink-0 flex items-center gap-2">
          <CopiarEnlace evento={evento} agencia={agencia} />
          <ElegirPlantilla
            plantilla={id}
            nombrePlantilla={nombre}
            tipoEvento={evento}
            nombreEvento={EVENTO_EN_FRASE[evento]}
            agencia={agencia}
            etiqueta="Elegir"
          />
        </div>
      </div>
    </header>
    </>
  );
}
