import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Handshake, AlertTriangle } from "lucide-react";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { ahoraEnMs, enlaceDeAgencia } from "@/lib/agencias";
import { cargarDemosDeAgencias } from "@/lib/cargar-demos-agencia";
import { hoyEnRD } from "@/lib/fechas";
import DemosDeLaAgencia from "@/components/panel/DemosDeLaAgencia";
import { cargarDatosDeReporte } from "@/lib/cargar-reporte";
import { describirPeriodo, resolverPeriodo } from "@/lib/periodos";
import { DIAS_INACTIVIDAD, rankingDeAgencias } from "@/lib/reporte-canales";
import { formatoDOP, formatoFecha, nombreEstado, PLANES, TIPOS_EVENTO } from "@/lib/planes";
import { economiaDeAgencia } from "@/lib/ganancias";
import { UMBRAL_CUPOS_BAJOS } from "@/lib/alertas";
import { desglosePorPlan, estadoDeCuenta, estadoDeCupoDePedido, esPlan, saldosPorPlan, usaCupos, type Movimiento } from "@/lib/cupos";
import { FormularioPaquete, FormularioAbono, FormularioCortesia, FormularioAjuste, FormularioModelo } from "@/components/panel/FormulariosDeCupos";
import BotonAnularCupo from "@/components/panel/BotonAnularCupo";
import AccesoAgencia from "@/components/panel/AccesoAgencia";
import { todasLasFilas } from "@/lib/paginar";
import SolicitudesCupos, { type SolicitudFila } from "@/components/panel/SolicitudesCupos";
import { urlBase } from "@/lib/url";
import SelectorPeriodo from "@/components/panel/SelectorPeriodo";
import InsigniaCanal from "@/components/panel/InsigniaCanal";
import type { EstadoPedido, Plan, TipoEvento } from "@/lib/tipos";
import { PRECIO_MAYORISTA_SUGERIDO } from "@/config/mayorista";

export const dynamic = "force-dynamic";

/**
 * FICHA DE UNA AGENCIA
 * =====================
 * Todo lo de una agencia en un sitio: cuánto trae, cuánto ha cobrado, en qué
 * estado están sus clientes, sus CUPOS por plan, su estado de cuenta con
 * Invifty y el libro de movimientos. «Entrar como la agencia» llega con el
 * portal (Fase 6) y aquí se dice claro en vez de fingirlo.
 */

type FilaPaquete = { id: string; plan: string; cantidad: number; precio_unitario: number; total: number; estado: string; nota: string | null; creado_en: string; motivo_anulacion: string | null };
type FilaAbono = { id: string; monto: number; metodo: string | null; referencia: string | null; fecha_efectiva: string | null; creado_en: string; anulado_en: string | null; motivo_anulacion: string | null };
type FilaMov = { plan: string; delta: number; motivo: string; nota: string | null; pedido_id: string | null; autorizado: boolean; creado_en: string };
type FilaPedidoCupo = { id: string; plan: string; estado: string; cupo_plan: string | null; costo_cupo: number | null; precio_venta_agencia: number | null };

