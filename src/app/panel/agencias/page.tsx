import { Handshake } from "lucide-react";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import GestionAgencias, { type AgenciaConResumen } from "@/components/panel/GestionAgencias";
import { ahoraEnMs, enlaceDeAgencia, resumirPorAgencia, type PedidoDeAgencia } from "@/lib/agencias";
import { urlBase } from "@/lib/url";
import { haceTiempo } from "@/lib/errores";

export const dynamic = "force-dynamic";

/**
 * AGENCIAS
 * ========
 * Quienes comparten nuestro espacio de plantillas con sus clientes. Cada una
 * tiene su enlace (/modelos?ag=<codigo>): lo que sus clientes elijan por él
 * llega marcado con su nombre. Aquí se crean, se pausan y se ve cuánto trae
 * cada una.
 */
export default async function PaginaAgencias() {
  const supabase = await crearClienteServidor();

  const [{ data: agenciasData, error }, { data: pedidosData }] = await Promise.all([
    supabase.from("agencias").select("id, nombre, codigo, contacto, notas, activa, creado_en").order("creado_en", { ascending: false }),
    supabase.from("pedidos").select("agencia_id, estado, creado_en").not("agencia_id", "is", null).limit(5000),
  ]);

  const migracionFalta = !!error && (error.code === "42P01" || /agencias/.test(error.message));
  const resumen = resumirPorAgencia((pedidosData ?? []) as PedidoDeAgencia[], ahoraEnMs());
  const base = urlBase();

  const agencias: AgenciaConResumen[] = (agenciasData ?? []).map((a) => ({
    id: a.id as string,
    nombre: a.nombre as string,
    codigo: a.codigo as string,
    contacto: (a.contacto as string | null) ?? null,
    notas: (a.notas as string | null) ?? null,
    activa: a.activa === true,
    enlace: enlaceDeAgencia(base, a.codigo as string),
    pedidos: resumen.get(a.id as string)?.pedidos ?? 0,
    ultimos30: resumen.get(a.id as string)?.ultimos30 ?? 0,
    conFormulario: resumen.get(a.id as string)?.conFormulario ?? 0,
    ultimo: resumen.get(a.id as string)?.ultimo ? haceTiempo(resumen.get(a.id as string)!.ultimo!) : null,
  }));

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="font-serif text-3xl text-gray-900 flex items-center gap-3">
          <Handshake className="w-7 h-7 text-[#D4AF37]" /> Agencias
        </h1>
        <p className="text-sm text-gray-500 mt-1 max-w-2xl">
          Cada agencia recibe su propio enlace al espacio de plantillas. Sus clientes eligen el diseño,
          llenan el formulario y todo llega aquí marcado con su nombre, para que lo revises antes de publicar.
        </p>
      </div>

      {migracionFalta ? (
        <p className="bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-xl px-4 py-3">
          Falta correr la migración <code className="font-mono">20261207090000_agencias-y-eleccion</code> en
          Supabase (SQL Editor). Hasta entonces este módulo no puede guardar nada.
        </p>
      ) : (
        <GestionAgencias agencias={agencias} enlaceGeneral={enlaceDeAgencia(base, "").replace(/\?ag=$/, "")} />
      )}
    </div>
  );
}
