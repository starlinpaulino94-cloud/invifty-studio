import type { SupabaseClient } from "@supabase/supabase-js";
import { encolarAvisoEquipo } from "./avisos";
import { cargarDatosDeReporte } from "./cargar-reporte";
import { condicionesDeCuposBajos, decidirAlertas, evaluarCondiciones } from "./alertas";
import { saldosParaAlertas } from "./cupos";
import { todasLasFilas } from "./paginar";
import { avisarALaAgencia } from "./avisos-agencia-servidor";
import { PLANES } from "./planes";
import type { Plan } from "./tipos";
import { gananciasPorCanal } from "./ganancias";
import { describirPeriodo } from "./periodos";
import { construirResumenSemanal, lunesDeLaSemana, tocaResumen } from "./resumen-semanal";
import { registrarError } from "./registro";
import { urlBase } from "./url";

/**
 * EL REPASO DE CANALES (parte del repaso diario)
 * ===============================================
 * Cada día: vigila las causas de alerta y avisa de las NUEVAS (una vez por
 * causa); y el lunes arma el resumen semanal. Nunca rompe el repaso de
 * vencimientos: quien llama lo envuelve en un try/catch y, además, si faltan
 * las migraciones no hace nada (sin la memoria de `alertas_control` avisaría
 * todos los días lo mismo, y eso es peor que no avisar).
 *
 * Apagar el resumen semanal: variable de entorno RESUMEN_SEMANAL=off.
 */

const DIA = 86_400_000;

export interface ResultadoRepasoCanales {
  alertasNuevas: number;
  alertasResueltas: number;
  resumenEnviado: boolean;
}

