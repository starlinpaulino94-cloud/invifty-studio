/**
 * LEER TODAS LAS FILAS, DE MIL EN MIL
 * ====================================
 * La API de Supabase devuelve como MÁXIMO las filas que diga su ajuste «Max rows» (1000 por
 * defecto), aunque la consulta pida `.limit(20000)`: recorta EN SILENCIO, sin error. Para una
 * lista eso es un defecto; para una SUMA (el saldo de cupos de una agencia, los cobros de un
 * reporte) es un número equivocado que parece correcto. Esta función pide página por página
 * hasta que se acaban las filas (o llega al tope) y avisa si se cortó por el tope.
 *
 * Reglas: la consulta debe tener un ORDEN ESTABLE (terminar en `.order("id")`) para que una fila
 * no aparezca en dos páginas ni se salte entre una y otra.
 */

export interface ResultadoPagina<T> { data: T[] | null; error: { message: string } | null }
type ConstruirConsulta<T> = () => { range(desde: number, hasta: number): PromiseLike<ResultadoPagina<T>> };

export const PAGINA = 1000;

export async function todasLasFilas<T>(
  construir: ConstruirConsulta<T>,
  tope = 20_000,
  pagina = PAGINA
): Promise<{ data: T[]; error: { message: string } | null; cortado: boolean }> {
  const filas: T[] = [];
  for (let desde = 0; desde < tope; desde += pagina) {
    const hasta = Math.min(desde + pagina, tope) - 1;
    const r = await construir().range(desde, hasta);
    if (r.error) return { data: filas, error: r.error, cortado: false };
    const trozo = r.data ?? [];
    filas.push(...trozo);
    // Una página corta significa que ya no hay más.
    if (trozo.length < hasta - desde + 1) return { data: filas, error: null, cortado: false };
  }
  return { data: filas, error: null, cortado: true };
}

/**
 * Una lista larga de ids en un `.in(...)` viaja en la DIRECCIÓN de la petición: con cientos de
 * ids pasa de los ~8 KB que aceptan los servidores y la consulta falla o vuelve vacía. Se
 * consulta de a `tamano` ids y se juntan los resultados.
 */
export async function enTrozos<T>(ids: string[], consultar: (trozo: string[]) => PromiseLike<T[]>, tamano = 100): Promise<T[]> {
  const salida: T[] = [];
  for (let i = 0; i < ids.length; i += tamano) salida.push(...(await consultar(ids.slice(i, i + tamano))));
  return salida;
}
