import { NextRequest, NextResponse } from "next/server";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { PLANTILLAS } from "@/config/plantillas";
import { validarEleccion, tipoDePlantillaElegida, notaDeEleccion, PLAN_AL_ELEGIR } from "@/lib/agencias";
import { COOKIE_PRIMER_CONTACTO, canalDeEntrada, etiquetaDeCanal, limpiarUtm } from "@/lib/canales";
import { resolverPrimerContacto } from "@/lib/primer-contacto";
import { registrarEventoEspacio } from "@/lib/registrar-visita";
import { esRastreador } from "@/lib/visitas-espacio";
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
 * agencia de la que vino y su canal de origen) y se le avisa al equipo. NO se
 * le entrega el formulario: el equipo confirma el plan y el pago con él por
 * WhatsApp y solo entonces se lo envía desde la ficha del pedido.
 *
 * El CANAL sale de su primer contacto (lib/canales.ts): la cookie propia que
 * dejó /modelos si es vigente (primer contacto gana, 30 días) o, si el
 * navegador no la guardó, la agencia que viaja en la solicitud. La agencia
 * se comprueba SIEMPRE en la base: una pausada o inexistente no atribuye.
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
    return NextResponse.json({ ok: true });
  }

  const resultado = validarEleccion(body);
  if (!resultado.ok) return NextResponse.json({ error: resultado.error }, { status: 400 });
  const e = resultado.eleccion;
  const utmDeSolicitud = limpiarUtm((body as Record<string, unknown>).utm);

  try {
    // Doble clic o reintento: el pedido ya existe y su canal NO se toca.
    const { data: previo } = await admin
      .from("pedidos")
      .select("id")
      .eq("clave_eleccion", e.clave)
      .maybeSingle();
    if (previo) return NextResponse.json({ ok: true });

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

    // Primer contacto: la cookie vigente manda; si no hay, lo que trae la solicitud.
    // La agencia se comprueba en la base: una pausada o inexistente no atribuye.
    const ahora = Date.now();
    const contacto = await resolverPrimerContacto(admin, {
      cookie: req.cookies.get(COOKIE_PRIMER_CONTACTO)?.value,
      agencia: e.agencia,
      utm: utmDeSolicitud,
      ahoraMs: ahora,
    });
    const { toque } = contacto;
    let { canal, agenciaNombre } = contacto;

    // Cliente: un WhatsApp = una persona. Si el número ya tiene ficha, el pedido se suma a ella.
    let clienteId: string;
    /** Agencia por la que dijo llegar una persona que ya era cliente: se anota, no se atribuye. */
    let atribucionPendiente: string | null = null;
    const { data: existente } = await admin.from("clientes").select("id").eq("telefono", e.telefono).maybeSingle();
    if (existente) {
      clienteId = existente.id as string;
      // Esta ruta es pública y el código de una agencia no es secreto: si el WhatsApp ya es de una
      // persona que Invifty conoce, el pedido NO se le atribuye a la agencia (el portal le mostraría el
      // nombre de esa ficha, y así cualquiera con un código podría sondear números). Entra por el canal
      // que diga el resto de su primer contacto y el equipo decide a mano si fue de la agencia.
      if (canal.agenciaId) {
        const origenAgencia = agenciaNombre;
        canal = canalDeEntrada({ agencia: null, utm: toque?.utm, sinSenal: "directo" });
        agenciaNombre = null;
        atribucionPendiente = origenAgencia;
      }
    } else {
      const { data: nuevo, error } = await admin
        .from("clientes")
        .insert({
          nombre: e.nombre,
          telefono: e.telefono,
          como_nos_conocio: agenciaNombre
            ? `Agencia: ${agenciaNombre}`
            : `Espacio de plantillas (${etiquetaDeCanal(canal.canal, canal.detalle)})`,
        })
        .select("id")
        .single();
      if (error || !nuevo) throw new Error(`cliente: ${error?.message ?? "sin respuesta"}`);
      clienteId = nuevo.id as string;
    }

    const filaPedido = {
      cliente_id: clienteId,
      tipo_evento: e.tipoEvento,
      plan: PLAN_AL_ELEGIR,
      extras: [],
      fecha_evento: null,
      precio: 0,
      notas:
        notaDeEleccion({ plantilla: e.plantilla, nombrePlantilla, agencia: agenciaNombre }) +
        (atribucionPendiente
          ? ` ⚠ Ya era cliente y llegó por el enlace de la agencia «${atribucionPendiente}»: no se le atribuyó. Confirmar con ella y, si corresponde, asignarla desde el canal del pedido.`
          : ""),
      estado: "nuevo",
      origen: "catalogo",
      agencia_id: canal.agenciaId,
      plantilla_elegida: e.plantilla,
      clave_eleccion: e.clave,
      capacidades_contratadas: snapshotDeContrato(PLAN_AL_ELEGIR, new Date()),
    };
    let { data: pedido, error: errorPedido } = await admin
      .from("pedidos")
      .insert({
        ...filaPedido,
        canal: canal.canal,
        canal_detalle: canal.detalle,
        utm: canal.utm,
        primer_contacto_en: new Date(toque?.t ?? ahora).toISOString(),
      })
      .select("id")
      .single();
    // Aún sin migrar (20261208090000_canal-de-origen): el cliente no pierde su
    // elección por una columna que falta; entra sin canal y se anota qué falta.
    if (errorPedido && errorPedido.code !== "23505" && /column|canal|utm|primer_contacto|schema/i.test(errorPedido.message)) {
      registrarError("elegir-plantilla", errorPedido, { nota: "falta la migración 20261208090000_canal-de-origen; pedido sin canal" });
      ({ data: pedido, error: errorPedido } = await admin.from("pedidos").insert(filaPedido).select("id").single());
    }

    if (errorPedido || !pedido) {
      // Clave repetida a la vez desde dos pestañas: el otro intento ya lo creó.
      if (errorPedido?.code === "23505") return NextResponse.json({ ok: true });
      throw new Error(`pedido: ${errorPedido?.message ?? "sin respuesta"} (${errorPedido?.code ?? "?"})`);
    }

    // El embudo: esta persona llegó a elegir. Nunca retrasa ni rompe la elección.
    if (!esRastreador(req.headers.get("user-agent"))) {
      await registrarEventoEspacio(admin, {
        evento: "eleccion",
        plantilla: e.plantilla,
        tipoEvento: e.tipoEvento,
        contacto,
        ip: ipDePeticion(req.headers),
        navegador: req.headers.get("user-agent") ?? "",
      });
    }

    // Aviso al equipo: queda en la campana del panel y, si el correo está activo, por email.
    await encolarAvisoEquipo(
      admin,
      "plantilla_elegida",
      {
        nombre: e.nombre,
        detalle: [TIPOS_EVENTO[e.tipoEvento], nombrePlantilla, etiquetaDeCanal(canal.canal, agenciaNombre ?? canal.detalle)]
          .filter(Boolean)
          .join(" · "),
        rutaPanel: `/panel/pedidos/${pedido.id}`,
        urlBase: urlBase(),
      },
      { tipo: "pedido", id: pedido.id as string }
    );

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    registrarError("elegir-plantilla", err, { plantilla: e.plantilla, agencia: e.agencia ?? "" });
    return NextResponse.json({ error: ERROR_GENERICO }, { status: 500 });
  }
}
