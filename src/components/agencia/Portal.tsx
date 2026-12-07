import Link from "next/link";
import { AlertTriangle, Info, Download } from "lucide-react";
import { PLANES, TIPOS_EVENTO, ORDEN_TIPOS_EVENTO, formatoDOP, formatoFecha } from "@/lib/planes";
import { PLANES_CUPO, saldosPorPlan, usaCupos, esPlan } from "@/lib/cupos";
import { ESTADO_SOLICITUD, planesParaVender } from "@/lib/venta-agencia";
import {
  cuentaDeAgencia, cuposDelPortal, estadoParaAgencia, filtrarInvitaciones, gananciaPorMes, gananciaPorPlan,
  nombreDeMes, resumenDelPortal, rotuloMovimiento, totalGanancia, ventasDeAgencia, cuposTexto, usadosDeTexto, regalosDeLaAgencia,
  type DatosPortal, type FiltroInvitaciones, type TonoEstado,
} from "@/lib/portal-agencia";
import { enlaceWhatsAppSoporte } from "@/config/contacto";
import type { Plan, TipoEvento } from "@/lib/tipos";
import SolicitarCupos from "./SolicitarCupos";
import NuevaVenta from "./NuevaVenta";
import EditarPrecioVenta from "./EditarPrecioVenta";
import FormularioAvisos from "./FormularioAvisos";
import EnlaceAgencia from "./EnlaceAgencia";
import BotonImprimir from "@/components/panel/BotonImprimir";
import BotonInstalar from "@/components/BotonInstalar";

/**
 * LAS PANTALLAS DEL PORTAL DE LA AGENCIA (v1: ver y controlar)
 * =============================================================
 * Un solo componente que sirve a dos puertas con los MISMOS números: el portal
 * de la agencia (`/agencia`, datos de sus vistas) y la vista de soporte
 * «entrar como la agencia» (`/panel/agencias/<id>/ver`, solo lectura). Solo
 * muestra lo que la tarjeta 0.5 permite: nada de respuestas del formulario,
 * fotos, invitados, pagos del cliente, notas internas ni teléfonos.
 */

const nombrePlan = (p: string) => PLANES[p as Plan]?.nombre ?? p;
const nombreEvento = (t: string) => TIPOS_EVENTO[t as TipoEvento] ?? t;

const TONOS: Record<TonoEstado, string> = {
  espera: "bg-amber-50 text-amber-800 border-amber-200",
  trabajo: "bg-sky-50 text-sky-800 border-sky-200",
  revision: "bg-violet-50 text-violet-800 border-violet-200",
  listo: "bg-emerald-50 text-emerald-800 border-emerald-200",
  cerrado: "bg-gray-100 text-gray-600 border-gray-200",
};
const ETIQUETA_TONO: Record<TonoEstado, string> = {
  espera: "Esperando al cliente", trabajo: "En trabajo", revision: "En revisión", listo: "Listas", cerrado: "Cerradas",
};

function Insignia({ estado, invitacion }: { estado: string; invitacion: string | null }) {
  const e = estadoParaAgencia(estado, invitacion);
  return <span className={`inline-block text-[11px] font-medium border rounded-full px-2.5 py-0.5 ${TONOS[e.tono]}`}>{e.texto}</span>;
}

function Tarjeta({ titulo, valor, nota, alerta }: { titulo: string; valor: string; nota?: string; alerta?: boolean }) {
  return (
    <div className={`rounded-2xl border p-4 shadow-sm ${alerta ? "bg-amber-50 border-amber-200" : "bg-white border-gray-100"}`}>
      <dt className="text-[11px] text-gray-500">{titulo}</dt>
      {/* Las cifras largas (RD$ 123,456) se achican en el celular en vez de partirse en dos renglones. */}
      <dd className={`font-bold tabular-nums mt-0.5 text-gray-900 whitespace-nowrap sm:text-2xl ${valor.length > 9 ? "text-lg" : "text-2xl"}`}>{valor}</dd>
      {nota && <p className="text-[11px] text-gray-500 mt-1">{nota}</p>}
    </div>
  );
}

const Titulo = ({ children, sub }: { children: React.ReactNode; sub?: string }) => (
  <div className="mb-5">
    <h1 className="font-serif text-2xl sm:text-3xl text-gray-900">{children}</h1>
    {sub && <p className="text-sm text-gray-500 mt-1">{sub}</p>}
  </div>
);

/* ---------------- RESUMEN ---------------- */

