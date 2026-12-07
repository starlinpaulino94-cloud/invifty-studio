import { NextRequest, NextResponse } from "next/server";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { limitarCompartido, ipDePeticion } from "@/lib/limite";
import { registrarError } from "@/lib/registro";
import { snapshotDeContrato } from "@/lib/capacidades";
import { canalDeEntrada } from "@/lib/canales";
import { encolarAvisoEquipo } from "@/lib/avisos";
import { TIPOS_EVENTO } from "@/lib/planes";
import { urlBase } from "@/lib/url";
import {
  PLANES_WEB,
  claveDePedidoPaypal,
  notaDePagoPaypal,
  validarInicioPago,
} from "@/lib/pago-paypal";

/**
 * POST /api/public/empezar — el cliente volvió de pagar con PayPal
 * =================================================================
 * Invifty Web cobra con enlaces de pago de PayPal; al terminar, PayPal lo
 * devuelve a /empezar?plan=… Ahí el cliente deja sus datos de contacto (paso 1)
 * y esta ruta crea su ficha, su pedido y su formulario, y responde con el
 * token para llevarlo a /f/<token> a contar su evento (paso 2).
 *
 * LO QUE NO SABE: si el pago fue real (ver lib/pago-paypal.ts). El pedido nace
 * `origen = 'paypal'`, sin pago registrado, con una nota y un aviso al equipo
 * que dicen «por verificar»: nadie produce nada hasta confirmarlo en PayPal.
 * Esto es una decisión consciente, distinta del espacio de plantillas (donde el
 * formulario se entrega solo tras confirmar el pago); aquí el cliente ya pagó
 * por un plan y esperar para pedirle los datos del evento solo lo frenaría.
 *
 * Es pública sin sesión A PROPÓSITO, así que se defiende sola:
 *  - validación estricta (lib/pago-paypal.ts, probada aparte);
 *  - honeypot: el campo «web» es invisible; si viene lleno es un bot y se le
 *    dice «ok» sin crear nada;
 *  - idempotencia: el doble clic o recargar trae la misma clave y devuelve el
 *    MISMO formulario, sin duplicar el pedido;
 *  - freno por IP.
 *
 * Las respuestas de error son genéricas hacia fuera; el detalle va al log.
 */

/** Quien paga una vez no necesita enviar esto ocho veces en diez minutos. */
const FRENO = { max: 8, ventanaS: 10 * 60 };

const ERROR_GENERICO = "No se pudo continuar. Inténtalo de nuevo en un momento.";

type Admin = ReturnType<typeof crearClienteAdmin>;

/** El token del formulario del pedido; si por un fallo previo no se creó, se crea ahora. */
async function formularioDelPedido(admin: Admin, pedidoId: string): Promise<string> {
  const { data: existente } = await admin
    .from("formularios")
    .select("token")
    .eq("pedido_id", pedidoId)
    .maybeSingle();
  if (existente?.token) return existente.token as string;

  const token = crypto.randomUUID().replace(/-/g, "");
  const { error } = await admin.from("formularios").insert({ pedido_id: pedidoId, token });
  if (error) {
    // Dos pestañas a la vez: la otra ya lo creó.
    const { data: otro } = await admin.from("formularios").select("token").eq("pedido_id", pedidoId).maybeSingle();
    if (otro?.token) return otro.token as string;
    throw new Error(`formulario: ${error.message}`);
  }
  return token;
}

export async function POST(req: NextRequest) {
  const admin = crearClienteAdmin();

  const freno = await limitarCompartido(admin, `empezar:${ipDePeticion(req.headers)}`, FRENO);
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

  const resultado = validarInicioPago(body);
  if (!resultado.ok) return NextResponse.json({ error: resultado.error }, { status: 400 });
  const i = resultado.inicio;
  const plan = PLANES_WEB[i.planWeb];
  const clave = claveDePedidoPaypal(i.clave);

  try {
    // Doble clic o recarga: el pedido ya existe; se devuelve su mismo formulario.
    const { data: previo } = await admin.from("pedidos").select("id").eq("clave_eleccion", clave).maybeSingle();
    if (previo) {
      return NextResponse.json({ ok: true, token: await formularioDelPedido(admin, previo.id as string) });
    }

    // Cliente: un WhatsApp = una persona. Si el número ya tiene ficha, el pedido se suma a ella.
    let clienteId: string;
    const { data: existente } = await admin
      .from("clientes")
      .select("id, email")
      .eq("telefono", i.telefono)
      .maybeSingle();
    if (existente) {
      clienteId = existente.id as string;
      // Si no teníamos su correo y ahora lo dio, se completa (nunca se pisa uno existente).
      if (!existente.email && i.email) {
        await admin.from("clientes").update({ email: i.email }).eq("id", clienteId);
      }
    } else {
      const { data: nuevo, error } = await admin
        .from("clientes")
        .insert({
          nombre: i.nombre,
          telefono: i.telefono,
          email: i.email,
          como_nos_conocio: "Pago con PayPal (web)",
        })
        .select("id")
        .single();
      if (error || !nuevo) throw new Error(`cliente: ${error?.message ?? "sin respuesta"}`);
      clienteId = nuevo.id as string;
    }

    const canal = canalDeEntrada({ agencia: null, sinSenal: "web" });
    const { data: pedido, error: errorPedido } = await admin
      .from("pedidos")
      .insert({
        cliente_id: clienteId,
        tipo_evento: i.tipoEvento,
        plan: plan.plan,
        extras: [],
        fecha_evento: null,
        // Studio cobra en pesos y la web en dólares: no se mezclan. El equipo registra el pago real.
        precio: 0,
        notas: notaDePagoPaypal(i.planWeb),
        // El formulario ya existe (se crea abajo): el cliente ya puede contarnos su evento.
        estado: "formulario_enviado",
        origen: "paypal",
        clave_eleccion: clave,
        canal: canal.canal,
        canal_detalle: canal.detalle,
        utm: canal.utm,
        primer_contacto_en: new Date().toISOString(),
        capacidades_contratadas: snapshotDeContrato(plan.plan, new Date()),
      })
      .select("id")
      .single();

    if (errorPedido || !pedido) {
      // Clave repetida a la vez desde dos pestañas: el otro intento ya lo creó.
      if (errorPedido?.code === "23505") {
        const { data: otro } = await admin.from("pedidos").select("id").eq("clave_eleccion", clave).maybeSingle();
        if (otro) return NextResponse.json({ ok: true, token: await formularioDelPedido(admin, otro.id as string) });
      }
      throw new Error(`pedido: ${errorPedido?.message ?? "sin respuesta"} (${errorPedido?.code ?? "?"})`);
    }

    const token = await formularioDelPedido(admin, pedido.id as string);

    // Aviso al equipo: queda en la campana del panel y, si el correo está activo, por email.
    await encolarAvisoEquipo(
      admin,
      "pago_paypal",
      {
        nombre: i.nombre,
        detalle: `${TIPOS_EVENTO[i.tipoEvento]} · Plan ${plan.nombre} · US$${plan.usd}`,
        rutaPanel: `/panel/pedidos/${pedido.id}`,
        urlBase: urlBase(),
      },
      { tipo: "pedido", id: pedido.id as string }
    );

    return NextResponse.json({ ok: true, token }, { status: 201 });
  } catch (err) {
    registrarError("empezar-paypal", err, { plan: i.planWeb });
    return NextResponse.json({ error: ERROR_GENERICO }, { status: 500 });
  }
}
