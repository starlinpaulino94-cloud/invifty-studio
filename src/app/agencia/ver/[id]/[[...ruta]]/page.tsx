import Link from "next/link";
import { notFound } from "next/navigation";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { firmante, registrarAccion } from "@/lib/auditoria";
import { puede } from "@/lib/roles";
import { cargarComoEquipo } from "@/lib/cargar-portal-agencia";
import { ahoraEnMs } from "@/lib/agencias";
import { urlBase } from "@/lib/url";
import Marco from "@/components/agencia/Marco";
import Portal from "@/components/agencia/Portal";

export const dynamic = "force-dynamic";

const VENTANA_AUDITORIA_MS = 30 * 60 * 1000;

/**
 * «ENTRAR COMO LA AGENCIA» (soporte) — solo lectura
 * ==================================================
 * Para ayudar a una agencia, el equipo ve su portal EXACTAMENTE como ella lo
 * ve: mismas pantallas, mismas funciones de cálculo, solo las columnas que las
 * vistas de la agencia exponen. No se suplanta a nadie ni se firma como la
 * agencia: se lee con la sesión del propio equipo y la pantalla es de solo
 * lectura (sin botones que escriben ni descargas).
 *
 *  · exige el permiso `gestionar_cuentas` EN EL SERVIDOR;
 *  · una FRANJA fija arriba, que no se puede ocultar, dice a quién se está viendo;
 *  · cada uso queda en la auditoría (quién, a qué agencia, cuándo): una fila por
 *    persona y agencia cada 30 minutos, para que se pueda leer;
 *  · salir devuelve a la ficha de la agencia en el panel.
 */
export default async function EntrarComoAgencia({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; ruta?: string[] }>;
  searchParams: Promise<{ q?: string; estado?: string; plan?: string; evento?: string }>;
}) {
  const { id, ruta = [] } = await params;
  const q = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await crearClienteServidor();
  let quien;
  try {
    quien = await firmante(supabase);
  } catch {
    return <Negado texto="Necesitas iniciar sesión en el panel del equipo." />;
  }
  if (!puede(quien.rol, "gestionar_cuentas")) {
    return <Negado texto="Tu rol no tiene permiso para entrar como una agencia." />;
  }

  const datos = await cargarComoEquipo(supabase, id);
  if (!datos) notFound();

  // Auditoría de uso, sin inundar el registro: una fila por persona y agencia cada 30 minutos.
  const { data: reciente } = await supabase
    .from("auditoria")
    .select("id")
    .eq("accion", "agencia:entrar_como")
    .eq("entidad_id", id)
    .eq("usuario_id", quien.id)
    .gte("creado_en", new Date(ahoraEnMs() - VENTANA_AUDITORIA_MS).toISOString())
    .limit(1);
  if (!reciente?.length) await registrarAccion(supabase, quien, "agencia:entrar_como", "agencia", id, { agencia: datos.agencia.nombre });

  return (
    <Marco
      base={`/agencia/ver/${id}`}
      nombreAgencia={datos.agencia.nombre}
      franja={
        <div role="status" className="print:hidden sticky top-0 z-50 bg-amber-400 text-black text-xs sm:text-sm font-semibold px-4 py-2 flex items-center justify-between gap-3 flex-wrap">
          <span>👁 Estás viendo el portal como <strong>{datos.agencia.nombre}</strong> · solo lectura · queda en la auditoría</span>
          <Link href={`/panel/agencias/${id}`} className="underline min-h-11 inline-flex items-center">Salir al panel</Link>
        </div>
      }
      salir={<Link href={`/panel/agencias/${id}`} className="min-h-11 inline-flex items-center px-2 text-white/60 hover:text-white text-[11px] uppercase tracking-[0.2em]">Salir</Link>}
    >
      <Portal
        ruta={ruta}
        datos={datos}
        base={`/agencia/ver/${id}`}
        ahoraMs={ahoraEnMs()}
        soloLectura
        urlBase={urlBase()}
        filtros={{ q: q.q, estado: q.estado, plan: q.plan, evento: q.evento }}
      />
    </Marco>
  );
}

function Negado({ texto }: { texto: string }) {
  return (
    <div className="min-h-dvh bg-[#0D0D0F] flex items-center justify-center px-5 text-center">
      <div className="max-w-sm">
        <p className="text-white text-sm mb-4">{texto}</p>
        <Link href="/panel" className="text-[#D4AF37] text-xs uppercase tracking-[0.2em] font-semibold">Volver al panel</Link>
      </div>
    </div>
  );
}
