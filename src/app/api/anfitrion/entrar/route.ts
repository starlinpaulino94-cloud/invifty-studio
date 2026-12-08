import { NextRequest, NextResponse } from "next/server";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { ipDePeticion, limitarCompartido } from "@/lib/limite";
import { entrarConPin } from "@/lib/acceso-anfitrion-servidor";
import { registrarError } from "@/lib/registro";

/**
 * POST /api/anfitrion/entrar → usuario + PIN → la dirección del panel de confirmaciones.
 *
 * Cualquier fallo contesta lo mismo (usuario inexistente, PIN equivocado, acceso bloqueado):
 * ver `entrarConPin`. Detrás hay dos frenos: por conexión (aquí) y por usuario (en la base,
 * que cuenta el intento antes de comparar y bloquea con esperas cada vez más largas).
 */
const FALLO = "Usuario o PIN incorrecto. Tras 5 intentos fallidos el acceso se bloquea un rato: si te pasó, espera e inténtalo de nuevo.";

export async function POST(req: NextRequest) {
  const admin = crearClienteAdmin();

  const freno = await limitarCompartido(admin, `anfitrion:${ipDePeticion(req.headers)}`, { max: 15, ventanaS: 10 * 60 });
  if (!freno.ok) {
    return NextResponse.json(
      { error: "Demasiados intentos desde esta conexión. Espera unos minutos." },
      { status: 429, headers: { "Retry-After": String(freno.esperaS) } }
    );
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: FALLO }, { status: 401 });

  try {
    const r = await entrarConPin(admin, String(body.usuario ?? ""), String(body.pin ?? ""));
    if (!r.ok) return NextResponse.json({ error: FALLO }, { status: 401 });
    if (!r.token) {
      return NextResponse.json(
        { error: "Tu acceso está bien, pero tu invitación todavía no está lista. Te avisaremos por WhatsApp cuando lo esté." },
        { status: 409 }
      );
    }
    return NextResponse.json({ ok: true, ruta: `/lista/${r.token}` }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    registrarError("anfitrion-entrar", e);
    return NextResponse.json({ error: "No pudimos revisar tu acceso ahora. Inténtalo de nuevo en un momento." }, { status: 500 });
  }
}
