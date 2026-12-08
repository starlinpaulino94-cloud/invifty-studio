/**
 * ERRORES DE UN FORMULARIO DEL PANEL
 * ===================================
 * Una acción de servidor que LANZA un error por un dato mal puesto deja a
 * quien la usa mirando la pantalla genérica de «Algo no salió bien», sin
 * saber qué corregir y perdiendo lo que escribió. Las acciones de formulario
 * devuelven el error para mostrarlo dentro del formulario. Estas dos
 * funciones deciden qué se devuelve tal cual y qué se deja pasar.
 */

/**
 * `redirect()` y `notFound()` de Next funcionan LANZANDO un error especial.
 * Un `catch` que se lo come rompe la navegación: hay que dejarlo pasar.
 */
export function esErrorDeNavegacion(e: unknown): boolean {
  const digest = (e as { digest?: unknown } | null)?.digest;
  return typeof digest === "string" && /^NEXT_(REDIRECT|NOT_FOUND|HTTP_ERROR_FALLBACK)/.test(digest);
}

/**
 * ¿Es algo que quien escribe puede corregir (un dato, un permiso, un aviso)
 * y no un fallo del sistema? Lo corregible se muestra y no se anota como error
 * de la app; el resto sí se anota para revisarlo.
 */
export function esErrorDeUsuario(e: unknown): boolean {
  if (!(e instanceof Error)) return false;
  return !/^No se pudo|schema cache|column|relation|violates|fetch failed|timeout|ECONN|permission denied for/i.test(e.message);
}

/** El texto que se le muestra a la persona: el mensaje, sin pilas ni nombres internos largos. */
export function mensajeParaPersona(e: unknown): string {
  const texto = e instanceof Error ? e.message : String(e ?? "");
  // Sesión vencida: lo que hay que hacer es entrar de nuevo, y el texto técnico no lo dice.
  if (/^sin sesi[oó]n$/i.test(texto.trim())) {
    return "Tu sesión se cerró. Abre el panel en otra pestaña, entra de nuevo y vuelve a guardar aquí: lo que escribiste no se pierde.";
  }
  return texto.trim().slice(0, 400) || "No se pudo completar. Inténtalo de nuevo.";
}
