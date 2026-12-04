import { redirect } from "next/navigation";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { cerrarSesionAgencia } from "@/lib/acciones-agencia";
import Marco from "@/components/agencia/Marco";
import PantallaAcuerdo from "@/components/agencia/PantallaAcuerdo";
import { acuerdoParaAgencia, debeAceptarAcuerdo } from "@/lib/acuerdo-agencia";

export const dynamic = "force-dynamic";

/**
 * LA GUARDIA DEL PORTAL DE AGENCIAS — en el servidor, no en un botón escondido.
 * El proxy ya manda a /agencia/entrar a quien no tiene sesión; aquí se comprueba
 * lo que el proxy no puede: que la sesión sea de un MIEMBRO de una cuenta de
 * agencia ACTIVA. Una cuenta de cliente o del equipo no entra: se le dice a la
 * cara (sin redirigir: el proxy empuja hacia aquí a quien tiene sesión, y
 * redirigir sería un bucle).
 */
export default async function LayoutAgencia({ children }: { children: React.ReactNode }) {
  const supabase = await crearClienteServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/agencia/entrar");

  // «miembro de agencia ve su fila» + «agencia ve su cuenta»: el RLS se ejercita en cada visita.
  const { data: miembro } = await supabase
    .from("miembros_agencia")
    .select("cuenta_id, cuentas_agencia(estado, acuerdo_version)")
    .eq("usuario_id", user.id)
    .maybeSingle();
  const cuenta = miembro?.cuentas_agencia as unknown as { estado: string; acuerdo_version: string | null } | null | undefined;

  if (!miembro || !cuenta) {
    return (
      <PantallaCerrada
        titulo="Esta cuenta no tiene portal de agencia."
        detalle="Si eres una agencia aliada de Invifty y no puedes entrar, escríbenos por WhatsApp y lo resolvemos."
      />
    );
  }
  if (cuenta.estado === "suspendida") {
    return (
      <PantallaCerrada
        titulo="Tu portal está suspendido."
        detalle="Tus datos están guardados y no se ha borrado nada. Escríbenos por WhatsApp para reactivarlo."
      />
    );
  }

  const { data: agencia } = await supabase.from("v_mi_agencia").select("nombre").maybeSingle();
  if (!agencia) {
    return (
      <PantallaCerrada
        titulo="Tu agencia está en pausa."
        detalle="Mientras esté en pausa no podemos mostrarte el portal. Escríbenos por WhatsApp y la reactivamos."
      />
    );
  }

  // Si el acuerdo es obligatorio y no lo ha aceptado (o cambió de versión), no ve el portal hasta aceptarlo.
  if (debeAceptarAcuerdo(cuenta)) {
    const a = acuerdoParaAgencia(agencia.nombre as string);
    return (
      <Marco base="/agencia" nombreAgencia={agencia.nombre as string} salir={<form action={cerrarSesionAgencia}><button type="submit" className="min-h-11 px-2 text-white/60 hover:text-white text-[11px] uppercase tracking-[0.2em]">Salir</button></form>}>
        <PantallaAcuerdo version={a.version} clausulas={a.clausulas} />
      </Marco>
    );
  }

  return (
    <Marco
      base="/agencia"
      nombreAgencia={agencia.nombre as string}
      salir={
        <form action={cerrarSesionAgencia}>
          <button type="submit" className="min-h-11 px-2 text-white/60 hover:text-white text-[11px] uppercase tracking-[0.2em]">
            Salir
          </button>
        </form>
      }
    >
      {children}
    </Marco>
  );
}

function PantallaCerrada({ titulo, detalle }: { titulo: string; detalle: string }) {
  return (
    <div className="min-h-dvh bg-[#0D0D0F] flex items-center justify-center px-5 text-center">
      <div className="max-w-sm">
        <p className="text-white text-sm mb-2">{titulo}</p>
        <p className="text-white/40 text-xs mb-6">{detalle}</p>
        <form action={cerrarSesionAgencia}>
          <button type="submit" className="min-h-11 text-[#D4AF37] text-xs uppercase tracking-[0.2em] font-semibold">
            Cerrar sesión
          </button>
        </form>
      </div>
    </div>
  );
}
