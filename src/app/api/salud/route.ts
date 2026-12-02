import { NextResponse } from "next/server";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { saludDelRepaso } from "@/lib/errores";
import { esEntornoDePruebas } from "@/lib/entorno";

/**
 * LA SALUD DEL SISTEMA — GET /api/salud
 * ======================================
 * Para que un vigilante externo (UptimeRobot, Better Stack, el que prefieras;
 * hay gratuitos) pregunte cada pocos minutos «¿está vivo Studio?» y te avise
 * al celular si no. Es lo único que se entera de una caída TOTAL: si Vercel o
 * Supabase se caen, el propio sistema no puede avisarte de nada.
 *
 *  · 200  todo bien (la base responde).
 *  · 503  la base no responde.
 *
 * No lleva datos de nadie ni secretos: la versión es el inicio del commit
 * desplegado, y el estado del repaso diario es una palabra. Pública a
 * propósito (un vigilante externo no tiene sesión).
 */

export const dynamic = "force-dynamic";

export async function GET() {
  const cabeceras = { "Cache-Control": "no-store" };
  const version = (process.env.VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7) || "local";

  try {
    const admin = crearClienteAdmin();
    const { error } = await admin.from("clientes").select("id", { head: true, count: "exact" }).limit(1);
    if (error) throw new Error("base");

    // El repaso diario: si no hay tabla de latidos todavía, simplemente no se dice nada.
    let repaso: string = "sin_datos";
    const { data } = await admin.from("latidos").select("ultimo").eq("nombre", "vencimientos").maybeSingle();
    repaso = saludDelRepaso((data as { ultimo?: string } | null)?.ultimo);

    return NextResponse.json({ ok: true, base: "ok", repaso, version, entorno: esEntornoDePruebas() ? "pruebas" : "produccion" }, { headers: cabeceras });
  } catch {
    return NextResponse.json({ ok: false, base: "caida", version }, { status: 503, headers: cabeceras });
  }
}