function Resumen({ datos, base, ahoraMs, soloLectura }: { datos: DatosPortal; base: string; ahoraMs: number; soloLectura: boolean }) {
  const r = resumenDelPortal(datos, ahoraMs);
  const mes = nombreDeMes(new Date(ahoraMs).toISOString().slice(0, 7));
  const sinNada = datos.pedidos.length === 0;
  return (
    <div className="space-y-6">
      <Titulo sub={`Así va ${datos.agencia.nombre} en ${mes}.`}>Resumen</Titulo>

      {sinNada && (
        <div className="bg-white border border-gray-100 rounded-2xl p-6 text-center shadow-sm">
          <p className="font-serif text-lg text-gray-900">Todavía no tienes invitaciones vendidas</p>
          <p className="text-sm text-gray-500 mt-1">Comparte tu enlace con tus clientes: cuando elijan su plantilla aparecerán aquí.</p>
          <Link href={`${base}/enlace`} className="inline-flex items-center justify-center mt-4 min-h-11 px-5 rounded-xl bg-[#0D0D0F] text-white text-sm font-semibold">Ver mi enlace</Link>
        </div>
      )}

      {!soloLectura && <BotonInstalar nombre="Invifty Agencias" />}

      {!soloLectura && (
        <Link href={`${base}/nueva-venta`} className="hidden md:inline-flex items-center justify-center min-h-11 px-5 rounded-xl bg-[#0D0D0F] text-white text-sm font-semibold">
          + Registrar una venta
        </Link>
      )}

      <section aria-label="Cupos disponibles">
        <h2 className="text-xs uppercase tracking-[0.15em] text-gray-400 font-semibold mb-2">Cupos disponibles por plan</h2>
        <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {r.cupos.planes.map((p) => (
            <Tarjeta
              key={p.plan} titulo={nombrePlan(p.plan)} valor={String(p.disponibles)} alerta={p.bajo}
              nota={p.recibidos === 0 ? "Sin paquetes de este plan" : p.sinCupos ? "Sin cupos: pide más" : p.bajo ? "Quedan pocos" : usadosDeTexto(p.usados, p.recibidos)}
            />
          ))}
        </dl>
      </section>

      <Regalos movs={datos.movimientos} />

      <section aria-label="Este mes">
        <h2 className="text-xs uppercase tracking-[0.15em] text-gray-400 font-semibold mb-2">Este mes</h2>
        <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Tarjeta titulo="Invitaciones vendidas" valor={String(r.vendidasEsteMes)} />
          <Tarjeta titulo="Tu ganancia" valor={formatoDOP(r.gananciaEsteMes)} nota={r.sinPrecioEsteMes > 0 ? `${r.sinPrecioEsteMes} sin precio de venta anotado` : undefined} />
          <Tarjeta titulo="En proceso" valor={String(r.enCurso)} />
          <Tarjeta titulo="Publicadas" valor={String(r.publicadas)} />
        </dl>
      </section>

      <section aria-label="Lo que requiere tu atención" className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm">
        <h2 className="font-serif text-lg text-gray-900">Lo que requiere tu atención</h2>
        {r.atencion.length === 0 ? (
          <p className="text-sm text-gray-500 mt-2">Todo en orden. No hay nada pendiente de tu lado.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {r.atencion.map((a) => (
              <li key={a.clave}>
                <Link href={`${base}/${a.ruta}`} className={`flex items-start gap-2 text-sm rounded-xl px-3 py-2.5 min-h-11 border ${a.nivel === "aviso" ? "bg-amber-50 border-amber-200 text-amber-900" : "bg-gray-50 border-gray-100 text-gray-700"}`}>
                  {a.nivel === "aviso" ? <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden /> : <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden />}
                  <span>{a.texto}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ---------------- INVITACIONES ---------------- */

const selectCampo = "border border-gray-200 focus:border-[#D4AF37] rounded-xl px-3 py-2 text-base sm:text-sm bg-white focus:outline-none min-h-11";

function Invitaciones({ datos, base, filtros }: { datos: DatosPortal; base: string; filtros: FiltroInvitaciones }) {
  const ventas = new Map(ventasDeAgencia(datos).map((v) => [v.pedidoId, v]));
  const lista = filtrarInvitaciones(datos.pedidos, filtros);
  const MAX = 100;
  return (
    <div className="space-y-5">
      <Titulo sub={`${datos.pedidos.length} en total.`}>Mis invitaciones</Titulo>
      <form method="get" action={`${base}/invitaciones`} className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm grid grid-cols-2 lg:grid-cols-5 gap-3 items-end" role="search">
        <div className="col-span-2 lg:col-span-1">
          <label htmlFor="f-q" className="block text-xs font-semibold text-gray-600 mb-1">Cliente</label>
          <input id="f-q" name="q" defaultValue={filtros.q ?? ""} placeholder="Buscar por nombre" className={`${selectCampo} w-full`} />
        </div>
        <div>
          <label htmlFor="f-estado" className="block text-xs font-semibold text-gray-600 mb-1">Estado</label>
          <select id="f-estado" name="estado" defaultValue={filtros.estado ?? ""} className={`${selectCampo} w-full`}>
            <option value="">Todos</option>
            {(Object.keys(ETIQUETA_TONO) as TonoEstado[]).map((t) => <option key={t} value={t}>{ETIQUETA_TONO[t]}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="f-plan" className="block text-xs font-semibold text-gray-600 mb-1">Plan</label>
          <select id="f-plan" name="plan" defaultValue={filtros.plan ?? ""} className={`${selectCampo} w-full`}>
            <option value="">Todos</option>
            {PLANES_CUPO.map((p) => <option key={p} value={p}>{nombrePlan(p)}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="f-evento" className="block text-xs font-semibold text-gray-600 mb-1">Evento</label>
          <select id="f-evento" name="evento" defaultValue={filtros.evento ?? ""} className={`${selectCampo} w-full`}>
            <option value="">Todos</option>
            {ORDEN_TIPOS_EVENTO.map((t) => <option key={t} value={t}>{TIPOS_EVENTO[t]}</option>)}
          </select>
        </div>
        <button type="submit" className="min-h-11 rounded-xl bg-[#0D0D0F] text-white text-sm font-semibold px-4">Filtrar</button>
      </form>

      {lista.length === 0 ? (
        <p className="text-sm text-gray-500 bg-white border border-gray-100 rounded-2xl p-6 text-center">
          {datos.pedidos.length === 0 ? "Todavía no hay invitaciones." : "Ninguna invitación coincide con ese filtro."}
        </p>
      ) : (
        <ul className="grid gap-2 lg:grid-cols-2">
          {lista.slice(0, MAX).map((p) => {
            const v = ventas.get(p.id);
            return (
              <li key={p.id}>
                <Link href={`${base}/invitaciones/${p.id}`} className="block bg-white border border-gray-100 hover:border-gray-300 rounded-2xl p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="min-w-0">
                      <p className="font-semibold text-gray-900 truncate">{p.cliente_nombre}</p>
                      <p className="text-xs text-gray-500">{nombreEvento(p.tipo_evento)} · {nombrePlan(p.plan)}{p.fecha_evento ? ` · ${formatoFecha(p.fecha_evento)}` : ""}</p>
                    </div>
                    <Insignia estado={p.estado} invitacion={p.invitacion_estado} />
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-gray-600">
                    <span>Vendida en: <strong className="tabular-nums">{p.precio_venta_agencia === null ? "—" : formatoDOP(Number(p.precio_venta_agencia))}</strong></span>
                    <span>Tu ganancia: <strong className={`tabular-nums ${v?.ganancia != null && v.ganancia < 0 ? "text-red-700" : ""}`}>{v?.ganancia == null ? "—" : formatoDOP(v.ganancia)}</strong></span>
                    {p.invitacion_slug && p.invitacion_estado === "publicada" && <span className="text-emerald-700">Enlace disponible</span>}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {lista.length > MAX && <p className="text-xs text-gray-400">Se muestran las {MAX} más recientes de {lista.length}. Usa el filtro para encontrar una en particular.</p>}
    </div>
  );
}

function DetalleInvitacion({ datos, base, id, urlBase, soloLectura }: { datos: DatosPortal; base: string; id: string; urlBase: string; soloLectura: boolean }) {
  const p = datos.pedidos.find((x) => x.id === id);
  if (!p) {
    return (
      <div className="space-y-3">
        <Titulo>Invitación no encontrada</Titulo>
        <p className="text-sm text-gray-500">No existe o no es de tu agencia.</p>
        <Link href={`${base}/invitaciones`} className="text-sm font-semibold underline">Volver a mis invitaciones</Link>
      </div>
    );
  }
  const e = estadoParaAgencia(p.estado, p.invitacion_estado);
  const venta = ventasDeAgencia(datos).find((v) => v.pedidoId === id);
  const linea = datos.historial.filter((h) => h.pedido_id === id);
  const publicada = p.invitacion_slug && p.invitacion_estado === "publicada";
  return (
    <div className="space-y-5">
      <Link href={`${base}/invitaciones`} className="text-xs text-gray-500 hover:text-gray-900 inline-flex min-h-11 items-center">← Mis invitaciones</Link>
      <Titulo sub={`${nombreEvento(p.tipo_evento)} · Plan ${nombrePlan(p.plan)}${p.fecha_evento ? ` · ${formatoFecha(p.fecha_evento)}` : ""}`}>{p.cliente_nombre}</Titulo>
      <section className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm space-y-3">
        <div className="flex items-center gap-3 flex-wrap"><Insignia estado={p.estado} invitacion={p.invitacion_estado} /></div>
        <p className="text-sm text-gray-600">{e.explicacion}</p>
        {publicada && (
          <p className="text-sm">Enlace de la invitación: <a href={`${urlBase}/i/${p.invitacion_slug}`} target="_blank" rel="noopener noreferrer" className="font-semibold underline break-all">{`${urlBase}/i/${p.invitacion_slug}`}</a></p>
        )}
        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
          <div><dt className="text-[11px] text-gray-400">Vendida en</dt><dd className="font-semibold tabular-nums">{p.precio_venta_agencia === null ? "Sin anotar" : formatoDOP(Number(p.precio_venta_agencia))}</dd></div>
          <div><dt className="text-[11px] text-gray-400">Costo de tu cupo</dt><dd className="font-semibold tabular-nums">{p.cupo_plan ? (Number(p.costo_cupo ?? 0) === 0 ? "🎁 Regalo de Invifty" : formatoDOP(Number(p.costo_cupo))) : "Aún no gastado"}</dd></div>
          <div><dt className="text-[11px] text-gray-400">Tu ganancia</dt><dd className={`font-semibold tabular-nums ${venta?.ganancia != null && venta.ganancia < 0 ? "text-red-700" : ""}`}>{venta?.ganancia == null ? "—" : formatoDOP(venta.ganancia)}</dd></div>
        </dl>
        <p className="text-[11px] text-gray-400">El precio de venta es el que tú declaras; no cambia lo que se cobra a tu cliente.</p>
        {!soloLectura && p.estado !== "cancelado" && (
          <div className="border-t border-gray-100 pt-3">
            <EditarPrecioVenta pedidoId={p.id} valor={p.precio_venta_agencia === null ? null : Number(p.precio_venta_agencia)} costoCupo={p.cupo_plan && p.costo_cupo != null ? Number(p.costo_cupo) : null} />
          </div>
        )}
      </section>
      <section className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm">
        <h2 className="font-serif text-lg text-gray-900">Línea de tiempo</h2>
        <ol className="mt-3 space-y-2 border-l border-gray-200 pl-4">
          <li className="text-sm"><span className="text-gray-400 text-xs block">{formatoFecha(p.creado_en)}</span>Tu cliente eligió su plantilla</li>
          {linea.map((h, i) => (
            <li key={i} className="text-sm"><span className="text-gray-400 text-xs block">{formatoFecha(h.creado_en)}</span>{estadoParaAgencia(h.estado_nuevo, p.invitacion_estado).texto}</li>
          ))}
          {p.publicada_en && <li className="text-sm"><span className="text-gray-400 text-xs block">{formatoFecha(p.publicada_en)}</span>Invitación publicada</li>}
        </ol>
      </section>
    </div>
  );
}

/* ---------------- CUPOS ---------------- */

/** Lo que Invifty le ha regalado: se muestra solo si hay algo. La razón del regalo es interna y no se ve aquí. */
function Regalos({ movs }: { movs: DatosPortal["movimientos"] }) {
  const r = regalosDeLaAgencia(movs);
  if (r.total === 0) return null;
  return (
    <p className="text-sm bg-[#FBF6E6] border border-[#EBDDB0] text-[#7A5F14] rounded-2xl px-4 py-3">
      🎁 Invifty te ha regalado <strong>{r.total} {r.total === 1 ? "invitación" : "invitaciones"}</strong>
      {" "}({r.porPlan.map((f) => `${f.cantidad} ${nombrePlan(f.plan)}`).join(", ")}). Se gastan primero y te salen gratis: toda la venta es ganancia.
    </p>
  );
}

function Cupos({ datos, soloLectura }: { datos: DatosPortal; soloLectura: boolean }) {
  const c = cuposDelPortal(datos.movimientos);
  const hay = c.planes.filter((p) => p.recibidos > 0 || p.disponibles !== 0);
  const bajo = c.planes.find((p) => p.sinCupos) ?? c.planes.find((p) => p.bajo);
  return (
    <div className="space-y-6">
      <Titulo sub="Cuántas invitaciones te quedan de cada plan.">Mis cupos</Titulo>
      <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {c.planes.map((p) => (
          <Tarjeta key={p.plan} titulo={nombrePlan(p.plan)} valor={String(p.disponibles)} alerta={p.bajo}
            nota={p.recibidos === 0 ? "Sin paquetes" : usadosDeTexto(p.usados, p.recibidos)} />
        ))}
      </dl>
      <Regalos movs={datos.movimientos} />
      {datos.agencia.credito_permitido && <p className="text-xs text-gray-500">Tienes crédito: puedes deber hasta {cuposTexto(datos.agencia.limite_credito)}.</p>}

      <section className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm">
        <h2 className="font-serif text-lg text-gray-900">Tus compras</h2>
        {datos.paquetes.length === 0 ? <p className="text-sm text-gray-500 mt-2">Todavía no has comprado paquetes.</p> : (
          <ul className="mt-3 divide-y divide-gray-50 text-sm">
            {datos.paquetes.map((k) => (
              <li key={k.id} className={`py-2.5 flex justify-between gap-3 flex-wrap ${k.estado === "anulado" ? "text-gray-400 line-through" : ""}`}>
                <span><strong className="text-gray-900 no-underline">{k.cantidad} × {nombrePlan(k.plan)}</strong> a {formatoDOP(Number(k.precio_unitario))} c/u</span>
                <span className="tabular-nums">{formatoDOP(Number(k.total))} · {formatoFecha(k.creado_en)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm">
        <h2 className="font-serif text-lg text-gray-900">Movimientos</h2>
        <p className="text-[11px] text-gray-400">Cada cupo gastado, devuelto o comprado. Los cupos no caducan.</p>
        {datos.movimientos.length === 0 ? <p className="text-sm text-gray-500 mt-2">Aún no hay movimientos.</p> : (
          <ul className="mt-3 divide-y divide-gray-50 text-sm">
            {datos.movimientos.slice(0, 60).map((m) => (
              <li key={m.id} className={`py-2.5 flex items-start justify-between gap-3 ${m.motivo === "cortesia" ? "bg-[#FBF6E6] -mx-2 px-2 rounded-lg" : ""}`}>
                <span className="min-w-0">
                  {rotuloMovimiento(m.motivo, m.delta)} · <span className="text-gray-600">{nombrePlan(m.plan)}</span>
                  {m.cliente_nombre && <span className="block text-xs text-gray-500 truncate">{m.cliente_nombre}</span>}
                  <span className="block text-[11px] text-gray-400">{formatoFecha(m.creado_en)}</span>
                </span>
                <span className={`font-semibold tabular-nums ${m.delta < 0 ? "text-red-700" : "text-emerald-700"}`}>{m.delta > 0 ? `+${m.delta}` : m.delta}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm">
        <h2 className="font-serif text-lg text-gray-900">Tus solicitudes de cupos</h2>
        {datos.solicitudes.length === 0 ? <p className="text-sm text-gray-500 mt-2">Todavía no has pedido cupos.</p> : (
          <ul className="mt-3 divide-y divide-gray-50 text-sm">
            {datos.solicitudes.map((s) => {
              const e = ESTADO_SOLICITUD[s.estado] ?? { texto: s.estado, tono: "cerrado" as const };
              return (
                <li key={s.id} className="py-2.5 flex items-start justify-between gap-3 flex-wrap">
                  <span><strong>{s.cantidad} × {nombrePlan(s.plan)}</strong><span className="block text-[11px] text-gray-400">{formatoFecha(s.creado_en)}</span>
                    {s.estado === "rechazada" && s.motivo_rechazo && <span className="block text-xs text-gray-600 mt-0.5">Motivo: {s.motivo_rechazo}</span>}
                  </span>
                  <span className={`text-[11px] font-medium border rounded-full px-2.5 py-0.5 ${e.tono === "espera" ? TONOS.espera : e.tono === "listo" ? TONOS.listo : TONOS.cerrado}`}>{e.texto}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {!soloLectura && <SolicitarCupos planSugerido={bajo?.plan} />}
      {hay.length === 0 && !soloLectura && <p className="text-xs text-gray-500">Cuando el equipo registre tu primer paquete, tus cupos aparecerán aquí.</p>}
    </div>
  );
}

/* ---------------- GANANCIAS ---------------- */

function Ganancias({ datos, base, soloLectura }: { datos: DatosPortal; base: string; soloLectura: boolean }) {
  const ventas = ventasDeAgencia(datos);
  const porMes = gananciaPorMes(ventas);
  const porPlan = gananciaPorPlan(ventas);
  const total = totalGanancia(porMes);
  const max = Math.max(1, ...porMes.map((f) => Math.abs(f.ganancia)));
  const sinPrecio = total.invitaciones - total.conPrecio;
  return (
    <div className="space-y-6">
      <Titulo sub="Lo que vendiste, lo que te costaron tus cupos y lo que ganaste.">Mis ganancias</Titulo>
      <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Tarjeta titulo="Invitaciones vendidas" valor={String(total.invitaciones)} />
        <Tarjeta titulo="Total vendido" valor={formatoDOP(total.vendido)} />
        <Tarjeta titulo="Costo de tus cupos" valor={formatoDOP(total.costo)} />
        <Tarjeta titulo="Tu ganancia" valor={formatoDOP(total.ganancia)} alerta={total.ganancia < 0} />
      </dl>
      <p className="text-xs text-gray-500 bg-white border border-gray-100 rounded-xl px-3 py-2.5">
        El precio de venta es el que tú declaraste. {sinPrecio > 0 ? `${sinPrecio} invitación${sinPrecio === 1 ? "" : "es"} no tiene${sinPrecio === 1 ? "" : "n"} precio anotado y no cuenta${sinPrecio === 1 ? "" : "n"} aquí. ` : ""}
        Si vendes por debajo del costo de tu cupo, se muestra como pérdida.
      </p>

      <section className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h2 className="font-serif text-lg text-gray-900">Por mes</h2>
          {!soloLectura && ventas.length > 0 && (
            <a href={`${base}/ganancias/exportar`} className="inline-flex items-center gap-1.5 text-xs font-semibold border border-gray-200 hover:border-gray-400 rounded-xl px-3 min-h-11 bg-white"><Download className="w-3.5 h-3.5" /> Descargar para Excel</a>
          )}
        </div>
        {porMes.length === 0 ? <p className="text-sm text-gray-500 mt-2">Cuando vendas tu primera invitación verás aquí tus ganancias.</p> : (
          <ul className="mt-3 space-y-3">
            {porMes.map((f) => (
              <li key={f.clave}>
                <div className="flex items-baseline justify-between gap-3 text-sm flex-wrap">
                  <span className="font-medium first-letter:uppercase">{nombreDeMes(f.clave)}</span>
                  <span className="text-xs text-gray-500">{f.invitaciones} vendida{f.invitaciones === 1 ? "" : "s"} · vendido {formatoDOP(f.vendido)} · costo {formatoDOP(f.costo)}</span>
                  <strong className={`tabular-nums ${f.ganancia < 0 ? "text-red-700" : ""}`}>{formatoDOP(f.ganancia)}</strong>
                </div>
                <div className="mt-1 h-2 rounded-full bg-gray-100 overflow-hidden" role="img" aria-label={`Ganancia de ${nombreDeMes(f.clave)}: ${formatoDOP(f.ganancia)}`}>
                  <div className={`h-full rounded-full ${f.ganancia < 0 ? "bg-red-400" : "bg-[#D4AF37]"}`} style={{ width: `${Math.max(2, (Math.abs(f.ganancia) / max) * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {porPlan.length > 0 && (
        <section className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm">
          <h2 className="font-serif text-lg text-gray-900">Por plan</h2>
          <ul className="mt-3 divide-y divide-gray-50 text-sm">
            {porPlan.map((f) => (
              <li key={f.clave} className="py-2.5 flex items-baseline justify-between gap-3 flex-wrap">
                <span className="font-medium">{nombrePlan(f.clave)} <span className="text-xs text-gray-400 font-normal">({f.invitaciones})</span></span>
                <span className="text-xs text-gray-500">vendido {formatoDOP(f.vendido)} · costo {formatoDOP(f.costo)}</span>
                <strong className={`tabular-nums ${f.ganancia < 0 ? "text-red-700" : ""}`}>{formatoDOP(f.ganancia)}</strong>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/* ---------------- ESTADO DE CUENTA ---------------- */

function Cuenta({ datos }: { datos: DatosPortal }) {
  const c = cuentaDeAgencia(datos);
  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <Titulo sub={`${datos.agencia.nombre} · al ${formatoFecha(new Date().toISOString())}`}>Estado de cuenta</Titulo>
        <BotonImprimir />
      </div>
      <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Tarjeta titulo="Comprado en paquetes" valor={formatoDOP(c.comprado)} />
        <Tarjeta titulo="Abonado" valor={formatoDOP(c.abonado)} />
        <Tarjeta titulo={c.saldoAFavor > 0 ? "Saldo a tu favor" : "Por pagar"} valor={formatoDOP(c.saldoAFavor > 0 ? c.saldoAFavor : c.porPagar)} alerta={c.porPagar > 0} />
        <Tarjeta titulo="Cupos gastados (en pesos)" valor={formatoDOP(c.economia.devengado)} nota="Lo que ya usaste de lo comprado" />
      </dl>
      <section className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm">
        <h2 className="font-serif text-lg text-gray-900">Compras</h2>
        {datos.paquetes.length === 0 ? <p className="text-sm text-gray-500 mt-2">Sin compras todavía.</p> : (
          <ul className="mt-3 divide-y divide-gray-50 text-sm">
            {datos.paquetes.map((k) => (
              <li key={k.id} className={`py-2.5 flex justify-between gap-3 flex-wrap ${k.estado === "anulado" ? "text-gray-400 line-through" : ""}`}>
                <span>{formatoFecha(k.creado_en)} · {k.cantidad} × {nombrePlan(k.plan)} a {formatoDOP(Number(k.precio_unitario))}</span>
                <span className="tabular-nums font-semibold">{formatoDOP(Number(k.total))}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm">
        <h2 className="font-serif text-lg text-gray-900">Abonos</h2>
        {datos.abonos.length === 0 ? <p className="text-sm text-gray-500 mt-2">Sin abonos todavía.</p> : (
          <ul className="mt-3 divide-y divide-gray-50 text-sm">
            {datos.abonos.map((a) => (
              <li key={a.id} className={`py-2.5 flex justify-between gap-3 flex-wrap ${a.anulado ? "text-gray-400 line-through" : ""}`}>
                <span>{formatoFecha(a.fecha_efectiva ?? a.creado_en)}{a.metodo ? ` · ${a.metodo}` : ""}{a.referencia ? ` · ${a.referencia}` : ""}{a.anulado ? " · anulado" : ""}</span>
                <span className="tabular-nums font-semibold">{formatoDOP(Number(a.monto))}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="text-[11px] text-gray-400 print:text-gray-500">Para guardar este estado de cuenta en PDF usa el botón «Imprimir / Guardar como PDF» y elige «Guardar como PDF» como impresora.</p>
    </div>
  );
}

/* ---------------- AYUDA ---------------- */

function Ayuda() {
  const wa = enlaceWhatsAppSoporte("Hola, necesito ayuda con mi portal de agencia de Invifty.");
  return (
    <div className="space-y-6">
      <Titulo sub="Cómo funciona todo, en palabras sencillas.">Ayuda</Titulo>
      <section className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm space-y-2 text-sm text-gray-700">
        <h2 className="font-serif text-lg text-gray-900">¿Cómo funciona?</h2>
        <ol className="list-decimal pl-5 space-y-1.5">
          <li>Compartes <strong>tu enlace</strong> (o tu QR) con tus clientes.</li>
          <li>Tu cliente elige su plantilla. Queda registrado a nombre de tu agencia.</li>
          <li>Invifty confirma el plan y el pago con tu cliente y le envía el formulario.</li>
          <li>En ese momento se <strong>gasta un cupo</strong> del plan de esa invitación.</li>
          <li>Diseñamos, tu cliente revisa y publicamos. Tú ves cada paso aquí.</li>
        </ol>
      </section>
      <section className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm space-y-3 text-sm">
        <h2 className="font-serif text-lg text-gray-900">¿Qué significa cada estado?</h2>
        <ul className="space-y-2">
          {["nuevo", "formulario_enviado", "formulario_completado", "en_diseno", "revision_cliente", "activa", "cancelado"].map((s) => {
            const e = estadoParaAgencia(s, s === "activa" ? "publicada" : null);
            return (
              <li key={s} className="flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-3">
                <span className={`self-start text-[11px] font-medium border rounded-full px-2.5 py-0.5 shrink-0 ${TONOS[e.tono]}`}>{e.texto}</span>
                <span className="text-gray-600">{e.explicacion}</span>
              </li>
            );
          })}
        </ul>
      </section>
      <section className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm space-y-2 text-sm text-gray-700">
        <h2 className="font-serif text-lg text-gray-900">¿Cómo se calculan mis ganancias?</h2>
        <p>Tu ganancia por invitación es <strong>lo que tú cobraste a tu cliente menos lo que te costó tu cupo</strong>. El costo de tu cupo es el precio por invitación de tu paquete.</p>
        <p>Ejemplo: compraste un paquete a RD$ 1,500 por invitación y la vendiste en RD$ 2,500 → ganas RD$ 1,000. El precio de venta es el que tú nos indicas; no cambia lo que se cobra a tu cliente.</p>
        <p><strong>🎁 Regalos de Invifty:</strong> a veces te regalamos invitaciones (por tu trabajo, de bienvenida…). Aparecen en tus cupos como «Regalo de Invifty», se gastan primero y no te cuestan nada: cuando vendes una, toda la venta es ganancia.</p>
        <p>Si un cupo no se ha gastado todavía, aún no cuenta como venta. Si el pedido se cancela antes de empezar el diseño, tu cupo vuelve. Los cupos no caducan.</p>
      </section>
      <section className="bg-[#FBF6E6] border border-[#EBDDB0] rounded-2xl p-5 text-sm text-[#7A5F14] space-y-1">
        <h2 className="font-serif text-lg text-gray-900">¿Necesitas ayuda?</h2>
        <p>Escríbenos por WhatsApp y te respondemos. Nunca te pediremos tu contraseña.</p>
        {wa ? <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex items-center min-h-11 font-semibold underline">Escribir por WhatsApp</a> : <p className="font-semibold">Usa el WhatsApp con el que te contactamos.</p>}
      </section>
    </div>
  );
}

/* ---------------- EL ENRUTADOR ---------------- */

export interface PropsPortal {
  ruta: string[];
  datos: DatosPortal;
  /** «/agencia» o «/panel/agencias/<id>/ver». */
  base: string;
  ahoraMs: number;
  /** Soporte: sin botones que escriben ni descargas. */
  soloLectura: boolean;
  urlBase: string;
  filtros: FiltroInvitaciones;
  /** Plantillas por tipo de evento para «Nueva venta» (solo el portal de la agencia las carga). */
  plantillas?: Record<string, { id: string; nombre: string }[]>;
}

export default function Portal({ ruta, datos, base, ahoraMs, soloLectura, urlBase, filtros, plantillas }: PropsPortal) {
  const [seccion, detalle] = ruta;
  switch (seccion ?? "") {
    case "":
      return <Resumen datos={datos} base={base} ahoraMs={ahoraMs} soloLectura={soloLectura} />;
    case "invitaciones":
      return detalle ? <DetalleInvitacion datos={datos} base={base} id={detalle} urlBase={urlBase} soloLectura={soloLectura} /> : <Invitaciones datos={datos} base={base} filtros={filtros} />;
    case "cupos":
      return <Cupos datos={datos} soloLectura={soloLectura} />;
    case "ganancias":
      return <Ganancias datos={datos} base={base} soloLectura={soloLectura} />;
    case "enlace":
      return (
        <div className="space-y-5">
          <Titulo sub="Compártelo con tus clientes: quien elija su plantilla por aquí queda a nombre de tu agencia.">Mi enlace</Titulo>
          <EnlaceAgencia urlBase={urlBase} codigo={datos.agencia.codigo} nombreAgencia={datos.agencia.nombre} />
        </div>
      );
    case "nueva-venta": {
      const movs = datos.movimientos.filter((m) => esPlan(m.plan)).map((m) => ({ plan: m.plan as Plan, delta: m.delta, motivo: m.motivo as never, pedidoId: m.pedido_id }));
      const planes = planesParaVender({
        modelo: datos.agencia.modelo, saldos: saldosPorPlan(movs), usaCupos: usaCupos(datos.agencia.modelo, datos.movimientos.length),
        credito: { permitido: datos.agencia.credito_permitido, limite: datos.agencia.limite_credito },
      });
      return (
        <div className="space-y-5">
          <Titulo sub="Registra a tu cliente y te damos el enlace de su formulario para que se lo mandes.">Nueva venta</Titulo>
          {soloLectura ? (
            <p className="text-sm text-gray-600 bg-white border border-gray-100 rounded-2xl p-5">Estás viendo el portal en modo soporte (solo lectura): aquí la agencia registra sus ventas.</p>
          ) : (
            <NuevaVenta planes={planes} plantillas={plantillas ?? {}} />
          )}
        </div>
      );
    }
    case "avisos":
      return (
        <div className="space-y-5">
          <Titulo sub="Elige qué correos quieres recibir. Los avisos importantes siempre los ves aquí en el portal.">Avisos</Titulo>
          <FormularioAvisos inicial={datos.avisos} soloLectura={soloLectura} />
        </div>
      );
    case "cuenta":
      return <Cuenta datos={datos} />;
    case "ayuda":
      return <Ayuda />;
    default:
      return (
        <div className="space-y-3">
          <Titulo>Página no encontrada</Titulo>
          <Link href={base} className="text-sm font-semibold underline">Volver al resumen</Link>
        </div>
      );
  }
}
