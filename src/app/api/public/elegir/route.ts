import { NextRequest, NextResponse } from "next/server";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { PLANTILLAS } from "@/config/plantillas";
import { validarEleccion, tipoDePlantillaElegida, notaDeEleccion, PLAN_AL_ELEGIR } from "@/lib/agencias";
import { snapshotDeContrato } from "@/lib/capacidades";
import { TIPOS_EVENTO } from "@/lib/planes";
import { encolarAvisoEquipo } from "@/lib/avisos";
import { limitarCompartido, ipDePeticion } from "@/lib/limite";
import { registrarError } from "@/lib/registro";
import { urlBase } from "@/lib/url";

/**
 * POST /api/public/elegir — el cliente eligió una plantilla
 * ==========================================================
 * Lo que pasa cuando, en el espacio de plantillas que una agencia le
 * compartió, el cliente pulsa «Elegir esta plantilla» y deja su nombre y su
 * WhatsApp: se crea su ficha, su pedido (con la plantilla elegida y la
 * agencia de la que vino) y su formulario, se le avisa al equipo y se le
 * devuelve el enlace del formulario para que lo llene ahora mismo.
 *
 * Es pública sin sesión A PROPÓSITO, así que se defiende sola:
 *  - validación estricta (lib/agencias.ts, probada aparte);
 *  - honeypot: el campo «web» es invisible; si viene lleno es un bot, y se
 *    le dice «ok» sin crear nada para que no aprenda;
 *  - idempotencia: el doble clic trae la misma clave y no duplica el pedido;
 *  - freno por IP;
 *  - la plantilla se comprueba contra el servidor: una HTML solo se acepta si
 *    el equipo la aprobó para el catálogo público.
 *
 * Las respuestas de error son genéricas hacia fuera; el detalle va al log.
 */

/** Una oficina de agencia puede enseñar plantillas a varias personas desde la misma IP; un bucle, no. */
const FRENO = { max: 12, ventanaS: 10 * 60 };

const ERROR_GENERICO = "No se pudo continuar. Inténtalo de nuevo en un momento.";

type Admin = ReturnType<typeof crearClienteAdmin>;

async function tokenDelPedido(admin: Admin, pedidoId: string): Promise<string | null> {
  const { data } = await admin.from("formularios").select("token").eq("pedido_id", pedidoId).maybeSingle();
  return (data?.token as string | undefined) ?? null;
}