const ROTULO_MOVIMIENTO: Record<string, string> = {
  compra: "Compra de paquete", consumo: "Cupo gastado", devolucion: "Cupo devuelto", cambio_plan: "Cambio de plan",
  ajuste: "Ajuste", cortesia: "Cortesía", anulacion_paquete: "Paquete anulado",
};
export default async function FichaDeAgencia({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ periodo?: string; desde?: string; hasta?: string }>;
}) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const q = await searchParams;
  const ahora = ahoraEnMs();
  const periodo = resolverPeriodo(q.periodo ?? "anio", ahora, { desde: q.desde, hasta: q.hasta });

  const supabase = await crearClienteServidor();
  const { data: ag } = await supabase.from("agencias").select("id, nombre, codigo, contacto, notas, activa, creado_en, modelo, comision_pct, credito_permitido, limite_credito").eq("id", id).maybeSingle();
  if (!ag) notFound();

  // Cupos y cuenta. Si la migración de cupos no se ha corrido, la ficha sigue sirviendo y lo dice.
  const [rPaq, rAbo, rMov, rPed] = await Promise.all([
    supabase.from("agencia_paquetes").select("id, plan, cantidad, precio_unitario, total, estado, nota, creado_en, motivo_anulacion").eq("agencia_id", id).order("creado_en", { ascending: false }).limit(200),
    supabase.from("agencia_pagos").select("id, monto, metodo, referencia, fecha_efectiva, creado_en, anulado_en, motivo_anulacion").eq("agencia_id", id).order("creado_en", { ascending: false }).limit(200),
    // El libro se lee COMPLETO (de mil en mil): sus saldos son sumas y no pueden salir de una lista recortada.
    todasLasFilas<FilaMov>(() => supabase.from("agencia_movimientos").select("plan, delta, motivo, nota, pedido_id, autorizado, creado_en").eq("agencia_id", id).order("creado_en", { ascending: false }).order("id")),
    todasLasFilas<FilaPedidoCupo>(() => supabase.from("pedidos").select("id, plan, estado, cupo_plan, costo_cupo, precio_venta_agencia").eq("agencia_id", id).order("creado_en", { ascending: false }).order("id"), 5000),
  ]);
  const { data: solicitudesData } = await supabase
    .from("solicitudes_cupos").select("id, plan, cantidad, nota, estado, motivo_rechazo, creado_en, resuelta_en")
    .eq("agencia_id", id).order("creado_en", { ascending: false }).limit(30);
  const { data: cuentaAgencia } = await supabase
    .from("cuentas_agencia").select("estado, email, token_activacion, activacion_expira").eq("agencia_id", id).maybeSingle();
  const sinMigrar = !!(rPaq.error || rAbo.error || rMov.error || rPed.error);
  const paquetes = (rPaq.data ?? []) as FilaPaquete[];
  const abonos = (rAbo.data ?? []) as FilaAbono[];
  const libro = (rMov.data ?? []) as FilaMov[];
  const pedidosCupo = new Map(((rPed.data ?? []) as FilaPedidoCupo[]).map((p) => [p.id, p]));
  const movs: Movimiento[] = libro.filter((m) => esPlan(m.plan)).map((m) => ({ plan: m.plan as Movimiento["plan"], delta: m.delta, motivo: m.motivo as Movimiento["motivo"], pedidoId: m.pedido_id }));
  const desglose = desglosePorPlan(movs);
  const saldos = saldosPorPlan(movs);
  const credito = { permitido: ag.credito_permitido === true, limite: Number(ag.limite_credito ?? 0) };
  const conCupos = usaCupos(ag.modelo as string, libro.length);
  const cuenta = estadoDeCuenta(
    paquetes.map((p) => ({ cantidad: Number(p.cantidad), precioUnitario: Number(p.precio_unitario), estado: p.estado })),
    abonos.map((a) => ({ monto: Number(a.monto), anuladoEn: a.anulado_en }))
  );
  const economia = economiaDeAgencia({
    paquetes: paquetes.filter((p) => p.estado === "activo").map((p) => ({ cantidad: Number(p.cantidad), precioUnitario: Number(p.precio_unitario) })),
    consumos: [...pedidosCupo.values()].filter((p) => esPlan(p.cupo_plan)).map((p) => ({
      costoCupo: Number(p.costo_cupo ?? 0), precioVenta: p.precio_venta_agencia === null ? null : Number(p.precio_venta_agencia),
    })),
  });
  // Lo regalado (cortesías) y lo que valdría a precio de lista: para saber cuánto cuesta ser generoso.
  const regalos = libro.filter((m) => m.motivo === "cortesia" && esPlan(m.plan) && m.delta > 0).reduce(
    (a, m) => ({ cantidad: a.cantidad + m.delta, valor: a.valor + m.delta * PRECIO_MAYORISTA_SUGERIDO[m.plan as Plan] }),
    { cantidad: 0, valor: 0 }
  );
  const bajos = desglose.filter((d) => conCupos && d.disponibles <= UMBRAL_CUPOS_BAJOS && (d.recibidos > 0 || d.disponibles < 0));

  const datos = await cargarDatosDeReporte(supabase);
  const delAgencia = datos.pedidos.filter((p) => p.agenciaId === id);
  const [fila] = rankingDeAgencias({
    agenciaIds: [id],
    pedidos: datos.pedidos.map((p) => ({ id: p.id, agenciaId: p.agenciaId, estado: p.estado, creadoEn: p.creadoEn })),
    pagos: datos.pagos, desde: periodo.desde, hasta: periodo.hasta, ahoraMs: ahora,
  });

  const ids = delAgencia.slice(0, 200).map((p) => p.id);
  const { data: nombresData } = ids.length ? await supabase.from("pedidos").select("id, clientes(nombre)").in("id", ids) : { data: [] };
  const nombreDe = new Map(((nombresData ?? []) as unknown as { id: string; clientes: { nombre: string } | null }[]).map((x) => [x.id, x.clientes?.nombre ?? "—"]));

  // Las demos que se le han hecho: si la migración aún no se corrió, simplemente no se muestran.
  const { demos: demosDeLaAgencia, error: errorDeDemos } = await cargarDemosDeAgencias(supabase, { agenciaId: id });

  return (
    <div className="space-y-6 max-w-5xl">
      <Link href="/panel/agencias" className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-900"><ArrowLeft className="w-3.5 h-3.5" /> Agencias</Link>
      <div>
        <h1 className="font-serif text-3xl text-gray-900 flex items-center gap-3">
          <Handshake className="w-7 h-7 text-[#D4AF37]" /> {ag.nombre as string}
          {ag.activa !== true && <span className="text-xs bg-gray-200 text-gray-600 rounded-full px-2.5 py-1">En pausa</span>}
          {fila?.inactiva && ag.activa === true && <span className="text-xs bg-amber-100 text-amber-800 rounded-full px-2.5 py-1">Inactiva +{DIAS_INACTIVIDAD} días</span>}
        </h1>
        <p className="text-sm text-gray-500 mt-1">
          Enlace: <code className="font-mono text-xs break-all">{enlaceDeAgencia(urlBase(), ag.codigo as string)}</code>
          {ag.contacto ? ` · ${ag.contacto as string}` : ""}
        </p>
        {ag.notas && <p className="text-xs text-gray-500 mt-1">Notas: {ag.notas as string}</p>}
      </div>

      <Link href={`/panel/agencias/${id}/historial`} className="inline-flex items-center gap-2 min-h-11 px-4 rounded-xl bg-white hover:bg-gray-50 border border-gray-200 text-gray-800 text-sm font-semibold ml-2">
        🕑 Historial y saldo a una fecha
      </Link>
      <Link href={`/agencia/ver/${id}`} className="inline-flex items-center gap-2 min-h-11 px-4 rounded-xl bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-900 text-sm font-semibold">
        👁 Entrar como la agencia (solo lectura)
      </Link>

      <AccesoAgencia
        agenciaId={id}
        nombreAgencia={ag.nombre as string}
        emailSugerido={(ag.contacto as string | null)?.includes("@") ? (ag.contacto as string) : ""}
        cuenta={cuentaAgencia as { estado: string; email: string; token_activacion: string | null; activacion_expira: string | null } | null}
        urlBase={urlBase()}
      />

      <SelectorPeriodo base={`/panel/agencias/${id}`} actual={periodo.id} desde={q.desde} hasta={q.hasta} />
      <p className="text-xs text-gray-400">{describirPeriodo(periodo)}</p>

      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
        {[
          ["Pedidos (siempre)", String(fila?.pedidos ?? 0)], ["Pedidos en el periodo", String(fila?.pedidosEnPeriodo ?? 0)],
          ["Cobrado en el periodo", formatoDOP(fila?.ingreso ?? 0)], ["Con formulario completo", String(fila?.conFormulario ?? 0)],
          ["Sin avanzar (+7 días)", `${fila?.estancados ?? 0}${fila?.abandonoPct != null ? ` (${fila.abandonoPct} %)` : ""}`],
          ["Último pedido", fila?.ultimoPedido ? `hace ${fila.diasSinPedidos} día${fila.diasSinPedidos === 1 ? "" : "s"}` : "nunca"],
        ].map(([t, v]) => (
          <div key={t} className="bg-white border border-gray-100 rounded-xl p-4 shadow-sm"><dt className="text-[11px] text-gray-400">{t}</dt><dd className="text-lg font-bold text-gray-900 tabular-nums mt-0.5">{v}</dd></div>
        ))}
      </dl>

      {sinMigrar && (
        <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
          Falta correr la migración <code>20261212090000_agencias-cupos</code> en Supabase: sin ella no hay cupos ni estado de cuenta.
        </p>
      )}

      {!sinMigrar && (
        <>
          <SolicitudesCupos solicitudes={(solicitudesData ?? []) as SolicitudFila[]} />

          <section aria-label="Cupos por plan" className="bg-white border border-gray-100 rounded-2xl shadow-sm p-5 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="font-serif text-lg text-gray-900">Cupos por plan</h2>
              <span className="text-[11px] text-gray-400">
                Modelo: {ag.modelo === "comision" ? `comisión${ag.comision_pct != null ? ` (${ag.comision_pct} %)` : ""}` : ag.modelo === "mixto" ? "mixto" : "cupos prepagados"}
                {credito.permitido ? ` · puede deber hasta ${credito.limite}` : ""}
              </span>
            </div>
            {!conCupos && (
              <p className="text-xs text-gray-500 bg-gray-50 rounded-xl px-3 py-2">
                {ag.modelo === "comision"
                  ? "Esta agencia trabaja por comisión: sus ventas no gastan cupos."
                  : "Todavía no tiene paquetes: sus ventas no gastan cupos ni se bloquean. Registra su primer paquete para empezar a llevar la cuenta."}
              </p>
            )}
            {bajos.length > 0 && (
              <p role="status" className="flex items-start gap-2 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-px" aria-hidden />
                <span>
                  Cupos bajos: {bajos.map((d) => `${PLANES[d.plan]?.nombre ?? d.plan} (${d.disponibles})`).join(", ")}. Conviene ofrecerle otro paquete;
                  con 0 cupos, sus pedidos nuevos quedan <strong>pendientes de aprobación</strong>.
                </span>
              </p>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-[11px] uppercase tracking-wide text-gray-400 text-left"><th className="py-2 pr-3">Plan</th><th className="px-3 py-2 text-right">Recibidos</th><th className="px-3 py-2 text-right">Gastados</th><th className="px-3 py-2 text-right">Disponibles</th></tr></thead>
                <tbody className="divide-y divide-gray-50">
                  {desglose.map((d) => (
                    <tr key={d.plan}>
                      <td className="py-2 pr-3 font-semibold text-gray-900">{PLANES[d.plan]?.nombre ?? d.plan}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-gray-600">{d.recibidos}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-gray-600">{d.usados}</td>
                      <td className={`px-3 py-2 text-right tabular-nums font-bold ${d.disponibles < 0 ? "text-red-700" : d.disponibles <= UMBRAL_CUPOS_BAJOS && conCupos && d.recibidos > 0 ? "text-amber-700" : "text-gray-900"}`}>{d.disponibles}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-gray-400">El cupo se gasta al confirmar el pago y enviar el formulario; vuelve solo si el pedido se cancela antes de empezar el diseño. No caducan.</p>
          </section>

          <section aria-label="Estado de cuenta" className="space-y-3">
            <h2 className="font-serif text-lg text-gray-900">Estado de cuenta</h2>
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
              {[
                ["Comprado en paquetes", formatoDOP(cuenta.comprado)],
                ["Abonado", formatoDOP(cuenta.abonado)],
                [cuenta.saldoAFavor > 0 ? "Saldo a favor" : "Por pagar", formatoDOP(cuenta.saldoAFavor > 0 ? cuenta.saldoAFavor : cuenta.porPagar)],
                ["Ya ganado por Invifty (cupos gastados)", formatoDOP(economia.devengado)],
                ["Cobrado por adelantado, sin ganar aún", formatoDOP(economia.porDevengar)],
                ["Lo que declara haber vendido", formatoDOP(economia.ventasDeclaradas)],
                ["Ganancia de la agencia", formatoDOP(economia.gananciaAgencia)],
                ["Margen de la agencia", economia.margenAgenciaPct === null ? "—" : `${economia.margenAgenciaPct} %`],
              ].map(([t, v]) => (
                <div key={t} className="bg-white border border-gray-100 rounded-xl p-4 shadow-sm"><dt className="text-[11px] text-gray-400">{t}</dt><dd className="text-lg font-bold text-gray-900 tabular-nums mt-0.5">{v}</dd></div>
              ))}
            </dl>
            <p className="text-[11px] text-gray-400">
              «Ya ganado» cuenta solo los cupos gastados (devengado); lo cobrado por adelantado que aún no se gasta es un pasivo, no ganancia.
              El descuento mayorista no es un costo del canal. La ganancia de la agencia solo cuenta pedidos con precio de venta anotado.
            </p>
          </section>

          {regalos.cantidad > 0 && (
            <p className="text-sm bg-[#FBF6E6] border border-[#EBDDB0] text-[#7A5F14] rounded-xl px-4 py-3">
              🎁 Le has regalado <strong>{regalos.cantidad}</strong> {regalos.cantidad === 1 ? "invitación" : "invitaciones"} en total
              (valen unos <strong>{formatoDOP(regalos.valor)}</strong> a precio de lista). Se le gastan primero y le salen gratis.
            </p>
          )}

          <section aria-label="Registrar movimientos" className="grid lg:grid-cols-2 gap-4">
            <FormularioPaquete agenciaId={id} />
            <FormularioAbono agenciaId={id} />
            <FormularioCortesia agenciaId={id} />
            <FormularioAjuste agenciaId={id} />
            <FormularioModelo agenciaId={id} modelo={ag.modelo as string} comisionPct={ag.comision_pct === null ? null : Number(ag.comision_pct)} creditoPermitido={credito.permitido} limiteCredito={credito.limite} />
          </section>

          <section aria-label="Paquetes y abonos" className="grid lg:grid-cols-2 gap-4">
            <div className="bg-white border border-gray-100 rounded-2xl shadow-sm p-5">
              <h2 className="font-serif text-lg text-gray-900">Paquetes</h2>
              <ul className="mt-3 divide-y divide-gray-50 text-sm">
                {paquetes.length === 0 && <li className="py-3 text-xs text-gray-400">Sin paquetes todavía.</li>}
                {paquetes.map((p) => (
                  <li key={p.id} className={`py-2.5 flex items-start justify-between gap-3 ${p.estado === "anulado" ? "text-gray-400 line-through" : ""}`}>
                    <span>
                      <strong className="text-gray-900 no-underline">{p.cantidad} × {PLANES[p.plan as Plan]?.nombre ?? p.plan}</strong>
                      <span className="text-gray-500"> a {formatoDOP(Number(p.precio_unitario))} = {formatoDOP(Number(p.total))}</span>
                      <span className="block text-[11px] text-gray-400">{formatoFecha(p.creado_en)}{p.nota ? ` · ${p.nota}` : ""}{p.estado === "anulado" && p.motivo_anulacion ? ` · Anulado: ${p.motivo_anulacion}` : ""}</span>
                    </span>
                    {p.estado === "activo" && <BotonAnularCupo tipo="paquete" id={p.id} />}
                  </li>
                ))}
              </ul>
            </div>
            <div className="bg-white border border-gray-100 rounded-2xl shadow-sm p-5">
              <h2 className="font-serif text-lg text-gray-900">Abonos</h2>
              <ul className="mt-3 divide-y divide-gray-50 text-sm">
                {abonos.length === 0 && <li className="py-3 text-xs text-gray-400">Sin abonos todavía.</li>}
                {abonos.map((a) => (
                  <li key={a.id} className={`py-2.5 flex items-start justify-between gap-3 ${a.anulado_en ? "text-gray-400 line-through" : ""}`}>
                    <span>
                      <strong className="text-gray-900 no-underline">{formatoDOP(Number(a.monto))}</strong>
                      <span className="text-gray-500">{a.metodo ? ` · ${a.metodo}` : ""}{a.referencia ? ` · ${a.referencia}` : ""}</span>
                      <span className="block text-[11px] text-gray-400">{formatoFecha(a.fecha_efectiva ?? a.creado_en)}{a.anulado_en && a.motivo_anulacion ? ` · Anulado: ${a.motivo_anulacion}` : ""}</span>
                    </span>
                    {!a.anulado_en && <BotonAnularCupo tipo="abono" id={a.id} />}
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <section aria-label="Libro de movimientos" className="bg-white border border-gray-100 rounded-2xl shadow-sm overflow-x-auto">
            <h2 className="font-serif text-lg text-gray-900 px-5 pt-5">Libro de movimientos</h2>
            <p className="text-[11px] text-gray-400 px-5 mt-1">Solo se agrega: un error se corrige con un movimiento contrario. Últimos 50.</p>
            <table className="w-full text-sm mt-3">
              <thead><tr className="text-[11px] uppercase tracking-wide text-gray-400 text-left"><th className="px-5 py-2">Fecha</th><th className="px-3 py-2">Qué pasó</th><th className="px-3 py-2">Plan</th><th className="px-3 py-2 text-right">Cupos</th><th className="px-3 py-2">Nota</th></tr></thead>
              <tbody className="divide-y divide-gray-50">
                {libro.length === 0 && <tr><td colSpan={5} className="px-5 py-6 text-center text-xs text-gray-400">El libro está vacío.</td></tr>}
                {libro.slice(0, 50).map((m, i) => (
                  <tr key={i}>
                    <td className="px-5 py-2 text-gray-500 whitespace-nowrap">{formatoFecha(m.creado_en)}</td>
                    <td className="px-3 py-2 text-gray-700">{ROTULO_MOVIMIENTO[m.motivo] ?? m.motivo}{m.autorizado ? " (autorizado sin cupo)" : ""}</td>
                    <td className="px-3 py-2 text-gray-600">{PLANES[m.plan as Plan]?.nombre ?? m.plan}</td>
                    <td className={`px-3 py-2 text-right tabular-nums font-semibold ${m.delta < 0 ? "text-red-700" : "text-emerald-700"}`}>{m.delta > 0 ? `+${m.delta}` : m.delta}</td>
                    <td className="px-3 py-2 text-xs text-gray-500">{m.nota ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}

      {!errorDeDemos && <DemosDeLaAgencia agenciaId={id} demos={demosDeLaAgencia} hoy={hoyEnRD()} ahoraMs={ahora} />}

      <p className="text-[11px] text-gray-400">
        «Entrar como la agencia» abre su portal tal como ella lo ve, en solo lectura y con una franja visible; cada uso queda en la auditoría.
      </p>

      <section className="bg-white border border-gray-100 rounded-2xl shadow-sm overflow-x-auto">
        <h2 className="font-serif text-lg text-gray-900 px-5 pt-5">Sus clientes</h2>
        <table className="w-full text-sm mt-3">
          <thead><tr className="text-[11px] uppercase tracking-wide text-gray-400 text-left"><th className="px-5 py-2">Cliente</th><th className="px-3 py-2">Evento</th><th className="px-3 py-2">Estado</th><th className="px-3 py-2">Canal</th><th className="px-3 py-2">Cupo</th><th className="px-3 py-2">Llegó</th></tr></thead>
          <tbody className="divide-y divide-gray-50">
            {delAgencia.length === 0 && <tr><td colSpan={6} className="px-5 py-6 text-center text-xs text-gray-400">Todavía no ha traído ningún cliente.</td></tr>}
            {delAgencia.slice(0, 200).map((p) => (
              <tr key={p.id}>
                <td className="px-5 py-2.5"><Link href={`/panel/pedidos/${p.id}`} className="font-semibold text-gray-900 hover:underline">{nombreDe.get(p.id) ?? "—"}</Link></td>
                <td className="px-3 py-2.5 text-gray-600">{TIPOS_EVENTO[p.tipoEvento as TipoEvento] ?? "—"} · {PLANES[p.plan as Plan]?.nombre ?? "—"}</td>
                <td className="px-3 py-2.5 text-gray-600">{nombreEstado(p.estado as EstadoPedido)}</td>
                <td className="px-3 py-2.5"><InsigniaCanal canal={p.canal} detalle={null} compacta /></td>
                <td className="px-3 py-2.5 text-xs">{(() => {
                  const c = pedidosCupo.get(p.id);
                  const e = estadoDeCupoDePedido({ usaCupos: conCupos && !sinMigrar, cupoPlan: c?.cupo_plan ?? null, costoCupo: c?.costo_cupo == null ? null : Number(c.costo_cupo), plan: p.plan ?? "", estado: p.estado, saldos, credito });
                  if (e.tipo === "gastado") return <span className="text-gray-700">Gastado{e.costo !== null ? ` · ${formatoDOP(e.costo)}` : ""}</span>;
                  if (e.tipo === "pendiente") return <span className="text-amber-800 bg-amber-50 rounded-full px-2 py-0.5">Pendiente de aprobación</span>;
                  if (e.tipo === "por_gastar") return <span className="text-gray-400">Por gastar</span>;
                  return <span className="text-gray-300">—</span>;
                })()}</td>
                <td className="px-3 py-2.5 text-gray-500">{formatoFecha(p.creadoEn)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
