import type { SupabaseClient } from "@supabase/supabase-js";
import { configuracionEnvio } from "./notificaciones";
import { encolarAvisoEquipo, procesarAvisosPendientes } from "./avisos";
import { decidirAvisoAgencia } from "./avisos-agencia";
import type { TipoAvisoAgencia } from "./venta-agencia";
import { esEntornoDePruebas } from "./entorno";
import type { crearClienteAdmin } from "./supabase/admin";
import { registrarError } from "./registro";
import { urlBase } from "./url";

/**
 * AVISAR A UNA AGENCIA POR CORREO
 * ================================
 * Encola el correo en la MISMA bandeja `avisos` que usa el equipo (con reintentos
 * y auditoría), pero con tipo `agencia_*` y como destinatario el correo de la
 * cuenta de ESA agencia. Nunca falla hacia quien llama: un aviso perdido no puede
 * romper que el cliente complete su formulario o que se publique una invitación.
 */
export async function avisarALaAgencia(
  admin: SupabaseClient,
  agenciaId: string,
  tipo: TipoAvisoAgencia,
  ctx: { cliente?: string; detalle?: string; seccion?: string }
): Promise<void> {
  try {
    // Sin envío configurado no se encola nada: una cola que nadie vacía solo acumula basura.
    if (!configuracionEnvio()) return;

    const { data: cuenta } = await admin
      .from("cuentas_agencia")
      .select("email, estado, avisos")
      .eq("agencia_id", agenciaId)
      .maybeSingle();
    const { data: agencia } = await admin.from("agencias").select("nombre, activa").eq("id", agenciaId).maybeSingle();
    if (!agencia || agencia.activa !== true) return;

    const decision = decidirAvisoAgencia({
      cuenta: cuenta as { email: string; estado: string; avisos: unknown } | null,
      tipo,
      ctx: { agencia: agencia.nombre as string, cliente: ctx.cliente, detalle: ctx.detalle, seccion: ctx.seccion, urlBase: urlBase() },
      envioConfigurado: true,
      esPruebas: esEntornoDePruebas(),
    });
    if (!decision) return;

    const { error } = await admin.from("avisos").insert({
      tipo: `agencia_${tipo}`,
      canal: "email",
      destinatario: decision.destinatario,
      referencia_tipo: "agencia",
      referencia_id: agenciaId,
      asunto: decision.asunto,
      cuerpo_html: decision.cuerpo_html,
    });
    if (error) {
      registrarError("avisos-agencia", error, { tipo, paso: "encolar" });
      return;
    }
    procesarAvisosPendientes(admin, 5).catch((e) => registrarError("avisos-agencia", e, { tipo, paso: "intento inmediato" }));
  } catch (e) {
    registrarError("avisos-agencia", e, { tipo, paso: "avisar" });
  }
}

/** Aviso al equipo; si falla, la operación de la agencia NO se cae. */
export async function avisarAgencia(
  admin: ReturnType<typeof crearClienteAdmin>,
  tipo: "agencia_activada" | "agencia_pide_cupos",
  agenciaId: string,
  detalle: string
) {
  try {
    const { data: ag } = await admin.from("agencias").select("nombre").eq("id", agenciaId).maybeSingle();
    await encolarAvisoEquipo(
      admin, tipo,
      { nombre: (ag?.nombre as string | undefined) ?? "Una agencia", detalle, rutaPanel: `/panel/agencias/${agenciaId}`, urlBase: urlBase() },
      { tipo: "agencia", id: agenciaId }
    );
  } catch (e) {
    registrarError("avisos", e, { tipo, paso: "aviso agencia" });
  }
}
