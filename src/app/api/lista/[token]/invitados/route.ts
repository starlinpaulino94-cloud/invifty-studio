import { NextRequest, NextResponse } from "next/server";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { limitar } from "@/lib/limite";
import { normalizarNombre } from "@/lib/nombres";
import { leerInvitadosPegados, validarCambiosDeInvitado, MAX_INVITADOS } from "@/lib/invitados";
import { registrarError } from "@/lib/registro";

/**
 * LA LISTA DE INVITADOS DEL ANFITRIÓN
 * ====================================
 * La usa el panel /lista/<token>. Autenticada por ese token secreto y nada
 * más: el anfitrión no tiene cuenta en el sistema, igual que el cliente que
 * rellena el formulario en /f/<token>.
 *
 * El anfitrión NUNCA habla con Supabase directamente: pasa por aquí, y aquí
 * se usa la clave de servicio. Por eso cada ruta comprueba el token por su
 * cuenta antes de tocar nada.
 */

/** Pegar una lista entera es una petición, no mil. Con esto sobra. */
const FRENO = { max: 60, ventanaMs: 10 * 60 * 1000 };

/** Devuelve la invitación dueña de ese token, o null. */
async function invitacionDelToken(token: string) {
  const supabase = crearClienteAdmin();
  const { data } = await supabase
    .from("invitaciones")
    .select("id")
    .eq("token_lista", token)
    .maybeSingle();
  return data;
}

/* ---------- Añadir nombres ---------- */

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;

  const freno = limitar(`lista:${token}`, FRENO);
  if (!freno.ok) {
    return NextResponse.json(
      { error: "Demasiados cambios seguidos. Espera un momento." },
      { status: 429, headers: { "Retry-After": String(freno.esperaS) } }
    );
  }

  const invitacion = await invitacionDelToken(token);
  if (!invitacion) {
    return NextResponse.json({ error: "Lista no encontrada" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body.texto !== "string") {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }

  // «Familia Pérez x4», «Juan (3)» o «María +2» dicen cuántas personas representa cada fila.
  const nombres = leerInvitadosPegados(body.texto, MAX_INVITADOS);
  if (nombres.length === 0) {
    return NextResponse.json({ error: "No se leyó ningún nombre." }, { status: 400 });
  }

  const supabase = crearClienteAdmin();

  const { count } = await supabase
    .from("invitados")
    .select("id", { count: "exact", head: true })
    .eq("invitacion_id", invitacion.id);

  if ((count ?? 0) + nombres.length > MAX_INVITADOS) {
    return NextResponse.json(
      { error: `La lista no puede pasar de ${MAX_INVITADOS} invitados.` },
      { status: 409 }
    );
  }

  // `ignoreDuplicates` para que pegar la lista dos veces no dé error ni
  // duplique: el índice único (invitacion_id, nombre_normalizado) manda.
  const filas = nombres.map(({ nombre, personas }) => ({
    invitacion_id: invitacion.id,
    nombre,
    nombre_normalizado: normalizarNombre(nombre),
    personas,
  }));
  let { error } = await supabase
    .from("invitados")
    .upsert(filas, { onConflict: "invitacion_id,nombre_normalizado", ignoreDuplicates: true });
  // Migración de invitados y mesas (20261217090000) sin correr: se guarda sin «personas» en vez de fallar.
  if (error?.code === "42703" || error?.code === "PGRST204") {
    ({ error } = await supabase.from("invitados").upsert(
      filas.map(({ personas: _personas, ...resto }) => resto),
      { onConflict: "invitacion_id,nombre_normalizado", ignoreDuplicates: true }
    ));
  }

  if (error) {
    registrarError("lista-invitados", error, { codigo: error.code, paso: "guardar" });
    return NextResponse.json({ error: "No se pudo guardar la lista." }, { status: 500 });
  }

  return NextResponse.json({ ok: true, anadidos: nombres.length });
}

/* ---------- Editar un invitado (datos y mesa) ---------- */

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;

  const freno = limitar(`lista:${token}`, FRENO);
  if (!freno.ok) {
    return NextResponse.json(
      { error: "Demasiados cambios seguidos. Espera un momento." },
      { status: 429, headers: { "Retry-After": String(freno.esperaS) } }
    );
  }

  const invitacion = await invitacionDelToken(token);
  if (!invitacion) {
    return NextResponse.json({ error: "Lista no encontrada" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || typeof body.id !== "string") {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }

  const supabase = crearClienteAdmin();
  const cambios: Record<string, unknown> = {};

  // Los datos del invitado (solo lo que viene).
  const { id: _id, mesaId, ...datos } = body as Record<string, unknown>;
  if (Object.keys(datos).length > 0) {
    const v = validarCambiosDeInvitado(datos);
    if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
    Object.assign(cambios, v.cambios);
  }

  // Su mesa (o quitarlo de la mesa). La mesa tiene que ser de ESTA invitación.
  if (mesaId !== undefined) {
    const destino = typeof mesaId === "string" && mesaId ? mesaId : null;
    if (destino) {
      const { data: mesa } = await supabase.from("mesas").select("id").eq("id", destino).eq("invitacion_id", invitacion.id).maybeSingle();
      if (!mesa) return NextResponse.json({ error: "Esa mesa no existe." }, { status: 404 });
    }
    cambios.mesa_id = destino;
  }
  if (Object.keys(cambios).length === 0) return NextResponse.json({ error: "No hay nada que cambiar." }, { status: 400 });

  // El filtro por invitacion_id no sobra: un id ajeno no se toca ni con un token válido.
  const { data: filas, error } = await supabase
    .from("invitados")
    .update(cambios)
    .eq("id", body.id)
    .eq("invitacion_id", invitacion.id)
    .select("id");
  if (error) {
    if (error.code === "23505") return NextResponse.json({ error: "Ya tienes a alguien con ese nombre en la lista." }, { status: 409 });
    registrarError("lista-invitados", error, { codigo: error.code, paso: "editar" });
    return NextResponse.json({ error: "No se pudo guardar. ¿Ya corriste la migración de invitados y mesas?" }, { status: 500 });
  }
  if (!filas?.length) return NextResponse.json({ error: "Ese invitado no existe." }, { status: 404 });
  return NextResponse.json({ ok: true });
}

/* ---------- Quitar un nombre ---------- */

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;

  const freno = limitar(`lista:${token}`, FRENO);
  if (!freno.ok) {
    return NextResponse.json(
      { error: "Demasiados cambios seguidos. Espera un momento." },
      { status: 429, headers: { "Retry-After": String(freno.esperaS) } }
    );
  }

  const invitacion = await invitacionDelToken(token);
  if (!invitacion) {
    return NextResponse.json({ error: "Lista no encontrada" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body.id !== "string") {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }

  const supabase = crearClienteAdmin();
  // El filtro por invitacion_id no sobra: sin él, quien tuviera un token
  // válido podría borrar invitados de OTRA boda pasando su id.
  const { error } = await supabase
    .from("invitados")
    .delete()
    .eq("id", body.id)
    .eq("invitacion_id", invitacion.id);

  if (error) {
    registrarError("lista-invitados", error, { codigo: error.code, paso: "quitar" });
    return NextResponse.json({ error: "No se pudo quitar el nombre." }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
