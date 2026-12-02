import { NextRequest, NextResponse } from "next/server";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { limitarCompartido, ipDePeticion } from "@/lib/limite";
import { guardarError } from "@/lib/errores-servidor";
import { esMismoOrigen, esRuidoConocido, familiaDeNavegador, limpiarMensaje } from "@/lib/errores";

/**
 * EL REPORTE DE ERRORES DEL NAVEGADOR — POST /api/errores
 * ========================================================
 * Un error en el teléfono de un invitado, o en el editor del panel, no
 * dejaba rastro en ningún sitio. La página lo manda aquí y entra al monitor
 * (/panel/errores).
 *
 * Es una ruta PÚBLICA (los invitados no tienen cuenta), así que se defiende:
 *  · solo acepta peticiones de una página nuestra (mismo origen);
 *  · tiene freno por IP, compartido entre instancias;
 *  · limita el tamaño y los campos, y descarta el ruido conocido
 *    (extensiones, teléfonos sin señal);
 *  · el monitor limita cuántos errores NUEVOS acepta por hora, así que un
 *    script no puede llenar la tabla inventando mensajes;
 *  · de lo recibido no se guarda nada que identifique a alguien: la ruta se
 *    reduce a su forma genérica y el mensaje se limpia (lib/errores.ts).
 *
 * Responde siempre 204 sin cuerpo: ni confirma ni explica nada a quien
 * pruebe a atacarla.
 */

const FRENO = { max: 20, ventanaS: 10 * 60 };
const MAXIMO_BYTES = 6000;

const vacia = () => new NextResponse(null, { status: 204 });

export async function POST(req: NextRequest) {
  if (!esMismoOrigen(req.headers.get("origin"), req.headers.get("host"))) return vacia();

  const texto = await req.text().catch(() => "");
  if (!texto || texto.length > MAXIMO_BYTES) return vacia();

  let cuerpo: Record<string, unknown>;
  try {
    const dato = JSON.parse(texto);
    if (!dato || typeof dato !== "object" || Array.isArray(dato)) return vacia();
    cuerpo = dato as Record<string, unknown>;
  } catch {
    return vacia();
  }

  const mensaje = limpiarMensaje(cuerpo.mensaje);
  const archivo = typeof cuerpo.archivo === "string" ? cuerpo.archivo.slice(0, 200) : undefined;
  if (esRuidoConocido(mensaje, archivo)) return vacia();

  const admin = crearClienteAdmin();
  const veredicto = await limitarCompartido(admin, `errores:${ipDePeticion(req.headers)}`, FRENO);
  if (!veredicto.ok) return vacia();

  await guardarError(
    {
      origen: "navegador",
      ambito: "navegador",
      ruta: typeof cuerpo.ruta === "string" ? cuerpo.ruta.slice(0, 300) : "",
      mensaje,
      detalle: typeof cuerpo.pila === "string" ? cuerpo.pila.slice(0, 2000) : undefined,
      navegador: familiaDeNavegador(req.headers.get("user-agent")),
    },
    admin
  );
  return vacia();
}
