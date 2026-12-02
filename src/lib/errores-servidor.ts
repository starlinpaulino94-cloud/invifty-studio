import type { SupabaseClient } from "@supabase/supabase-js";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { encolarAvisoEquipo } from "@/lib/avisos";
import {
  MAX_AVISOS_POR_HORA, debeAvisar, huellaDeError, limpiarMensaje, limpiarPila, limpiarTexto, rutaGenerica,
} from "@/lib/errores";
import { urlBase } from "@/lib/url";

/**
 * GUARDAR UN ERROR Y DECIDIR SI HAY QUE AVISAR
 * =============================================
 * Lo llaman `registrarError` (los errores del servidor) y la ruta
 * /api/public/errores (los del navegador). Nunca lanza y nunca llama a
 * `registrarError`: un fallo del monitor no puede tumbar lo que monitorea,
 * ni caer en un bucle registrándose a sí mismo.
 *
 * Sin la clave de servidor (pruebas, desarrollo sin .env) no hace nada.
 */

export interface ErrorParaGuardar {
  origen: "servidor" | "navegador";
  /** rsvp, cron, avisos… o «navegador». */
  ambito: string;
  /** Ruta de la página (se guarda en su forma genérica). */
  ruta?: string;
  mensaje: string;
  /** Pila o contexto técnico. */
  detalle?: string;
  /** Familia del navegador, si viene del navegador. */
  navegador?: string;
}

interface FilaRegistrada {
  id: string;
  veces: number;
  avisado_en: string | null;
  avisado_veces: number;
  reabierto: boolean;
  es_nuevo: boolean;
}

export async function guardarError(e: ErrorParaGuardar, admin?: SupabaseClient): Promise<void> {
  try {
    const cliente = admin ?? crearClienteAdmin();
    const ruta = e.ruta ? rutaGenerica(e.ruta) : "";
    const mensaje = limpiarMensaje(e.mensaje);
    if (!mensaje) return;
    const ambito = limpiarTexto(e.ambito, 40) || "desconocido";
    const huella = huellaDeError({ origen: e.origen, ambito, ruta, mensaje });

    const { data, error } = await cliente.rpc("registrar_error_app", {
      p_huella: huella,
      p_origen: e.origen,
      p_ambito: ambito,
      p_ruta: ruta,
      p_mensaje: mensaje,
      p_detalle: e.detalle ? limpiarPila(e.detalle) || limpiarTexto(e.detalle, 800) : null,
      p_navegador: e.navegador ? limpiarTexto(e.navegador, 40) : null,
    });
    // Tabla sin migrar o base caída: se calla (el error ya salió por el log).
    if (error) return;
    const fila = (Array.isArray(data) ? data[0] : data) as FilaRegistrada | null | undefined;
    if (!fila) return; // descartado por el tope de errores nuevos del navegador

    const merece =
      fila.es_nuevo ||
      fila.reabierto ||
      debeAvisar({ veces: fila.veces, avisadoEn: fila.avisado_en, avisadoVeces: fila.avisado_veces, resueltoEn: null });
    if (!merece) return;

    // El tope de correos por hora, para que un error en cascada no inunde el correo.
    const haceUnaHora = new Date(Date.now() - 3_600_000).toISOString();
    const { count } = await cliente
      .from("errores_app")
      .select("id", { count: "exact", head: true })
      .gt("avisado_en", haceUnaHora);
    if ((count ?? 0) >= MAX_AVISOS_POR_HORA) return;

    // Quedarse con el derecho a avisar, de forma atómica: si dos instancias
    // ven el mismo error a la vez, solo una manda el correo.
    let reclamar = cliente
      .from("errores_app")
      .update({ avisado_en: new Date().toISOString(), avisado_veces: fila.veces })
      .eq("id", fila.id);
    reclamar = fila.avisado_en ? reclamar.eq("avisado_en", fila.avisado_en) : reclamar.is("avisado_en", null);
    const { data: reclamada } = await reclamar.select("id");
    if (!reclamada?.length) return;

    await encolarAvisoEquipo(
      cliente,
      "error_nuevo",
      {
        nombre: e.origen === "navegador" ? "el navegador" : ambito,
        detalle: fila.veces > 1 ? `${mensaje} — ya van ${fila.veces} veces` : mensaje,
        rutaPanel: "/panel/errores",
        urlBase: urlBase(),
      },
      { tipo: "error", id: fila.id }
    );
  } catch {
    // Nada: el monitor jamás rompe lo que monitorea.
  }
}

/** El error del servidor tal como lo recibe `registrarError`. */
export function errorDeServidor(ambito: string, error: unknown, contexto?: Record<string, string | number | undefined>): ErrorParaGuardar {
  const mensaje = error instanceof Error ? `${error.name}: ${error.message}` : String(error ?? "desconocido");
  const extras = contexto
    ? Object.entries(contexto)
        .filter(([, v]) => v !== undefined && v !== "")
        .map(([k, v]) => `${k}=${v}`)
        .join(" ")
    : "";
  return {
    origen: "servidor",
    ambito,
    mensaje,
    // El contexto va al detalle, no al mensaje: así «mismo fallo, otro pedido» se agrupa.
    detalle: [extras, error instanceof Error ? error.stack : ""].filter(Boolean).join("\n"),
  };
}
