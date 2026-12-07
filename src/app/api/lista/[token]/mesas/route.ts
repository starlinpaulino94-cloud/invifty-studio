import { NextRequest, NextResponse } from "next/server";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { limitar } from "@/lib/limite";
import { capacidadValida, nombreMesaValido, MAX_MESAS } from "@/lib/mesas";
import { siguienteNumeroDeMesa } from "@/lib/plano-de-mesas";

/**
 * LAS MESAS DEL ANFITRIÓN — /api/lista/<token>/mesas
 * ===================================================
 * Crear mesas, asignarles hogares (completos: las familias se sientan
 * juntas) y borrarlas. Autenticado por el token secreto de la lista, y
 * la pertenencia se exige en CADA escritura: una mesa o un hogar de
 * otra invitación no se toca ni sabiendo su id.
 */

const FRENO = { max: 120, ventanaMs: 10 * 60 * 1000 };

async function invitacionDelToken(token: string) {
  const supabase = crearClienteAdmin();
  const { data } = await supabase
    .from("invitaciones")
    .select("id")
    .eq("token_lista", token)
    .maybeSingle();
  return data;
}

function frenar(token: string) {
  const freno = limitar(`mesas:${token}`, FRENO);
  if (freno.ok) return null;
  return NextResponse.json(
    { error: "Demasiadas acciones seguidas. Espera un momento." },
    { status: 429, headers: { "Retry-After": String(freno.esperaS) } }
  );
}

/* ---------- Crear una mesa ---------- */

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const frenada = frenar(token);
  if (frenada) return frenada;

  const invitacion = await invitacionDelToken(token);
  if (!invitacion) return NextResponse.json({ error: "Lista no encontrada" }, { status: 404 });

  const body = await req.json().catch(() => null);
  const capacidad = Number(body?.capacidad ?? 10);
  if (!capacidadValida(capacidad)) {
    return NextResponse.json({ error: "La capacidad debe ser un número entre 1 y 100." }, { status: 400 });
  }
  // «Crear 10 mesas de 10»: varias de una vez, numeradas solas. O una sola, con nombre opcional.
  const cantidad = body?.cantidad === undefined ? 1 : Number(body.cantidad);
  if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > MAX_MESAS) {
    return NextResponse.json({ error: `Puedes crear de 1 a ${MAX_MESAS} mesas a la vez.` }, { status: 400 });
  }
  const nombrePedido = String(body?.nombre ?? "").trim().slice(0, 40);
  if (nombrePedido && !nombreMesaValido(nombrePedido)) {
    return NextResponse.json({ error: "El nombre de la mesa llega hasta 40 letras." }, { status: 400 });
  }

  const supabase = crearClienteAdmin();
  // Si aún no corrió la migración de invitados y mesas, «numero» no existe: se leen solo los ids.
  let existentes: { id: string; numero?: number | null }[] = [];
  let conNumero = true;
  const probe = await supabase.from("mesas").select("id, numero").eq("invitacion_id", invitacion.id);
  if (probe.error) {
    conNumero = false;
    const { data } = await supabase.from("mesas").select("id").eq("invitacion_id", invitacion.id);
    existentes = data ?? [];
  } else {
    existentes = probe.data ?? [];
  }
  if (existentes.length + cantidad > MAX_MESAS) {
    return NextResponse.json({ error: `El plano llegó al máximo de ${MAX_MESAS} mesas.` }, { status: 400 });
  }

  const usados = existentes.map((m) => m.numero ?? null);
  const filas = Array.from({ length: cantidad }, () => {
    const numero = siguienteNumeroDeMesa(usados);
    usados.push(numero);
    const fila: Record<string, unknown> = { invitacion_id: invitacion.id, nombre: cantidad === 1 && nombrePedido ? nombrePedido : `Mesa ${numero}`, capacidad };
    if (conNumero) fila.numero = numero;
    return fila;
  });
  const { data: creadas, error } = await supabase.from("mesas").insert(filas).select("id");
  if (error) return NextResponse.json({ error: "No se pudo crear la mesa." }, { status: 500 });

  return NextResponse.json({ ok: true, id: creadas?.[0]?.id, creadas: creadas?.length ?? 0 });
}