export async function repasoDeCanales(admin: SupabaseClient, ahora: Date): Promise<ResultadoRepasoCanales> {
  const vacio: ResultadoRepasoCanales = { alertasNuevas: 0, alertasResueltas: 0, resumenEnviado: false };
  const datos = await cargarDatosDeReporte(admin);
  if (datos.sinMigracionCanal) return vacio;

  const { data: memoria, error: errorMemoria } = await admin.from("alertas_control").select("clave, activa");
  if (errorMemoria) return vacio; // sin memoria no se avisa: repetiría lo mismo cada día

  const { data: agenciasData } = await admin.from("agencias").select("id, nombre, activa, modelo");
  const agenciasCon = ((agenciasData ?? []) as { id: string; nombre: string; activa: boolean; modelo?: string }[]);
  const agencias = agenciasCon.map(({ id, nombre, activa }) => ({ id, nombre, activa }));
  // Cupos bajos: si faltan las tablas de cupos (migración sin correr) simplemente no hay esa alerta.
  const { data: libroData, error: errorLibro } = await todasLasFilas<{ agencia_id: string; plan: string; delta: number }>(
    () => admin.from("agencia_movimientos").select("agencia_id, plan, delta").order("creado_en").order("id"), 100_000
  );
  const saldosBajos = errorLibro
    ? []
    : saldosParaAlertas(
        agenciasCon.map((a) => ({ ...a, modelo: a.modelo ?? "cupos" })),
        (libroData ?? []) as { agencia_id: string; plan: string; delta: number }[]
      );
  const ahoraMs = ahora.getTime();
  const base = urlBase();

  /* ---------- alertas ---------- */
  const condiciones = [
    ...evaluarCondiciones({
      pedidos: datos.pedidos.map((p) => ({ ...p })),
      pagos: datos.pagos, gastos: datos.gastos, agencias, ahoraMs,
    }),
    ...condicionesDeCuposBajos(saldosBajos),
  ];
  const previo = ((memoria ?? []) as { clave: string; activa: boolean }[]);
  const { disparar, resolver } = decidirAlertas(condiciones, previo);
  const resultado = { ...vacio };

  for (const c of disparar) {
    // Primero se RECUERDA, después se avisa: si no se puede recordar, no se avisa (evita repetirla mañana).
    const { error } = await admin.from("alertas_control").upsert({
      clave: c.clave, activa: true, disparada_en: ahora.toISOString(), resuelta_en: null, detalle: c.detalle.slice(0, 600),
    });
    if (error) { registrarError("repaso-canales", error, { paso: "recordar", clave: c.clave }); continue; }
    await encolarAvisoEquipo(admin, "alerta_control", { nombre: c.titulo, detalle: c.detalle, rutaPanel: c.ruta, urlBase: base }, null);
    resultado.alertasNuevas++;
    // Los cupos bajos también le llegan a la agencia (si no apagó ese aviso): una vez por causa, igual que al equipo.
    if (c.clave.startsWith("cupos_bajos:")) {
      const [, agenciaId, plan] = c.clave.split(":");
      const s = saldosBajos.find((x) => x.agenciaId === agenciaId && x.plan === plan);
      if (agenciaId && plan && s) {
        await avisarALaAgencia(admin, agenciaId, "cupos_bajos", {
          detalle: `Plan ${PLANES[plan as Plan]?.nombre ?? plan}: te quedan ${Math.max(0, s.disponibles)}`, seccion: "cupos",
        });
      }
    }
  }
  for (const clave of resolver) {
    const { error } = await admin.from("alertas_control").update({ activa: false, resuelta_en: ahora.toISOString() }).eq("clave", clave);
    if (error) registrarError("repaso-canales", error, { paso: "resolver", clave });
    else resultado.alertasResueltas++;
  }

  /* ---------- resumen semanal ---------- */
  const { data: enviados } = await admin.from("alertas_control").select("clave").like("clave", "resumen:%");
  const yaEnviados = ((enviados ?? []) as { clave: string }[]).map((r) => r.clave.replace("resumen:", ""));
  if (tocaResumen(ahoraMs, yaEnviados, process.env.RESUMEN_SEMANAL === "off")) {
    const clave = `resumen:${lunesDeLaSemana(ahoraMs)}`;
    // Se RESERVA la semana antes de mandar: dos repasos a la vez no mandan dos correos.
    const { error: errorReserva } = await admin.from("alertas_control").insert({ clave, activa: false, detalle: "resumen semanal" });
    if (!errorReserva) {
      const hoy = Math.floor(ahoraMs / DIA) * DIA;
      const semana = { desde: new Date(hoy - 7 * DIA), hasta: new Date(hoy) };
      const anterior = { desde: new Date(hoy - 14 * DIA), hasta: new Date(hoy - 7 * DIA) };
      const entrada = { pedidos: datos.pedidos, pagos: datos.pagos, gastos: datos.gastos };
      const a = gananciasPorCanal({ ...entrada, ...semana });
      const b = gananciasPorCanal({ ...entrada, ...anterior });
      const sin = datos.pedidos.filter((p) => !p.canal || p.canal === "sin_clasificar").length;
      const nombreDe = new Map(agencias.map((x) => [x.id, x.nombre]));
      const inactivas = condiciones
        .filter((c) => c.activa && c.clave.startsWith("agencia_inactiva:"))
        .map((c) => nombreDe.get(c.clave.split(":")[1]!) ?? "una agencia");
      const r = construirResumenSemanal({
        semana: a.filas, anterior: b.filas, totalSemana: a.total, totalAnterior: b.total,
        agenciasInactivas: inactivas,
        cuposBajos: condiciones.filter((c) => c.activa && c.clave.startsWith("cupos_bajos:")).map((c) => c.titulo),
        pctSinClasificar: datos.pedidos.length > 0 ? Math.round((sin / datos.pedidos.length) * 1000) / 10 : 0,
        periodo: describirPeriodo({ id: "7d", ...semana }),
      });
      await encolarAvisoEquipo(admin, "resumen_semanal", { nombre: r.titulo, detalle: r.lineas.join("\n"), rutaPanel: "/panel/canales", urlBase: base }, null);
      resultado.resumenEnviado = true;
    }
  }
  return resultado;
}
