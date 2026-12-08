import { sanearCortesias, seccionPorId } from "@/lib/secciones";
import Link from "next/link";
import { notFound } from "next/navigation";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { registrarPago, guardarFicha } from "@/lib/acciones";
import { generarInvitacion } from "@/lib/acciones-invitacion";
import {
  PLANES, EXTRAS, TIPOS_EVENTO, formatoDOP, formatoFecha, nombreEstado, mensajeWhatsAppFormulario,
} from "@/lib/planes";
import { construirFormulario, contextoDePedido, preguntaVisible } from "@/config/formularios";
import { PLANTILLAS } from "@/config/plantillas";
import { formatearValor, textoDeBloque } from "@/lib/respuestas";
import { Cliente, Confirmacion, EstadoPedido, Formulario, Invitacion, Pago, Pedido, Plan, TipoEvento } from "@/lib/tipos";
import Confirmaciones from "@/components/panel/Confirmaciones";
import AccesoPortal from "@/components/panel/AccesoPortal";
import AccesoDelAnfitrion from "@/components/panel/AccesoDelAnfitrion";
import { ahoraEnMs } from "@/lib/agencias";
import { leerConfigConfirmaciones } from "@/lib/acceso-anfitrion";
import { EditarCliente, EditarPedido, EliminarPedido } from "@/components/panel/EditarFicha";
import CobroPedido, { type ReporteParaRevisar } from "@/components/panel/CobroPedido";
import { queSeLleva } from "@/lib/eliminar";
import Visitas from "@/components/panel/Visitas";
import { resumirVisitas } from "@/lib/visitas";
import { urlBase as resolverUrlBase } from "@/lib/url";
import MiniaturaInvitacion from "@/components/MiniaturaInvitacion";
import { balancePagos, desglosePagos, estadoPago, pagoActivo, NOMBRE_ESTADO_PAGO } from "@/lib/pagos";
import EnviarFormulario from "@/components/panel/EnviarFormulario";
import InsigniaCanal from "@/components/panel/InsigniaCanal";
import CorregirCanal from "@/components/panel/CorregirCanal";
import CambiarVencimiento from "@/components/panel/CambiarVencimiento";
import PrecioDeVentaAgencia from "@/components/panel/PrecioDeVentaAgencia";
import { etiquetaDeAccion, resumirDetalles } from "@/lib/historial-auditoria";
import { PLATAFORMAS_ANUNCIO } from "@/lib/canales";
import { BUCKET, HORAS_FIRMA, listarArchivos, rutaOriginal, urlsDeFoto } from "@/lib/fotos";
import {
  SelectorEstado, BotonCopiar, BotonMensajeWhatsApp, BotonAnularPago,
} from "@/components/panel/Interactivos";
import {
  ArrowLeft, Phone, Mail, Link2, StickyNote, Wallet, Image as ImageIcon, Download, Sparkles, FileText, Wand2, PenLine, Palette,
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function FichaPedido({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ nuevo?: string }>;
}) {
  const { id } = await params;
  const { nuevo } = await searchParams;

  const supabase = await crearClienteServidor();
  const { data } = await supabase
    .from("pedidos")
    .select("*, clientes(*), formularios(*), pagos(*)")
    .eq("id", id)
    .single();

  if (!data) notFound();

  const { data: invitacionData } = await supabase
    .from("invitaciones")
    .select("id, slug, estado, token_lista, datos, actualizado_en")
    .eq("pedido_id", id)
    .maybeSingle();
  const invitacion = invitacionData as Pick<
    Invitacion,
    "id" | "slug" | "estado" | "token_lista" | "datos" | "actualizado_en"
  > | null;

  // Texto de cada pregunta extra del RSVP, para enseñar las respuestas
  // con la pregunta delante y no con su id.
  const etiquetasRsvp = Object.fromEntries(
    (invitacion?.datos?.rsvp?.preguntas ?? []).map((p) => [p.id, p.texto])
  );

  // Confirmaciones de asistencia que enviaron los invitados
  const { data: confirmacionesData } = invitacion
    ? await supabase
        .from("confirmaciones")
        .select("*")
        .eq("invitacion_id", invitacion.id)
        .order("creado_en", { ascending: false })
    : { data: null };
  const confirmaciones = (confirmacionesData ?? []) as Confirmacion[];

  // Cuánto se ha abierto la invitación
  // Visitas es la tabla que más crece (una fila por dispositivo y hora):
  // acotada a las últimas 5.000, que cubren cualquier evento real.
  const { data: visitasData } = invitacion
    ? await supabase
        .from("visitas")
        .select("huella, creado_en")
        .eq("invitacion_id", invitacion.id)
        .order("creado_en", { ascending: false })
        .limit(5000)
    : { data: null };
  const resumenVisitas = resumirVisitas(visitasData ?? []);

  // El camino recorrido por el pedido. Si la migración de operaciones aún
  // no corrió, la tabla no existe y esto queda vacío sin romper nada.
  const { data: historialData } = await supabase
    .from("historial_estados")
    .select("estado_anterior, estado_nuevo, motivo, usuario_email, creado_en")
    .eq("entidad", "pedido")
    .eq("entidad_id", id)
    .order("creado_en", { ascending: false })
    .limit(15);
  const historial = historialData ?? [];

  const pedido = data as Pedido & {
    clientes: Cliente;
    formularios: Formulario[];
    pagos: Pago[];
  };
  const cliente = pedido.clientes;
  const formulario = pedido.formularios?.[0];

  // Si el cliente llegó solo desde el espacio de plantillas: de qué agencia y qué eligió.
  // Cada consulta falla sola si su migración no corrió: la ficha clásica nunca se cae.
  let origenCatalogo: { agencia: string | null; plantilla: string } | null = null;
  if (pedido.origen === "catalogo") {
    let agencia: string | null = null;
    if (pedido.agencia_id) {
      const { data: ag } = await supabase.from("agencias").select("nombre").eq("id", pedido.agencia_id).maybeSingle();
      agencia = (ag?.nombre as string | undefined) ?? null;
    }
    let plantilla = pedido.plantilla_elegida ?? "—";
    const delSistema = PLANTILLAS.find((p) => p.id === pedido.plantilla_elegida);
    if (delSistema) plantilla = delSistema.nombre;
    else if (pedido.plantilla_elegida) {
      const { data: h } = await supabase.from("plantillas_html").select("nombre").eq("id", pedido.plantilla_elegida).maybeSingle();
      plantilla = (h?.nombre as string | undefined) ?? "Plantilla HTML (ya no existe)";
    }
    origenCatalogo = { agencia, plantilla };
  }
  // Agencias activas, para el selector de «Corregir canal». Si la tabla no existe, la lista queda vacía.
  // Si es de una agencia: quién cambió su precio de venta y cuándo.
  const { data: historialPrecios } = pedido.agencia_id
    ? await supabase.from("precios_venta_historial").select("precio_anterior, precio_nuevo, origen, cambiado_por_email, creado_en").eq("pedido_id", pedido.id).order("creado_en", { ascending: false }).limit(20)
    : { data: [] };

  // Cambios sensibles de este pedido (canal, cupo, precio de venta…): quién, cuándo y de qué a qué.
  const { data: cambiosSensibles } = await supabase
    .from("auditoria").select("accion, usuario_email, detalles, creado_en").eq("entidad", "pedido").eq("entidad_id", pedido.id)
    .or("accion.like.cupo:%,accion.eq.pedido:corregir_canal,accion.eq.pedido:precio_venta_agencia,accion.eq.pedido:venta_portal,accion.eq.pedido:cambiar_vencimiento")
    .order("creado_en", { ascending: false }).limit(30);

  const { data: agenciasActivas } = await supabase.from("agencias").select("id, nombre").eq("activa", true).order("nombre");
  const pagos = (pedido.pagos ?? []).sort(
    (a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime()
  );
  // La suma ignora los anulados: un pago tachado no es dinero. El
  // desglose separa además lo devuelto, y el estado del cobro se DERIVA
  // de las transacciones (lib/pagos.ts) — nunca es una columna a mano.
  const dinero = desglosePagos(pagos);
  const abonado = dinero.neto;
  const saldo = Number(pedido.precio) - abonado;
  const situacionPago = estadoPago(Number(pedido.precio), pagos);

  // El comprobante se enseña con URL firmada del bucket privado, fresca
  // en cada visita, igual que las fotos.
  const admin = crearClienteAdmin();
  const comprobantes = new Map<string, string>();
  for (const pago of pagos) {
    if (!pago.comprobante_ruta) continue;
    const { data: firmada } = await admin.storage
      .from(BUCKET)
      .createSignedUrl(pago.comprobante_ruta, HORAS_FIRMA * 60 * 60);
    if (firmada?.signedUrl) comprobantes.set(pago.id, firmada.signedUrl);
  }

  // El acceso al portal es del CLIENTE (no del pedido): si aún no corrió
  // la migración de cuentas, la consulta falla y la tarjeta sale como
  // "sin acceso" sin romper la ficha.
  const { data: cuentaPortalData } = await supabase
    .from("cuentas_cliente")
    .select("estado, email, token_activacion, activacion_expira")
    .eq("cliente_id", cliente.id)
    .maybeSingle();
  const cuentaPortal = (cuentaPortalData ?? null) as {
    estado: string;
    email: string;
    token_activacion: string | null;
    activacion_expira: string | null;
  } | null;

  // Cobro guiado: el enlace del pedido y los reportes del cliente por
  // revisar. Si la migración de cobro no ha corrido, todo queda vacío y
  // la ficha sigue completa.
  const tokenCobro = (pedido as unknown as { token_cobro?: string | null }).token_cobro ?? null;
  const { data: reportesData } = await supabase
    .from("pagos_reportados")
    .select("id, monto, referencia, nota, comprobante_ruta, creado_en")
    .eq("pedido_id", id)
    .eq("estado", "pendiente")
    .order("creado_en", { ascending: false });
  const reportesParaRevisar: ReporteParaRevisar[] = [];
  for (const r of reportesData ?? []) {
    let comprobanteUrl: string | null = null;
    if (r.comprobante_ruta) {
      const { data: firmada } = await admin.storage
        .from(BUCKET)
        .createSignedUrl(r.comprobante_ruta, HORAS_FIRMA * 60 * 60);
      comprobanteUrl = firmada?.signedUrl ?? null;
    }
    reportesParaRevisar.push({
      id: r.id,
      monto: Number(r.monto),
      referencia: r.referencia,
      nota: r.nota,
      comprobante_url: comprobanteUrl,
      creado_en: r.creado_en,
    });
  }

  const urlBase = resolverUrlBase();
  const urlFormulario = formulario ? `${urlBase}/f/${formulario.token}` : "";
  const mensaje = formulario
    ? mensajeWhatsAppFormulario(cliente.nombre, pedido.plan as Plan, urlFormulario)
    : "";

  // Respuestas organizadas por bloques del formulario
  const bloques = construirFormulario(pedido.tipo_evento as TipoEvento, contextoDePedido(pedido));
  const cortesias = sanearCortesias((pedido as { cortesias?: unknown }).cortesias);
  const respuestas = (formulario?.respuestas ?? {}) as Record<string, unknown>;
  const canalConfirmaciones = leerConfigConfirmaciones(respuestas["config_rsvp"]);
  // El acceso con PIN solo lo lee el servidor (la tabla no tiene políticas para el navegador). Si la
  // migración todavía no corrió, la consulta falla y simplemente no se muestra.
  const { data: filaAcceso } = await crearClienteAdmin()
    .from("accesos_anfitrion")
    .select("usuario, telefono, bloqueado_hasta, ultimo_acceso_en")
    .eq("pedido_id", pedido.id)
    .maybeSingle();
  const accesoAnfitrion = filaAcceso
    ? {
        usuario: filaAcceso.usuario as string,
        telefono: filaAcceso.telefono as string,
        bloqueado: !!filaAcceso.bloqueado_hasta && new Date(filaAcceso.bloqueado_hasta as string).getTime() > ahoraEnMs(),
        bloqueadoHasta: (filaAcceso.bloqueado_hasta as string | null) ?? null,
        ultimoAcceso: (filaAcceso.ultimo_acceso_en as string | null) ?? null,
      }
    : null;

  // Archivos subidos. La descarga apunta siempre al ORIGINAL (es lo que
  // necesita el equipo de diseño); la vista previa usa la miniatura, para
  // no cargar 200 MB de fotos al abrir la ficha.
  const archivos = await listarArchivos(admin, pedido.id, 200);

  // Cuántos invitados tiene la lista: solo para que la zona de peligro
  // diga la verdad completa de lo que se llevaría un borrado.
  const { count: numeroInvitadosData } = invitacion
    ? await supabase
        .from("invitados")
        .select("id", { count: "exact", head: true })
        .eq("invitacion_id", invitacion.id)
    : { count: 0 };
  const numeroInvitados = numeroInvitadosData ?? 0;
  const fotos = await Promise.all(
    archivos.map(async (a) => {
      const [{ data: firmada }, urls] = await Promise.all([
        admin.storage
          .from(BUCKET)
          .createSignedUrl(rutaOriginal(pedido.id, a.nombre), HORAS_FIRMA * 3600, {
            download: a.nombre,
          }),
        urlsDeFoto(admin, pedido.id, a),
      ]);
      return {
        nombre: a.nombre,
        esVideo: a.esVideo,
        descarga: firmada?.signedUrl,
        vista: urls.urlMiniatura,
      };
    })
  );

  const inputBase =
    "w-full bg-white border border-gray-200 focus:border-[#D4AF37] rounded-xl px-4 py-2.5 text-sm text-gray-900 focus:outline-none";

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <Link
          href="/panel"
          className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-900 font-medium"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Volver al tablero
        </Link>
        <Link
          href={`/panel/pedidos/${id}/exportar`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-700 bg-white border border-gray-200 hover:border-gray-900 px-4 py-2 rounded-xl transition-colors"
        >
          <FileText className="w-3.5 h-3.5 text-[#D4AF37]" />
          Exportar brief (PDF)
        </Link>
      </div>

      {/* Banner de pedido recién creado */}
      {nuevo && formulario && (
        <div className="bg-[#0D0D0F] text-white rounded-2xl p-6">
          <div className="flex items-center gap-2 text-[#D4AF37] text-sm font-semibold mb-2">
            <Sparkles className="w-4 h-4" /> ¡Listo! Envía el formulario al cliente:
          </div>
          <p className="text-white/60 text-xs mb-4 break-all">{urlFormulario}</p>
          <BotonMensajeWhatsApp pedidoId={pedido.id} mensaje={mensaje} telefono={cliente.telefono} />
        </div>
      )}

      {/* Encabezado */}
      <div className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
          <div>
            <h1 className="font-serif text-3xl text-gray-900">{cliente.nombre}</h1>
            <p className="text-sm text-gray-500 mt-1">
              {TIPOS_EVENTO[pedido.tipo_evento as TipoEvento]} · Plan {PLANES[pedido.plan as Plan].nombre} ·{" "}
              {pedido.fecha_evento ? `Evento: ${formatoFecha(pedido.fecha_evento)}` : "Sin fecha de evento"}
            </p>
            {origenCatalogo && (
              <p className="mt-3 inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-xs bg-[#FBF6E6] text-[#7A5F14] rounded-xl px-3 py-2">
                <Palette className="w-3.5 h-3.5" />
                <span>
                  Eligió <strong>«{origenCatalogo.plantilla}»</strong> en el espacio de plantillas
                  {origenCatalogo.agencia && <> · Agencia <strong>{origenCatalogo.agencia}</strong></>}
                  {" "}· El plan y el precio están por confirmar con el cliente
                </span>
              </p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
              <InsigniaCanal canal={pedido.canal} detalle={pedido.canal_detalle} />
              {pedido.canal_corregido_en && (
                <span className="text-[11px] text-gray-400">
                  Corregido el {formatoFecha(pedido.canal_corregido_en)}
                  {pedido.canal_corregido_motivo ? `: ${pedido.canal_corregido_motivo}` : ""}
                </span>
              )}
              <CorregirCanal
                pedidoId={pedido.id}
                agencias={(agenciasActivas ?? []) as { id: string; nombre: string }[]}
                actual={{
                  canal: pedido.canal && pedido.canal !== "sin_clasificar" ? pedido.canal : null,
                  agenciaId: pedido.agencia_id ?? null,
                  plataforma:
                    pedido.canal === "anuncio" && PLATAFORMAS_ANUNCIO.includes(((pedido.canal_detalle ?? "").split(" · ")[0]) as (typeof PLATAFORMAS_ANUNCIO)[number])
                      ? (pedido.canal_detalle ?? "").split(" · ")[0]
                      : null,
                  campana: pedido.canal === "anuncio" ? (pedido.canal_detalle ?? "").split(" · ").slice(1).join(" · ") || null : null,
                  referido: pedido.canal === "referido" ? pedido.canal_detalle ?? null : null,
                }}
              />
            </div>
            <div className="flex flex-wrap gap-3 mt-3 text-xs text-gray-600">
              {cliente.telefono ? (
                <a
                  href={`https://wa.me/${cliente.telefono}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 hover:text-[#0D0D0F] font-medium"
                >
                  <Phone className="w-3.5 h-3.5 text-[#D4AF37]" /> {cliente.telefono}
                </a>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-gray-400">
                  <Phone className="w-3.5 h-3.5" /> Sin WhatsApp · puedes añadirlo en «Editar cliente»
                </span>
              )}
              {cliente.email && (
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-[#D4AF37]" /> {cliente.email}
                </span>
              )}
            </div>
          </div>
          <div className="text-right">
            <p className="font-serif text-2xl text-gray-900">{formatoDOP(pedido.precio)}</p>
            <p className={`text-xs font-semibold mt-1 ${saldo <= 0 ? "text-emerald-600" : "text-amber-600"}`}>
              {saldo <= 0 ? "Pagado completo ✓" : `Pendiente: ${formatoDOP(saldo)}`}
            </p>
          </div>
        </div>

        {pedido.extras.length > 0 && (
          <p className="text-xs text-gray-500 mb-4">
            <strong className="text-gray-700">Extras:</strong>{" "}
            {pedido.extras.map((e) => EXTRAS.find((x) => x.id === e)?.nombre ?? e).join(" · ")}
          </p>
        )}

        <div className="flex flex-wrap gap-2 mb-4">
          <EditarCliente cliente={cliente} />
          <EditarPedido pedido={pedido} />
        </div>

        <SelectorEstado pedidoId={pedido.id} estado={pedido.estado} />

        {historial.length > 0 && (
          <details className="mt-4">
            <summary className="text-xs text-gray-400 cursor-pointer hover:text-gray-600">
              Historial de estados ({historial.length})
            </summary>
            <ul className="mt-2 space-y-1 text-xs text-gray-500 border-l-2 border-gray-100 pl-3">
              {historial.map((h, i) => (
                <li key={i}>
                  {formatoFecha(h.creado_en)} · {nombreEstado((h.estado_anterior ?? "—") as EstadoPedido)} →{" "}
                  <strong className="text-gray-700">{nombreEstado(h.estado_nuevo as EstadoPedido)}</strong>
                  {h.motivo ? ` · ${h.motivo}` : ""}
                  {h.usuario_email ? ` · ${h.usuario_email}` : ""}
                </li>
              ))}
            </ul>
          </details>
        )}

        {pedido.fecha_vencimiento && (
          <p className="text-xs text-gray-500 mt-4">
            Entregada el {formatoFecha(pedido.fecha_entrega)} · Vence el{" "}
            <strong className="text-gray-800">{formatoFecha(pedido.fecha_vencimiento)}</strong>
          </p>
        )}
        {pedido.fecha_vencimiento && ["entregada", "activa", "vencida"].includes(pedido.estado) && (
          <div className="mt-2">
            <CambiarVencimiento pedidoId={pedido.id} actual={pedido.fecha_vencimiento} />
          </div>
        )}
      </div>

      {/* Pedido de una agencia: su cupo y a cuánto vendió ella */}
      {pedido.agencia_id && (
        <div className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm">
          <h2 className="font-serif text-lg text-gray-900">Agencia: cupo y precio de venta</h2>
          <p className="text-sm text-gray-600 mt-1 mb-4">
            {pedido.cupo_plan
              ? <>Cupo <strong>gastado</strong> del plan {PLANES[pedido.cupo_plan as Plan]?.nombre ?? pedido.cupo_plan}
                  {pedido.costo_cupo != null ? ` (le costó ${formatoDOP(Number(pedido.costo_cupo))})` : ""}.</>
              : <>Todavía <strong>no ha gastado cupo</strong>: se gasta al confirmar el pago y enviar el formulario.</>}
          </p>
          <PrecioDeVentaAgencia
            pedidoId={pedido.id}
            valor={pedido.precio_venta_agencia == null ? null : Number(pedido.precio_venta_agencia)}
            costoCupo={pedido.costo_cupo == null ? null : Number(pedido.costo_cupo)}
          />
          {(historialPrecios ?? []).length > 0 && (
            <div className="mt-4 border-t border-gray-100 pt-3">
              <p className="text-xs font-semibold text-gray-600 mb-1">Historial del precio de venta</p>
              <ul className="space-y-1 text-xs text-gray-600">
                {(historialPrecios as { precio_anterior: number | null; precio_nuevo: number | null; origen: string; cambiado_por_email: string | null; creado_en: string }[]).map((h, i) => (
                  <li key={i}>
                    {formatoFecha(h.creado_en)} · {h.precio_anterior == null ? "sin precio" : formatoDOP(Number(h.precio_anterior))} → <strong>{h.precio_nuevo == null ? "sin precio" : formatoDOP(Number(h.precio_nuevo))}</strong>
                    {" "}· {h.origen === "agencia" ? "la agencia" : "el equipo"}{h.cambiado_por_email ? ` (${h.cambiado_por_email})` : ""}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {(cambiosSensibles ?? []).length > 0 && (
        <div className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm">
          <h2 className="font-serif text-lg text-gray-900">Cambios de canal, cupo, precio y vencimiento</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {(cambiosSensibles as { accion: string; usuario_email: string | null; detalles: Record<string, unknown> | null; creado_en: string }[]).map((c, i) => (
              <li key={i}>
                <span className="font-medium text-gray-900">{etiquetaDeAccion(c.accion)}</span>
                <span className="text-[11px] text-gray-400"> · {formatoFecha(c.creado_en)} · {c.usuario_email ?? "sistema"}</span>
                {resumirDetalles(c.detalles).length > 0 && <span className="block text-xs text-gray-500">{resumirDetalles(c.detalles).join(" · ")}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Llegó de pagar con PayPal en la web: el formulario ya está abierto, pero el cobro no está comprobado */}
      {pedido.origen === "paypal" && balancePagos(pagos) <= 0 && (
        <div className="bg-[#FBF6E6] border border-[#EBDDB0] rounded-2xl p-6">
          <h2 className="font-serif text-lg text-gray-900">Pago por verificar en PayPal</h2>
          <p className="text-sm text-[#7A5F14] mt-1">
            Este cliente llegó desde PayPal y ya puede llenar su formulario, pero <strong>la web no puede comprobar
            que pagó</strong>. Confirma el cobro en PayPal antes de producir su invitación y registra el pago aquí. Si no
            aparece en PayPal, no se produce.
          </p>
        </div>
      )}

      {/* Elegido solo por el cliente: todavía no tiene formulario hasta confirmar el pago */}
      {!formulario && pedido.origen === "catalogo" && (
        <div className="bg-[#FBF6E6] border border-[#EBDDB0] rounded-2xl p-6">
          <h2 className="font-serif text-lg text-gray-900">Pendiente de pago</h2>
          <p className="text-sm text-[#7A5F14] mt-1 mb-4">
            El cliente eligió su plantilla pero <strong>aún no tiene el formulario</strong>. Confirma el plan y el pago
            con él por WhatsApp, registra el pago y entonces envíaselo.
          </p>
          <EnviarFormulario pedidoId={pedido.id} hayPago={balancePagos(pagos) > 0} />
        </div>
      )}

      {/* Link del formulario */}
      {formulario && !nuevo && (
        <div className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm">
          <div className="flex items-center justify-between flex-wrap gap-3 mb-3">
            <h2 className="font-serif text-lg text-gray-900">Formulario del cliente</h2>
            <span
              className={`text-[11px] font-medium px-2.5 py-1 rounded-full ${
                formulario.estado === "completado"
                  ? "bg-emerald-100 text-emerald-700"
                  : formulario.estado === "en_progreso"
                  ? "bg-amber-100 text-amber-700"
                  : "bg-gray-100 text-gray-500"
              }`}
            >
              {formulario.estado === "completado"
                ? `Completado ${formulario.fecha_completado ? "· " + formatoFecha(formulario.fecha_completado) : ""}`
                : formulario.estado === "en_progreso"
                ? "En progreso"
                : "Pendiente"}
            </span>
          </div>
          <p className="text-xs text-gray-400 break-all mb-4">{urlFormulario}</p>
          <BotonMensajeWhatsApp pedidoId={pedido.id} mensaje={mensaje} telefono={cliente.telefono} />
        </div>
      )}

      {/* Cómo eligió recibir las confirmaciones (WhatsApp o su panel con usuario + PIN). */}
      <AccesoDelAnfitrion
        pedidoId={pedido.id}
        canal={canalConfirmaciones.canal}
        whatsapp={canalConfirmaciones.whatsapp}
        acceso={accesoAnfitrion}
        urlEntrada={`${urlBase}/anfitrion`}
      />

      {/* Acceso del cliente a su portal (cuenta con contraseña propia) */}
      <AccesoPortal
        clienteId={cliente.id}
        nombreCliente={cliente.nombre}
        emailSugerido={cliente.email ?? ""}
        cuenta={cuentaPortal}
        urlBase={urlBase}
      />

      {/* Invitación (Fase 2) */}
      <div className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-start gap-4">
            {invitacion && (
              <a
                href={`${urlBase}/i/${invitacion.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0"
              >
                <MiniaturaInvitacion
                  slug={invitacion.slug}
                  publicada={invitacion.estado === "publicada"}
                  version={invitacion.actualizado_en}
                  className="w-40 sm:w-52"
                />
              </a>
            )}
          <div>
            <h2 className="font-serif text-lg text-gray-900 flex items-center gap-2">
              <Wand2 className="w-4 h-4 text-[#D4AF37]" /> Invitación
            </h2>
            <p className="text-xs text-gray-400 mt-1">
              {invitacion
                ? invitacion.estado === "publicada"
                  ? "Publicada y visible para los invitados."
                  : "En borrador — solo el equipo puede verla."
                : "Genera la invitación a partir de las respuestas del formulario y ajústala antes de publicar."}
            </p>
            {invitacion && (
              <p className="text-xs text-gray-400 mt-1 break-all">
                {`${urlBase}/i/${invitacion.slug}`}
              </p>
            )}
            {cortesias.length > 0 && (
              <p className="text-xs text-gray-500 mt-1.5">
                <span className="font-semibold text-gray-600">Secciones aparte del plan:</span>{" "}
                {cortesias
                  .map((c) => {
                    const nombre = seccionPorId(c.seccion)?.nombre ?? c.seccion;
                    return c.origen === "cobrada" ? `${nombre} (cobrada, ${formatoDOP(c.monto ?? 0)})` : `${nombre} (regalo)`;
                  })
                  .join(" · ")}
              </p>
            )}
          </div>
          </div>

          {invitacion ? (
            <Link
              href={`/panel/invitaciones/${invitacion.id}`}
              className="inline-flex items-center gap-2 bg-[#0D0D0F] text-white text-xs font-semibold px-5 py-2.5 rounded-xl hover:bg-black transition-colors"
            >
              <PenLine className="w-4 h-4 text-[#D4AF37]" />
              {invitacion.estado === "publicada" ? "Editar invitación" : "Continuar edición"}
            </Link>
          ) : (
            <form action={generarInvitacion.bind(null, pedido.id)}>
              <button
                type="submit"
                className="inline-flex items-center gap-2 bg-[#D4AF37] hover:bg-[#F2D06B] text-black text-xs font-bold px-5 py-2.5 rounded-xl transition-colors active:scale-95"
              >
                <Wand2 className="w-4 h-4" />
                Generar invitación
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Visitas y confirmaciones (solo tienen sentido una vez publicada) */}
      {invitacion?.estado === "publicada" && (
        <>
          <Visitas resumen={resumenVisitas} nombreEvento={cliente.nombre} />
          <Confirmaciones
            confirmaciones={confirmaciones}
            nombreEvento={cliente.nombre}
            etiquetas={etiquetasRsvp}
          />
        </>
      )}

      {/* El panel del anfitrión: su propia página de confirmaciones.
          Se enseña aunque esté en borrador, para poder mandárselo con la
          invitación de una vez y no tener que acordarse después. */}
      {invitacion?.token_lista && (
        <div className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm">
          <h2 className="font-serif text-lg text-gray-900 mb-1">
            Panel de confirmaciones del cliente
          </h2>
          <p className="text-xs text-gray-500 mb-4">
            Mándaselo a {cliente.nombre}: ahí ve quién viene, quién no y a quién le
            falta contestar, sin usuario ni contraseña. Es un enlace secreto.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="text-xs bg-gray-50 border border-gray-100 rounded-lg px-3 py-2 text-gray-600 break-all">
              {`${urlBase}/lista/${invitacion.token_lista}`}
            </code>
            <BotonCopiar
              texto={`${urlBase}/lista/${invitacion.token_lista}`}
              etiqueta="Copiar enlace"
            />
          </div>
        </div>
      )}

      {/* Respuestas */}
      {formulario && Object.keys(respuestas).length > 0 && (
        <div className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm space-y-6">
          <h2 className="font-serif text-lg text-gray-900">Respuestas del formulario</h2>
          {bloques.map((bloque) => {
            const conRespuesta = bloque.preguntas.some(
              (p) => p.tipo !== "fotos" && respuestas[p.id] !== undefined && respuestas[p.id] !== ""
            );
            if (!conRespuesta) return null;
            return (
              <section key={bloque.id} className="border-t border-gray-100 pt-5 first:border-0 first:pt-0">
                <div className="flex items-center justify-between gap-3 mb-3">
                  <h3 className="text-sm font-bold text-gray-800 uppercase tracking-wide">
                    {bloque.titulo}
                  </h3>
                  <BotonCopiar texto={textoDeBloque(bloque, respuestas)} etiqueta="Copiar sección" />
                </div>
                <dl className="space-y-3">
                  {bloque.preguntas
                    .filter((p) => p.tipo !== "fotos" && preguntaVisible(p, respuestas))
                    .map((p) => (
                      <div key={p.id}>
                        <dt className="text-xs text-gray-400 font-medium">{p.titulo}</dt>
                        <dd className="text-sm text-gray-900 whitespace-pre-line mt-0.5">
                          {formatearValor(p, respuestas[p.id])}
                        </dd>
                      </div>
                    ))}
                </dl>
              </section>
            );
          })}
        </div>
      )}

      {/* Fotos */}
      {fotos.length > 0 && (
        <div className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm">
          <h2 className="font-serif text-lg text-gray-900 mb-4 flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-[#D4AF37]" />
            Archivos subidos ({fotos.length})
          </h2>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
            {fotos.map((foto) => (
              <a
                key={foto.nombre}
                href={foto.descarga}
                className="group relative aspect-square rounded-xl overflow-hidden border border-gray-200 bg-gray-50"
                title={`Descargar ${foto.nombre}`}
              >
                {foto.esVideo ? (
                  <video src={foto.vista} className="w-full h-full object-cover" muted />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={foto.vista}
                    alt={foto.nombre}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover"
                  />
                )}
                <span className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <Download className="w-5 h-5 text-white" />
                </span>
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Pagos */}
      <div className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm">
        <h2 className="font-serif text-lg text-gray-900 mb-4 flex items-center gap-2">
          <Wallet className="w-4 h-4 text-[#D4AF37]" /> Pagos
          {/* El estado se deriva de las transacciones; nadie lo edita. */}
          <span
            className={`text-[11px] font-semibold px-2.5 py-1 rounded-full ${
              situacionPago === "pagado"
                ? "bg-emerald-100 text-emerald-700"
                : situacionPago === "parcial"
                  ? "bg-amber-100 text-amber-700"
                  : situacionPago === "pendiente"
                    ? "bg-gray-100 text-gray-500"
                    : "bg-red-100 text-red-600"
            }`}
          >
            {NOMBRE_ESTADO_PAGO[situacionPago]}
          </span>
        </h2>

        <div className="grid grid-cols-3 gap-3 text-center mb-5">
          <div className="bg-gray-50 rounded-xl py-3">
            <p className="text-[10px] uppercase tracking-wider text-gray-400 font-semibold">Precio</p>
            <p className="text-sm font-bold text-gray-900">{formatoDOP(pedido.precio)}</p>
          </div>
          <div className="bg-emerald-50 rounded-xl py-3">
            <p className="text-[10px] uppercase tracking-wider text-emerald-600 font-semibold">Abonado</p>
            <p className="text-sm font-bold text-emerald-700">{formatoDOP(abonado)}</p>
          </div>
          <div className={`${saldo <= 0 ? "bg-gray-50" : "bg-amber-50"} rounded-xl py-3`}>
            <p className="text-[10px] uppercase tracking-wider text-amber-600 font-semibold">Pendiente</p>
            <p className="text-sm font-bold text-amber-700">{formatoDOP(Math.max(saldo, 0))}</p>
          </div>
        </div>

        {dinero.reembolsado > 0 && (
          <p className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2 mb-4">
            Se han reembolsado {formatoDOP(dinero.reembolsado)} (ya descontados del abonado).
          </p>
        )}

        {/* Cobro guiado: el enlace /pagar y los reportes del cliente */}
        <div className="mb-5">
          <CobroPedido
            pedidoId={pedido.id}
            nombreCliente={cliente.nombre}
            saldo={Math.max(saldo, 0)}
            token={tokenCobro}
            urlBase={urlBase}
            reportes={reportesParaRevisar}
          />
        </div>

        {pagos.length > 0 && (
          <ul className="divide-y divide-gray-100 mb-5">
            {pagos.map((pago) => (
              <li key={pago.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                {/* Un pago anulado se enseña tachado con su motivo: el
                    dinero mal anotado no desaparece, se ve corregido. */}
                <div className={pagoActivo(pago) ? "" : "opacity-60"}>
                  <span
                    className={`font-semibold ${
                      !pagoActivo(pago)
                        ? "text-gray-400 line-through"
                        : pago.tipo === "reembolso"
                          ? "text-red-600"
                          : "text-gray-900"
                    }`}
                  >
                    {pago.tipo === "reembolso" ? "−" : ""}{formatoDOP(pago.monto)}
                  </span>
                  {pago.tipo !== "pago" && (
                    <span className="text-[10px] uppercase tracking-wider text-gray-400 ml-1.5">
                      {pago.tipo}
                    </span>
                  )}
                  <span className="text-gray-400 text-xs ml-2">
                    {formatoFecha(pago.fecha_efectiva ?? pago.fecha)}
                    {pago.metodo ? ` · ${pago.metodo}` : ""}
                    {pago.referencia ? ` · ref. ${pago.referencia}` : ""}
                    {pago.nota ? ` · ${pago.nota}` : ""}
                  </span>
                  {(pago.usuario_email || comprobantes.has(pago.id)) && (
                    <span className="block text-[11px] text-gray-400 mt-0.5">
                      {pago.usuario_email ? `anotó ${pago.usuario_email}` : ""}
                      {pago.usuario_email && comprobantes.has(pago.id) ? " · " : ""}
                      {comprobantes.has(pago.id) && (
                        <a
                          href={comprobantes.get(pago.id)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#B08D2A] underline"
                        >
                          Ver comprobante
                        </a>
                      )}
                    </span>
                  )}
                  {!pagoActivo(pago) && (
                    <span className="block text-[11px] text-red-400 mt-0.5">
                      Anulado{pago.motivo_anulacion ? `: ${pago.motivo_anulacion}` : ""}
                    </span>
                  )}
                </div>
                {pagoActivo(pago) && <BotonAnularPago pagoId={pago.id} pedidoId={pedido.id} />}
              </li>
            ))}
          </ul>
        )}

        <form action={registrarPago.bind(null, pedido.id)} className="space-y-2">
          {/* Idempotencia: doble clic = una sola transacción. La clave se
              sortea por render; la base la exige única. */}
          <input type="hidden" name="clave_idempotencia" value={crypto.randomUUID()} />
          <div className="flex flex-wrap gap-2">
            <select name="tipo" className={`${inputBase} w-36`} title="Un reembolso RESTA de la caja">
              <option value="pago">Abono</option>
              <option value="reembolso">Reembolso</option>
              <option value="ajuste">Ajuste</option>
            </select>
            <input
              name="monto" type="number" min="1" step="50" required placeholder="Monto RD$"
              className={`${inputBase} w-32`}
            />
            <select name="metodo" className={`${inputBase} w-40`}>
              <option value="">Método…</option>
              <option value="transferencia">Transferencia</option>
              <option value="efectivo">Efectivo</option>
              <option value="zelle">Zelle</option>
              <option value="paypal">PayPal</option>
              <option value="tarjeta">Tarjeta</option>
            </select>
            <input
              name="referencia" placeholder="Referencia (nº transferencia)"
              className={`${inputBase} flex-1 min-w-40`}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="flex items-center gap-2 text-xs text-gray-500">
              Fecha efectiva
              <input
                name="fecha_efectiva" type="date"
                title="Cuándo ENTRÓ el dinero (vacío = hoy)"
                className={`${inputBase} w-40`}
              />
            </label>
            <label className="flex items-center gap-2 text-xs text-gray-500 flex-1 min-w-48">
              Comprobante
              <input
                name="comprobante" type="file" accept=".jpg,.jpeg,.png,.webp,.pdf"
                className="text-xs text-gray-500 file:mr-2 file:rounded-lg file:border file:border-gray-200 file:bg-white file:px-3 file:py-1.5 file:text-xs file:text-gray-700"
              />
            </label>
            <input name="nota" placeholder="Nota (opcional; si fue USD, di el monto original)" className={`${inputBase} flex-1 min-w-40`} />
            <button
              type="submit"
              className="bg-[#0D0D0F] text-white text-xs font-semibold px-5 py-2.5 rounded-xl hover:bg-black transition-colors"
            >
              Registrar
            </button>
          </div>
        </form>
      </div>

      {/* Entrega y notas */}
      <div className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm">
        <h2 className="font-serif text-lg text-gray-900 mb-4 flex items-center gap-2">
          <Link2 className="w-4 h-4 text-[#D4AF37]" /> Entrega y notas
        </h2>
        <form action={guardarFicha.bind(null, pedido.id)} className="space-y-4">
          <div>
            <label htmlFor="url_entregada" className="block text-xs font-semibold text-gray-600 mb-1.5">
              URL de la invitación entregada
            </label>
            <input
              id="url_entregada" name="url_entregada" type="url"
              defaultValue={pedido.url_entregada ?? ""}
              placeholder="https://invifty.com/boda-camila-lucas"
              className={inputBase}
            />
          </div>
          <div>
            <label htmlFor="notas" className="block text-xs font-semibold text-gray-600 mb-1.5">
              <StickyNote className="w-3.5 h-3.5 inline mr-1 text-[#D4AF37]" />
              Notas internas
            </label>
            <textarea
              id="notas" name="notas" rows={3}
              defaultValue={pedido.notas ?? ""}
              className={`${inputBase} resize-none`}
            />
          </div>
          <button
            type="submit"
            className="bg-white border border-gray-300 hover:border-gray-900 text-gray-900 text-xs font-semibold px-5 py-2.5 rounded-xl transition-colors"
          >
            Guardar cambios
          </button>
        </form>
      </div>

      {/* Zona de peligro: borrar es del propietario y se firma escribiendo */}
      <EliminarPedido
        pedidoId={pedido.id}
        detalles={queSeLleva({
          pagos: pagos.length,
          fotos: archivos.length,
          invitados: numeroInvitados,
          confirmaciones: confirmaciones.length,
          tieneInvitacion: invitacion?.estado === "publicada",
        })}
      />
    </div>
  );
}
