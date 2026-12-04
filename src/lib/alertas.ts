import { NOMBRE_CANAL, CANALES } from "./canales";
import { cuadrar, gananciasPorCanal, type GastoParaGanancia, type PagoParaGanancia, type PedidoParaGanancia } from "./ganancias";
import { rankingDeAgencias, DIAS_INACTIVIDAD, type PedidoDeAgenciaReporte } from "./reporte-canales";
import { redondear } from "./gastos";
import { formatoDOP } from "./planes";

/**
 * ALERTAS DE CONTROL
 * ===================
 * Cosas que no deben pasar desapercibidas, vigiladas por el repaso diario.
 * Dos piezas puras:
 *   · `evaluarCondiciones`: mira los datos y dice QUÉ causas están activas hoy;
 *   · `decidirAlertas`: compara con lo que ya se avisó y dice qué avisar ahora.
 *
 * La regla de oro: UNA vez por causa. Una causa que pasa de inactiva a activa
 * dispara; mientras siga activa no se repite (aunque la novedad ya se haya
 * marcado como vista); al desaparecer se resuelve, y si reaparece vuelve a
 * avisar. Así el equipo no aprende a ignorarlas.
 */

export interface Condicion {
  /** Identifica la CAUSA (p. ej. `agencia_inactiva:<id>`). */
  clave: string;
  activa: boolean;
  titulo: string;
  detalle: string;
  ruta: string;
}

export interface EstadoPrevio {
  clave: string;
  activa: boolean;
}

export interface Decision {
  disparar: Condicion[];
  /** Claves cuya causa ya no existe: se anotan como resueltas. */
  resolver: string[];
}

export function decidirAlertas(condiciones: Condicion[], previo: EstadoPrevio[]): Decision {
  const estaba = new Map(previo.map((p) => [p.clave, p.activa]));
  const vistas = new Set<string>();
  const disparar: Condicion[] = [];
  const resolver: string[] = [];

  for (const c of condiciones) {
    if (vistas.has(c.clave)) continue; // una clave repetida cuenta una sola vez
    vistas.add(c.clave);
    const antes = estaba.get(c.clave);
    if (c.activa && antes !== true) disparar.push(c);
    else if (!c.activa && antes === true) resolver.push(c.clave);
  }
  // Una causa activa de la que ya no se habla (una agencia borrada, un canal sin datos) también se cierra.
  for (const p of previo) {
    if (p.activa && !vistas.has(p.clave) && !p.clave.startsWith("resumen:")) resolver.push(p.clave);
  }
  return { disparar, resolver };
}

/* ---------- las causas ---------- */

export interface DatosDeAlertas {
  pedidos: (PedidoParaGanancia & { agenciaId: string | null; estado: string })[];
  pagos: PagoParaGanancia[];
  gastos: GastoParaGanancia[];
  agencias: { id: string; nombre: string; activa: boolean }[];
  ahoraMs: number;
}

export const UMBRAL_SIN_CLASIFICAR = 5;
const MIN_PEDIDOS_PARA_PORCENTAJE = 5;
export const UMBRAL_CUPOS_BAJOS = 3;
const DIA = 86_400_000;
const GASTO_MINIMO = 1000;

