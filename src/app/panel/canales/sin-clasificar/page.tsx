import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import ClasificarEnLote, { type FilaSinClasificar } from "@/components/panel/ClasificarEnLote";
import { formatoFecha, TIPOS_EVENTO } from "@/lib/planes";
import type { TipoEvento } from "@/lib/tipos";

export const dynamic = "force-dynamic";

const TOPE = 300;

/**
 * PEDIDOS SIN CLASIFICAR
 * =======================
 * Lo que el repaso automático no pudo saber con certeza. Aquí se ponen al día
 * en lote: marcar, elegir el canal, escribir el motivo. La meta de la fase de
 * atribución es que esta lista esté en cero para lo nuevo y por debajo del 5 %
 * para lo histórico.
 */
export default async function SinClasificar() {
  const supabase = await crearClienteServidor();

  const [{ data, error }, { count: total }, { count: sin }, { data: agencias }] = await Promise.all([
    supabase
      .from("pedidos")
      .select("id, tipo_evento, creado_en, clientes(nombre, como_nos_conocio)")
      .eq("canal", "sin_clasificar")
      .order("creado_en", { ascending: false })
      .limit(TOPE),
    supabase.from("pedidos").select("id", { count: "exact", head: true }),
    supabase.from("pedidos").select("id", { count: "exact", head: true }).eq("canal", "sin_clasificar"),
    supabase.from("agencias").select("id, nombre").eq("activa", true).order("nombre"),
  ]);

  // Sin la migración de canal la columna no existe: se dice claro en vez de enseñar una página rota.
  if (error) {
    return (
      <div className="max-w-2xl space-y-3">
        <h1 className="font-serif text-3xl text-gray-900">Pedidos sin clasificar</h1>
        <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
          Falta correr la migración <code>20261208090000_canal-de-origen</code> en Supabase. Sin ella los pedidos no tienen canal.
        </p>
      </div>
    );
  }

  type Fila = { id: string; tipo_evento: string; creado_en: string; clientes: { nombre: string; como_nos_conocio: string | null } | null };
  const filas: FilaSinClasificar[] = ((data ?? []) as unknown as Fila[]).map((p) => ({
    id: p.id,
    cliente: p.clientes?.nombre ?? "—",
    evento: TIPOS_EVENTO[p.tipo_evento as TipoEvento] ?? p.tipo_evento,
    fecha: formatoFecha(p.creado_en),
    comoNosConocio: p.clientes?.como_nos_conocio ?? null,
  }));

  const pendientes = sin ?? filas.length;
  const porcentaje = total ? Math.round((pendientes / total) * 1000) / 10 : 0;

  return (
    <div className="max-w-3xl space-y-6">
      <Link href="/panel" className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-900">
        <ArrowLeft className="w-3.5 h-3.5" /> Tablero
      </Link>
      <div>
        <h1 className="font-serif text-3xl text-gray-900">Pedidos sin clasificar</h1>
        <p className="text-sm text-gray-500 mt-1">
          {pendientes} de {total ?? 0} pedidos ({porcentaje} %) todavía no tienen canal. La meta es menos del 5 %.
          {pendientes > filas.length && ` Se enseñan los ${filas.length} más recientes.`}
        </p>
      </div>

      {filas.length === 0 ? (
        <p className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">
          No queda ningún pedido sin clasificar. 🎉
        </p>
      ) : (
        <ClasificarEnLote filas={filas} agencias={(agencias ?? []) as { id: string; nombre: string }[]} />
      )}
    </div>
  );
}
