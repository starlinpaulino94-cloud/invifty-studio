import { crearClienteServidor } from "@/lib/supabase/servidor";
import GeneradorEnlaces from "@/components/panel/GeneradorEnlaces";
import { urlBase } from "@/lib/url";

export const dynamic = "force-dynamic";

/** Dirección pública de la página de Invifty (la web que alimenta /api/public/leads). */
const URL_WEB = "https://www.invifty.com/";

/**
 * ENLACES DE CAMPAÑA
 * ===================
 * Para anuncios, publicaciones y QR impresos: el enlace sale con sus UTM
 * escritos siempre igual, y así cada pedido que nazca de él queda con su
 * canal, su plataforma y su campaña. Las campañas ya usadas salen de lo que
 * llegó de verdad (leads y pedidos), no de una lista que alguien tiene que
 * mantener.
 */
export default async function EnlacesDeCampana() {
  const supabase = await crearClienteServidor();
  const [{ data: leads }, { data: pedidos }] = await Promise.all([
    supabase.from("leads").select("utm").order("creado_en", { ascending: false }).limit(1000),
    supabase.from("pedidos").select("utm").order("creado_en", { ascending: false }).limit(1000),
  ]);

  const usadas = new Set<string>();
  for (const fila of [...(leads ?? []), ...(pedidos ?? [])] as { utm: Record<string, string> | null }[]) {
    const c = fila.utm?.campaign;
    if (c) usadas.add(c);
  }

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="font-serif text-3xl text-gray-900">Enlaces de campaña</h1>
        <p className="text-sm text-gray-500 mt-1">
          Crea el enlace (y su QR) de cada anuncio o publicación. Así sabremos cuántos clientes trajo cada uno.
        </p>
      </div>
      <GeneradorEnlaces urlStudio={urlBase()} urlWeb={URL_WEB} campanasUsadas={[...usadas].sort()} />
    </div>
  );
}
