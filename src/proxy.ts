import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { esHostPropio, seSirveEnCualquierDominio } from "@/lib/dominios";
import { urlBase } from "@/lib/url";
import {
  COOKIE_PRIMER_CONTACTO, VENTANA_DIAS, resolverConflicto, serializarToque, toqueDeParametros,
} from "@/lib/canales";

/**
 * Proxy (middleware) de Next.js:
 *  - Manda al dueño correcto las peticiones que llegan por el dominio
 *    propio de un cliente (el extra "Dominio Web Propio").
 *  - Mantiene fresca la sesión de Supabase (refresco de cookies).
 *  - Protege todas las rutas /panel: sin sesión → /login; /portal → /portal/entrar;
 *    /agencia → /agencia/entrar.
 *  - Guarda el PRIMER CONTACTO de quien entra al espacio de plantillas
 *    (/modelos): la agencia y el UTM del enlace, en una cookie propia de 30
 *    días. Un segundo enlace no la pisa (lib/canales.ts, regla 2).
 *
 * El orden importa: lo del dominio va primero y no consulta la base de
 * datos ni la sesión, así que una petición desde el dominio de un cliente
 * no arrastra el coste de comprobar una sesión que ahí no existe.
 */
export default async function proxy(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  const ruta = request.nextUrl.pathname;

  /* ---------- Dominio propio del cliente ---------- */
  if (!seSirveEnCualquierDominio(ruta) && !esHostPropio(host, urlBase())) {
    // Todo lo que llegue por ese dominio es su invitación: no hay panel ni
    // formularios ahí. La API sí responde igual (`seSirveEnCualquierDominio`),
    // porque de ella salen las confirmaciones y el conteo de visitas.
    const destino = request.nextUrl.clone();
    destino.pathname = `/d/${encodeURIComponent(host)}`;
    destino.search = "";
    const reescrita = NextResponse.rewrite(destino);
    // Las mismas cabeceras que /i lleva por next.config: las reglas de ahí
    // miran la ruta ANTES de esta reescritura y aquí nunca coinciden.
    reescrita.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    reescrita.headers.set("Referrer-Policy", "no-referrer");
    return reescrita;
  }

  let respuesta = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          respuesta = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            respuesta.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Primer contacto: solo en el espacio de plantillas y solo cuando el enlace
  // trae algo (?ag= o utm_*). La cookie es propia, httpOnly (el navegador no
  // la expone al JavaScript) y solo la lee /api/public/elegir. Quien llama a
  // la API NO puede darle valor: lo que dice se vuelve a comprobar en la base
  // (la agencia tiene que existir y estar activa).
  if (ruta === "/modelos" || ruta.startsWith("/modelos/")) {
    const ahora = Date.now();
    const { toque, escribir } = resolverConflicto(
      request.cookies.get(COOKIE_PRIMER_CONTACTO)?.value,
      toqueDeParametros(request.nextUrl.searchParams, ahora),
      ahora
    );
    if (toque && escribir) {
      respuesta.cookies.set(COOKIE_PRIMER_CONTACTO, serializarToque(toque), {
        maxAge: VENTANA_DIAS * 24 * 60 * 60,
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
      });
    }
  }

  const esPanel = ruta.startsWith("/panel");
  const esLogin = ruta.startsWith("/login");
  // El portal del cliente tiene su propia puerta (/portal/entrar). La
  // activación (/activar) queda fuera a propósito: es pública por diseño,
  // su credencial es el token de un solo uso del enlace.
  const esEntradaPortal = ruta.startsWith("/portal/entrar");
  const esPortal = (ruta === "/portal" || ruta.startsWith("/portal/")) && !esEntradaPortal;
  // El portal de la agencia: puerta propia (/agencia/entrar) y todo lo demás exige sesión.
  const esEntradaAgencia = ruta.startsWith("/agencia/entrar");
  const esAgencia = (ruta === "/agencia" || ruta.startsWith("/agencia/")) && !esEntradaAgencia;

  // La sesión solo se comprueba donde hace falta: el resto de páginas son
  // públicas y no tienen por qué pagar una llamada a Supabase.
  if (!esPanel && !esLogin && !esPortal && !esEntradaPortal && !esAgencia && !esEntradaAgencia) return respuesta;

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (esPanel && !user) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  if (esLogin && user) {
    const url = request.nextUrl.clone();
    url.pathname = "/panel";
    return NextResponse.redirect(url);
  }

  if (esPortal && !user) {
    const url = request.nextUrl.clone();
    url.pathname = "/portal/entrar";
    return NextResponse.redirect(url);
  }

  if (esAgencia && !user) {
    const url = request.nextUrl.clone();
    url.pathname = "/agencia/entrar";
    url.search = "";
    return NextResponse.redirect(url);
  }

  if (esEntradaAgencia && user) {
    // Si la sesión es de una agencia, el layout la deja pasar; si no, se lo dice a la cara.
    const url = request.nextUrl.clone();
    url.pathname = "/agencia";
    url.search = "";
    return NextResponse.redirect(url);
  }

  if (esEntradaPortal && user) {
    // Quién es (¿miembro?, ¿suspendido?) lo decide el layout del portal,
    // que sí puede consultar la base; el proxy solo mira si hay sesión.
    const url = request.nextUrl.clone();
    url.pathname = "/portal";
    return NextResponse.redirect(url);
  }

  return respuesta;
}

export const config = {
  /**
   * Todas las peticiones menos los archivos estáticos: hace falta ver el
   * Host de cada una para saber si viene por el dominio de un cliente.
   * Antes solo miraba /panel y /login.
   */
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