/* ---------- Editar una mesa o asignar un hogar ---------- */

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const frenada = frenar(token);
  if (frenada) return frenada;

  const invitacion = await invitacionDelToken(token);
  if (!invitacion) return NextResponse.json({ error: "Lista no encontrada" }, { status: 404 });

  const body = await req.json().catch(() => null);
  const supabase = crearClienteAdmin();

  // Asignar (o quitar) la mesa de un hogar. Si viene una mesa, tiene que
  // ser de ESTA invitación — sin eso, un id ajeno colaría un hogar en la
  // boda de otro.
  if (typeof body?.hogarId === "string") {
    const mesaId = typeof body?.mesaId === "string" && body.mesaId ? body.mesaId : null;
    if (mesaId) {
      const { data: mesa } = await supabase
        .from("mesas")
        .select("id")
        .eq("id", mesaId)
        .eq("invitacion_id", invitacion.id)
        .maybeSingle();
      if (!mesa) return NextResponse.json({ error: "Esa mesa no existe." }, { status: 404 });
    }
    const { data: filas, error } = await supabase
      .from("hogares")
      .update({ mesa_id: mesaId })
      .eq("id", body.hogarId)
      .eq("invitacion_id", invitacion.id)
      .select("id");
    if (error) return NextResponse.json({ error: "No se pudo asignar." }, { status: 500 });
    if (!filas?.length) return NextResponse.json({ error: "Ese hogar no existe." }, { status: 404 });
    return NextResponse.json({ ok: true });
  }

  // Sentar (o levantar de la mesa) a un invitado suelto. Uno que pertenece a un hogar se sienta con su hogar.
  if (typeof body?.invitadoId === "string") {
    const mesaId = typeof body?.mesaId === "string" && body.mesaId ? body.mesaId : null;
    if (mesaId) {
      const { data: mesa } = await supabase
        .from("mesas").select("id").eq("id", mesaId).eq("invitacion_id", invitacion.id).maybeSingle();
      if (!mesa) return NextResponse.json({ error: "Esa mesa no existe." }, { status: 404 });
    }
    const { data: filas, error } = await supabase
      .from("invitados")
      .update({ mesa_id: mesaId })
      .eq("id", body.invitadoId)
      .eq("invitacion_id", invitacion.id)
      .is("hogar_id", null)
      .select("id");
    if (error) return NextResponse.json({ error: "No se pudo sentar al invitado." }, { status: 500 });
    if (!filas?.length) return NextResponse.json({ error: "Ese invitado no existe o va con su hogar." }, { status: 404 });
    return NextResponse.json({ ok: true });
  }

  // Sentar a varios a la vez en una mesa (o levantarlos): {invitadoIds: [...], mesaId}.
  if (Array.isArray(body?.invitadoIds)) {
    const ids = (body.invitadoIds as unknown[]).filter((x): x is string => typeof x === "string").slice(0, 200);
    const mesaId = typeof body?.mesaId === "string" && body.mesaId ? body.mesaId : null;
    if (!ids.length) return NextResponse.json({ error: "Elige a quién sentar." }, { status: 400 });
    if (mesaId) {
      const { data: mesa } = await supabase
        .from("mesas").select("id").eq("id", mesaId).eq("invitacion_id", invitacion.id).maybeSingle();
      if (!mesa) return NextResponse.json({ error: "Esa mesa no existe." }, { status: 404 });
    }
    const { error } = await supabase
      .from("invitados").update({ mesa_id: mesaId }).in("id", ids).eq("invitacion_id", invitacion.id).is("hogar_id", null);
    if (error) return NextResponse.json({ error: "No se pudo sentar a los invitados." }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  // Renombrar o cambiar la capacidad o el número de una mesa.
  const mesaId = typeof body?.mesaId === "string" ? body.mesaId : null;
  if (!mesaId) return NextResponse.json({ error: "Falta qué cambiar." }, { status: 400 });
  const cambios: Record<string, unknown> = {};
  if (body?.nombre !== undefined) {
    const nombre = String(body.nombre).trim().slice(0, 40);
    if (!nombreMesaValido(nombre)) {
      return NextResponse.json({ error: "Ponle un nombre a la mesa." }, { status: 400 });
    }
    cambios.nombre = nombre;
  }
  if (body?.capacidad !== undefined) {
    const capacidad = Number(body.capacidad);
    if (!capacidadValida(capacidad)) {
      return NextResponse.json({ error: "La capacidad debe ser un número entre 1 y 100." }, { status: 400 });
    }
    cambios.capacidad = capacidad;
  }
  if (body?.numero !== undefined) {
    const numero = Number(body.numero);
    if (!Number.isInteger(numero) || numero < 1 || numero > 999) {
      return NextResponse.json({ error: "El número de mesa va de 1 a 999." }, { status: 400 });
    }
    cambios.numero = numero;
  }
  if (!Object.keys(cambios).length) {
    return NextResponse.json({ error: "Falta qué cambiar." }, { status: 400 });
  }

  const { data: filas, error } = await supabase
    .from("mesas")
    .update(cambios)
    .eq("id", mesaId)
    .eq("invitacion_id", invitacion.id)
    .select("id");
  if (error) {
    if (error.code === "23505") return NextResponse.json({ error: "Ya hay otra mesa con ese número." }, { status: 409 });
    return NextResponse.json({ error: "No se pudo guardar." }, { status: 500 });
  }
  if (!filas?.length) return NextResponse.json({ error: "Esa mesa no existe." }, { status: 404 });
  return NextResponse.json({ ok: true });
}

/* ---------- Borrar una mesa (sus hogares quedan sin mesa) ---------- */

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const frenada = frenar(token);
  if (frenada) return frenada;

  const invitacion = await invitacionDelToken(token);
  if (!invitacion) return NextResponse.json({ error: "Lista no encontrada" }, { status: 404 });

  const body = await req.json().catch(() => null);
  const mesaId = typeof body?.mesaId === "string" ? body.mesaId : null;
  if (!mesaId) return NextResponse.json({ error: "Falta la mesa." }, { status: 400 });

  const supabase = crearClienteAdmin();
  const { data: filas, error } = await supabase
    .from("mesas")
    .delete()
    .eq("id", mesaId)
    .eq("invitacion_id", invitacion.id)
    .select("id");
  if (error) return NextResponse.json({ error: "No se pudo eliminar." }, { status: 500 });
  if (!filas?.length) return NextResponse.json({ error: "Esa mesa no existe." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
