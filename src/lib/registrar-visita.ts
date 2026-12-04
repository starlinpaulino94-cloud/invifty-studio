import type { SupabaseClient } from "@supabase/supabase-js";
import { secretoCron } from "./entorno";
import { registrarError } from "./registro";
import { diaUtc, huellaDeEspacio, type EventoEspacio } from "./visitas-espacio";
import type { PrimerContacto } from "./primer-contacto";

/**
 * Anota un evento del espacio de plantillas (vista o elección).
 *
 * NUNCA lanza ni devuelve error: contar visitas no puede romper la página ni
 * la elección de un cliente. Si la tabla aún no está migrada o la base falla,
 * se anota en el log y se sigue. Un dispositivo cuenta una vez por día, tipo
 * de evento y plantilla (índice único): repetir no suma, y no es un error.
 */
export async function registrarEventoEspacio(
  admin: SupabaseClient,
  e: {
    evento: EventoEspacio;
    plantilla: string | null;
    tipoEvento: string | null;
    contacto: PrimerContacto;
    ip: string;
    navegador: string;
    ahora?: Date;
  }
): Promise<void> {
  try {
    const ahora = e.ahora ?? new Date();
    const dia = diaUtc(ahora);
    // La sal es un secreto del servidor: sin ella no se puede recorrer el espacio de IPs.
    const sal = secretoCron() ?? "invifty-studio";
    const { error } = await admin.from("visitas_espacio").insert({
      evento: e.evento,
      canal: e.contacto.canal.canal,
      agencia_id: e.contacto.canal.agenciaId,
      utm: e.contacto.canal.utm,
      plantilla: e.plantilla,
      tipo_evento: e.tipoEvento,
      huella: huellaDeEspacio(sal, dia, e.ip, e.navegador),
      dia,
      creado_en: ahora.toISOString(),
    });
    if (error && error.code !== "23505") {
      registrarError("visitas-espacio", error, { codigo: error.code, evento: e.evento });
    }
  } catch (err) {
    registrarError("visitas-espacio", err, { evento: e.evento });
  }
}
