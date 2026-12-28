import { NextRequest, NextResponse } from "next/server";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { ipDePeticion, limitarCompartido } from "@/lib/limite";
import { guardarAcceso } from "@/lib/acceso-anfitrion-servidor";
import { registrarError } from "@/lib/registro";
import { correccionAbierta } from "@/lib/correccion-formulario";

/**
 * POST /api/formulario/[token]/acceso → el cliente crea (o cambia) su usuario y su PIN.
 *
 * El PIN viaja SOLO por aquí y se guarda como hash: no pasa por las respuestas del formulario
 * (que el equipo lee y que van a los respaldos). La credencial para llamar es el token del
 * formulario, como en el resto de la API del formulario; una vez completado, solo sigue
 * abierto mientras el cliente pueda corregirlo (lib/correccion-formulario.ts).
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const admin = crearClienteAdmin();

  // Quien prueba PIN uno tras otro por aquí no llega lejos: ni por formulario ni por conexión.
  for (const clave of [`acceso-form:${token}`, `acceso-ip:${ipDePeticion(req.headers)}`]) {
    const freno = await limitarCompartido(admin, clave, { max: 20, ventanaS: 10 * 60 });
    if (!freno.ok) {
      return NextResponse.json(
        { error: "Demasiados intentos seguidos. Espera un momento." },
        { status: 429, headers: { "Retry-After": String(freno.esperaS) } }
      );
    }
  }

  const { data: formulario } = await admin
    .from("formularios")
    .select("id, estado, pedido_id, pedidos(id, estado)")
    .eq("token", token)
    .maybeSingle();
  if (!formulario) return NextResponse.json({ error: "Formulario no encontrado" }, { status: 404 });
  const pedido = formulario.pedidos as unknown as { id: string; estado: string };
  if (formulario.estado === "completado" && !(await correccionAbierta(admin, pedido))) {
    return NextResponse.json({ error: "El formulario ya fue completado." }, { status: 409 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });

  try {
    const r = await guardarAcceso(admin, formulario.pedido_id as string, {
      usuario: String(body.usuario ?? ""),
      telefono: String(body.telefono ?? ""),
      pin: String(body.pin ?? ""),
    });
    if (!r.ok) {
      return NextResponse.json({ error: r.error, campo: r.campo }, { status: r.campo === "usuario" && r.error.startsWith("Ese usuario") ? 409 : 400 });
    }
    return NextResponse.json({ ok: true, usuario: r.usuario, telefono: r.telefono });
  } catch (e) {
    registrarError("acceso-formulario", e);
    return NextResponse.json({ error: "No pudimos guardar tu acceso. Inténtalo otra vez." }, { status: 500 });
  }
}