export async function POST(req: NextRequest) {
  const admin = crearClienteAdmin();

  const freno = await limitarCompartido(admin, `elegir:${ipDePeticion(req.headers)}`, FRENO);
  if (!freno.ok) {
    return NextResponse.json(
      { error: "Demasiados intentos seguidos. Espera un momento." },
      { status: 429, headers: { "Retry-After": String(freno.esperaS) } }
    );
  }

  const body = await req.json().catch(() => null);

  // Honeypot: un humano no ve el campo; un bot que rellena todo se delata.
  if (body && typeof body === "object" && (body as Record<string, unknown>).web) {
    return NextResponse.json({ ok: true, formulario: "/" });
  }

  const resultado = validarEleccion(body);
  if (!resultado.ok) return NextResponse.json({ error: resultado.error }, { status: 400 });
  const e = resultado.eleccion;

  try {
    // Doble clic o reintento: el pedido ya existe, se le devuelve el mismo enlace.
    const { data: previo } = await admin
      .from("pedidos")
      .select("id")
      .eq("clave_eleccion", e.clave)
      .maybeSingle();
    if (previo) {
      const token = await tokenDelPedido(admin, previo.id as string);
      if (token) return NextResponse.json({ ok: true, formulario: `/f/${token}` });
    }

    // La plantilla: su nombre, y si es HTML, que el equipo la haya aprobado.
    let nombrePlantilla: string;
    if (tipoDePlantillaElegida(e.plantilla) === "sistema") {
      nombrePlantilla = PLANTILLAS.find((p) => p.id === e.plantilla)?.nombre ?? e.plantilla;
    } else {
      const { data: html } = await admin
        .from("plantillas_html")
        .select("nombre, demo_publica")
        .eq("id", e.plantilla)
        .maybeSingle();
      if (!html || html.demo_publica !== true) {
        return NextResponse.json({ error: "Esa plantilla ya no está disponible." }, { status: 404 });
      }
      nombrePlantilla = html.nombre as string;
    }

    // La agencia: si el código no existe o está desactivada, el cliente entra igual, sin agencia.
    let agenciaId: string | null = null;
    let agenciaNombre: string | null = null;
    if (e.agencia) {
      const { data: ag } = await admin
        .from("agencias")
        .select("id, nombre")
        .eq("codigo", e.agencia)
        .eq("activa", true)
        .maybeSingle();
      if (ag) {
        agenciaId = ag.id as string;
        agenciaNombre = ag.nombre as string;
      }
    }

    // Cliente: un WhatsApp = una persona. Si el número ya tiene ficha, el pedido se suma a ella.
    let clienteId: string;
    const { data: existente } = await admin.from("clientes").select("id").eq("telefono", e.telefono).maybeSingle();
    if (existente) {
      clienteId = existente.id as string;
    } else {
      const { data: nuevo, error } = await admin
        .from("clientes")
        .insert({
          nombre: e.nombre,
          telefono: e.telefono,
          como_nos_conocio: agenciaNombre ? `Agencia: ${agenciaNombre}` : "Espacio de plantillas",
        })
        .select("id")
        .single();
      if (error || !nuevo) throw new Error(`cliente: ${error?.message ?? "sin respuesta"}`);
      clienteId = nuevo.id as string;
    }

    const { data: pedido, error: errorPedido } = await admin
      .from("pedidos")
      .insert({
        cliente_id: clienteId,
        tipo_evento: e.tipoEvento,
        plan: PLAN_AL_ELEGIR,
        extras: [],
        fecha_evento: null,
        precio: 0,
        notas: notaDeEleccion({ plantilla: e.plantilla, nombrePlantilla, agencia: agenciaNombre }),
        estado: "nuevo",
        origen: "catalogo",
        agencia_id: agenciaId,
        plantilla_elegida: e.plantilla,
        clave_eleccion: e.clave,
        capacidades_contratadas: snapshotDeContrato(PLAN_AL_ELEGIR, new Date()),
      })
      .select("id")
      .single();

    if (errorPedido || !pedido) {
      // Clave repetida a la vez desde dos pestañas: el otro intento ya lo creó.
      if (errorPedido?.code === "23505") {
        const { data: ganador } = await admin.from("pedidos").select("id").eq("clave_eleccion", e.clave).maybeSingle();
        const token = ganador ? await tokenDelPedido(admin, ganador.id as string) : null;
        if (token) return NextResponse.json({ ok: true, formulario: `/f/${token}` });
      }
      throw new Error(`pedido: ${errorPedido?.message ?? "sin respuesta"} (${errorPedido?.code ?? "?"})`);
    }

    const token = crypto.randomUUID().replace(/-/g, "");
    const { error: errorForm } = await admin.from("formularios").insert({ pedido_id: pedido.id, token });
    if (errorForm) throw new Error(`formulario: ${errorForm.message}`);

    // Aviso al equipo: queda en la campana del panel y, si el correo está activo, por email.
    await encolarAvisoEquipo(
      admin,
      "plantilla_elegida",
      {
        nombre: e.nombre,
        detalle: [TIPOS_EVENTO[e.tipoEvento], nombrePlantilla, agenciaNombre ? `agencia ${agenciaNombre}` : null]
          .filter(Boolean)
          .join(" · "),
        rutaPanel: `/panel/pedidos/${pedido.id}`,
        urlBase: urlBase(),
      },
      { tipo: "pedido", id: pedido.id as string }
    );

    return NextResponse.json({ ok: true, formulario: `/f/${token}` }, { status: 201 });
  } catch (err) {
    registrarError("elegir-plantilla", err, { plantilla: e.plantilla, agencia: e.agencia ?? "" });
    return NextResponse.json({ error: ERROR_GENERICO }, { status: 500 });
  }
}