export function evaluarCondiciones(d: DatosDeAlertas): Condicion[] {
  const out: Condicion[] = [];

  // 1. Pedidos sin canal.
  const sin = d.pedidos.filter((p) => !p.canal || p.canal === "sin_clasificar").length;
  const pct = d.pedidos.length > 0 ? Math.round((sin / d.pedidos.length) * 1000) / 10 : 0;
  out.push({
    clave: "sin_clasificar",
    activa: d.pedidos.length >= MIN_PEDIDOS_PARA_PORCENTAJE && pct > UMBRAL_SIN_CLASIFICAR,
    titulo: `${pct} % de los pedidos no tiene canal`,
    detalle: `${sin} de ${d.pedidos.length} pedidos están sin clasificar (la meta es menos del ${UMBRAL_SIN_CLASIFICAR} %). Los reportes de canales son parciales hasta limpiarlos.`,
    ruta: "/panel/canales/sin-clasificar",
  });

  // 2. Agencias que se enfriaron: tuvieron pedidos, pero llevan más de 30 días sin uno nuevo.
  const ranking = rankingDeAgencias({
    agenciaIds: d.agencias.filter((a) => a.activa).map((a) => a.id),
    pedidos: d.pedidos.map((p) => ({ id: p.id, agenciaId: p.agenciaId, estado: p.estado, creadoEn: p.creadoEn } satisfies PedidoDeAgenciaReporte)),
    pagos: [], desde: new Date(0), hasta: new Date(d.ahoraMs), ahoraMs: d.ahoraMs,
  });
  const nombre = new Map(d.agencias.map((a) => [a.id, a.nombre]));
  for (const f of ranking) {
    out.push({
      clave: `agencia_inactiva:${f.agenciaId}`,
      activa: f.diasSinPedidos !== null && f.diasSinPedidos > DIAS_INACTIVIDAD,
      titulo: `${nombre.get(f.agenciaId) ?? "Una agencia"} lleva ${f.diasSinPedidos ?? "—"} días sin pedidos`,
      detalle: `Su último pedido fue hace ${f.diasSinPedidos} días (más de ${DIAS_INACTIVIDAD}). Quizá toque escribirle o recordarle su enlace.`,
      ruta: `/panel/agencias/${f.agenciaId}`,
    });
  }

  // 3. Un canal gasta bastante más pero no trae más clientes (30 días contra los 30 anteriores).
  const hoy = Math.floor(d.ahoraMs / DIA) * DIA + DIA;
  const reciente = gananciasPorCanal({ pedidos: d.pedidos, pagos: d.pagos, gastos: d.gastos, desde: new Date(hoy - 30 * DIA), hasta: new Date(hoy) });
  const previo = gananciasPorCanal({ pedidos: d.pedidos, pagos: d.pagos, gastos: d.gastos, desde: new Date(hoy - 60 * DIA), hasta: new Date(hoy - 30 * DIA) });
  for (const canal of CANALES.filter((c) => c !== "sin_clasificar")) {
    const a = reciente.filas.find((f) => f.canal === canal)!;
    const b = previo.filas.find((f) => f.canal === canal)!;
    const subeGasto = b.costo > 0 && a.costo >= GASTO_MINIMO && a.costo >= b.costo * 1.3;
    out.push({
      clave: `gasto_sin_clientes:${canal}`,
      activa: subeGasto && a.clientesNuevos <= b.clientesNuevos,
      titulo: `${NOMBRE_CANAL[canal]}: el gasto sube y los clientes no`,
      detalle: `En los últimos 30 días gastó ${formatoDOP(a.costo)} (antes ${formatoDOP(b.costo)}) y trajo ${a.clientesNuevos} cliente${a.clientesNuevos === 1 ? "" : "s"} nuevo${a.clientesNuevos === 1 ? "" : "s"} (antes ${b.clientesNuevos}).`,
      ruta: `/panel/canales/${canal}`,
    });
  }

  // 4. Los canales no suman lo que dice el panel.
  const mes = new Date(d.ahoraMs);
  const desde = new Date(Date.UTC(mes.getUTCFullYear(), mes.getUTCMonth(), 1));
  const r = gananciasPorCanal({ pedidos: d.pedidos, pagos: d.pagos, gastos: [], desde, hasta: new Date(hoy) });
  const panel = redondear(d.pagos.filter((p) => !p.anuladoEn && new Date(p.fecha) >= desde && new Date(p.fecha) < new Date(hoy)).reduce((s, p) => s + (p.tipo === "reembolso" ? -1 : 1) * (Number(p.monto) || 0), 0));
  const c = cuadrar(r.total.ingreso, panel);
  out.push({
    clave: "no_cuadra",
    activa: !c.cuadra,
    titulo: "Los canales no cuadran con el panel",
    detalle: `Este mes los canales suman ${formatoDOP(c.porCanal)} y el panel ${formatoDOP(c.panel)} (diferencia ${formatoDOP(c.diferencia)}). No te fíes de los reportes hasta explicarlo.`,
    ruta: "/panel/canales/cuadre",
  });

  return out;
}

/** Cupos bajos por agencia y plan. Se conecta al libro de cupos en la Fase 5; la regla ya está probada. */
export function condicionesDeCuposBajos(
  saldos: { agenciaId: string; agencia: string; plan: string; disponibles: number }[],
  umbral = UMBRAL_CUPOS_BAJOS
): Condicion[] {
  return saldos.map((s) => ({
    clave: `cupos_bajos:${s.agenciaId}:${s.plan}`,
    activa: s.disponibles <= umbral,
    titulo: `A ${s.agencia} le quedan ${Math.max(0, s.disponibles)} cupos del plan ${s.plan}`,
    detalle: `Le quedan ${Math.max(0, s.disponibles)} (el aviso salta con ${umbral} o menos). Conviene ofrecerle otro paquete.`,
    ruta: `/panel/agencias/${s.agenciaId}`,
  }));
}
