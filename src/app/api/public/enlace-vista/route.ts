import { NextRequest, NextResponse } from "next/server";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { haySesion } from "@/lib/sesion";
import { limitar, ipDePeticion } from "@/lib/limite";
import { esRastreador } from "@/lib/visitas-espacio";
import { esTokenDeEnlace } from "@/lib/enlaces-plantilla";
import { registrarError } from "@/lib/registro";

/**
 * POST /api/public/enlace-vista — alguien abrió un enlace privado de plantilla
 * =============================================================================
 * Igual que /api/public/vista: lo llama el NAVEGADOR al abrir la página, no el
 * render, para que los rastreadores y las vistas previas de WhatsApp (que piden
 * el HTML pero no ejecutan JavaScript) no cuenten como aperturas. Tampoco
 * cuenta el equipo con la sesión iniciada (revisando el enlace).
 *
 * Responde siempre {ok:true}: contar nunca estropea la página. Lo que suma lo
 * decide la base (`registrar_vista_enlace`, solo ejecutable por el servidor).
 */

const FRENO = { max: 120, ventanaMs: 10 * 60 * 1000 };
const OK = () => NextResponse.json({ ok: true });

export async function POST(req: NextRequest) {
  try {
    const navegador = req.headers.get("user-agent");
    if (esRastreador(navegador)) return OK();

    const ip = ipDePeticion(req.headers);
    if (!limitar(`enlace-vista:${ip}`, FRENO).ok) return OK();

    const body = (await req.json().catch(() => null)) as { token?: unknown } | null;
    if (!body || !esTokenDeEnlace(body.token)) return OK();

    if (await haySesion().catch(() => false)) return OK();

    const { error } = await crearClienteAdmin().rpc("registrar_vista_enlace", { p_token: body.token });
    if (error) registrarError("enlace-vista", error, {});
  } catch (err) {
    registrarError("enlace-vista", err, {});
  }
  return OK();
}
