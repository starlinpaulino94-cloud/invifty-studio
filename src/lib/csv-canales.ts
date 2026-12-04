import { aCsv, type ColumnaCsv } from "./exportar";
import { NOMBRE_CANAL } from "./canales";
import type { FilaGanancia } from "./ganancias";
import type { FilaAgencia } from "./reporte-canales";

/**
 * EL CSV DE LOS REPORTES DE CANALES
 * ==================================
 * Cada fila lleva el periodo (desde/hasta) con que se calculó: un archivo
 * suelto sigue diciendo de qué mes habla. Los números son EXACTAMENTE los de la
 * pantalla (mismas funciones), la fila «Total» incluida, y los «—» salen como
 * celdas vacías (no como 0: vacío significa «no se puede calcular»).
 */

const dia = (d: Date) => d.toISOString().slice(0, 10);

export function csvDeCanales(filas: FilaGanancia[], total: FilaGanancia, periodo: { desde: Date; hasta: Date }): string {
  type F = { fila: FilaGanancia; nombre: string };
  const todas: F[] = [...filas.map((fila) => ({ fila, nombre: NOMBRE_CANAL[fila.canal] })), { fila: total, nombre: "Total" }];
  // «hasta» del periodo es exclusivo: en el archivo se escribe el último día incluido.
  const hastaIncluido = dia(new Date(periodo.hasta.getTime() - 1));
  const columnas: ColumnaCsv<F>[] = [
    { titulo: "Desde", valor: () => dia(periodo.desde) },
    { titulo: "Hasta", valor: () => hastaIncluido },
    { titulo: "Canal", valor: (f) => f.nombre },
    { titulo: "Ingreso neto (DOP)", valor: (f) => f.fila.ingreso },
    { titulo: "Reembolsos (DOP)", valor: (f) => f.fila.reembolsos },
    { titulo: "Costo (DOP)", valor: (f) => f.fila.costo },
    { titulo: "Ganancia antes de producción (DOP)", valor: (f) => f.fila.ganancia },
    { titulo: "Pedidos pagados", valor: (f) => f.fila.pedidosPagados },
    { titulo: "Clientes nuevos", valor: (f) => f.fila.clientesNuevos },
    { titulo: "Ticket promedio (DOP)", valor: (f) => f.fila.ticketPromedio },
    { titulo: "CAC (DOP)", valor: (f) => f.fila.cac },
    { titulo: "ROAS", valor: (f) => f.fila.roas },
    { titulo: "ROI", valor: (f) => f.fila.roi },
    { titulo: "Ciclo de venta (días)", valor: (f) => f.fila.cicloDias },
    { titulo: "Recompradores", valor: (f) => f.fila.recompradores },
  ];
  return aCsv(todas, columnas);
}

export function csvDeAgencias(filas: FilaAgencia[], nombres: Map<string, string>, periodo: { desde: Date; hasta: Date }): string {
  const hastaIncluido = dia(new Date(periodo.hasta.getTime() - 1));
  const columnas: ColumnaCsv<FilaAgencia>[] = [
    { titulo: "Desde", valor: () => dia(periodo.desde) },
    { titulo: "Hasta", valor: () => hastaIncluido },
    { titulo: "Agencia", valor: (f) => nombres.get(f.agenciaId) ?? f.agenciaId },
    { titulo: "Pedidos (siempre)", valor: (f) => f.pedidos },
    { titulo: "Pedidos en el periodo", valor: (f) => f.pedidosEnPeriodo },
    { titulo: "Cobrado en el periodo (DOP)", valor: (f) => f.ingreso },
    { titulo: "Con formulario completo", valor: (f) => f.conFormulario },
    { titulo: "Sin avanzar (+7 días)", valor: (f) => f.estancados },
    { titulo: "Sin avanzar (%)", valor: (f) => f.abandonoPct },
    { titulo: "Último pedido", valor: (f) => f.ultimoPedido?.slice(0, 10) },
    { titulo: "Días sin pedidos", valor: (f) => f.diasSinPedidos },
    { titulo: "Inactiva", valor: (f) => (f.inactiva ? "sí" : "") },
  ];
  return aCsv(filas, columnas);
}
