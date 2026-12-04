import { modelosParaEvento } from "@/config/modelos";
import { ORDEN_TIPOS_EVENTO } from "./planes";
import { plantillasPublicas } from "./plantillas-publicas";
import type { TipoEvento } from "./tipos";

/**
 * Las plantillas que una agencia puede elegir al registrar una venta: las mismas
 * que ve su cliente en el espacio público (los diseños propios del catálogo más las
 * HTML que el equipo aprobó para el público), por tipo de evento. Solo id y nombre.
 */
export async function plantillasParaVenta(): Promise<Record<string, { id: string; nombre: string }[]>> {
  const salida: Record<string, { id: string; nombre: string }[]> = {};
  await Promise.all(
    ORDEN_TIPOS_EVENTO.map(async (tipo: TipoEvento) => {
      const propias = modelosParaEvento(tipo).map((m) => ({ id: m.id, nombre: m.nombre }));
      const aMedida = (await plantillasPublicas(tipo)).map((p) => ({ id: p.id, nombre: `${p.nombre} (a medida)` }));
      salida[tipo] = [...propias, ...aMedida];
    })
  );
  return salida;
}
