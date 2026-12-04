import { NextRequest, NextResponse } from "next/server";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { haySesion } from "@/lib/sesion";
import { limitar, ipDePeticion } from "@/lib/limite";
import { codigoDeEnlace } from "@/lib/agencias";
import { COOKIE_PRIMER_CONTACTO } from "@/lib/canales";
import { esRastreador, validarVista } from "@/lib/visitas-espacio";
import { resolverPrimerContacto } from "@/lib/primer-contacto";
import { registrarEventoEspacio } from "@/lib/registrar-visita";
import { registrarError } from "@/lib/registro";

/**
 * POST /api/public/vista — alguien abrió una página del espacio de plantillas
 * ============================================================================
 * Se llama desde el NAVEGADOR al abrir /modelos o una plantilla, no al
 * renderizar la página: así los rastreadores y las vistas previas de enlaces
 * (WhatsApp, Facebook…) —que piden el HTML pero no ejecutan JavaScript— no
 * inflan las visitas. Aun así se filtran por navegador, y no cuenta nadie del
 * equipo con la sesión iniciada.
 *
 * Responde siempre {ok:true}: contar no puede estropear la página. El freno es
 * generoso a propósito (una oficina de agencia enseña plantillas desde una
 * sola IP) y por encima de él el índice único de la tabla impide que un mismo
 * dispositivo sume más de una vez por día y plantilla.
 */

const FRENO = { max: 300, ventanaMs: 10 * 60 * 1000 };
const OK = () => NextResponse.json({ ok: true });

export async function POST(req: NextRequest) {
  try {
    const navegador = req.headers.get("user-agent");
    if (esRastreador(navegador)) return OK();

    const ip = ipDePeticion(req.headers);
    if (!limitar(`vista:${ip}`, FRENO).ok) return OK();

    const body = await req.json().catch(() => null);
    const v = validarVista(body, codigoDeEnlace);
    if (!v.ok) return OK();

    // El equipo mirando el espacio no es una visita.
    if (await haySesion().catch(() => false)) return OK();

    const admin = crearClienteAdmin();
    const contacto = await resolverPrimerContacto(admin, {
      cookie: req.cookies.get(COOKIE_PRIMER_CONTACTO)?.value,
      agencia: v.vista.agencia,
      utm: {},
      ahoraMs: Date.now(),
    });

    await registrarEventoEspacio(admin, {
      evento: v.vista.evento,
      plantilla: v.vista.plantilla,
      tipoEvento: v.vista.tipoEvento,
      contacto,
      ip,
      navegador: navegador ?? "",
    });
  } catch (err) {
    registrarError("vista-espacio", err, {});
  }
  return OK();
}
