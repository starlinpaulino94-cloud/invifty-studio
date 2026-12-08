import type { Metadata } from "next";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import Renderizador from "@/components/invitacion/Renderizador";
import { ProveedorInvitacion, type HogarInvitado } from "@/components/invitacion/base/Contexto";
import RegistroVisita from "@/components/invitacion/base/RegistroVisita";
import CodigoPropio from "@/components/invitacion/CodigoPropio";
import { esInvitacionDeCodigo } from "@/lib/codigo";
import { cargarContratoDePedido } from "@/lib/contrato-pedido";
import { seccionesDelPedido } from "@/lib/secciones";
import { aplicarCampos } from "@/lib/plantilla-html";
import { urlsDeMedios } from "@/lib/codigo-medios-servidor";
import { esMarcadorDeMedio, resolverMarcadorDeMedio } from "@/lib/codigo-medios";
import { urlFuentes } from "@/config/diseno";
import { fechaLarga, fechaSinDiaSemana } from "@/lib/fechas";
import { conVideoDePortada, listarArchivos, ordenarFotos, urlsDeFoto } from "@/lib/fotos";
import type { DatosInvitacion } from "@/lib/tipos";

/**
 * LA INVITACIÓN PUBLICADA
 * ========================
 * Lo que ve el invitado, sin importar por dónde entre:
 *
 *   /i/<slug>        la dirección de siempre
 *   su propio dominio  para quien pagó el extra (ver lib/dominios.ts)
 *
 * Vive aquí y no en la página para que las dos entradas dibujen lo mismo:
 * si se toca la portada, la galería o el registro de visitas, cambia en
 * ambas a la vez.
 */

export interface InvitacionPublicable {
  slug: string;
  estado: string;
  plantilla: string;
  datos: DatosInvitacion;
  codigo_html: string | null;
  pedido_id: string;
  /** Para la versión de la imagen al compartir (se mueve en cada guardado). */
  actualizado_en?: string | null;
}

/**
 * Los tags que convierten el enlace en una tarjeta con el nombre y los
 * colores del evento cuando el cliente lo manda por WhatsApp.
 *
 * `noindex` a propósito: la invitación no debe salir en Google. No afecta a
 * la vista previa — WhatsApp y Facebook leen los tags igual.
 */
export function metadatosDeInvitacion(
  invitacion: InvitacionPublicable | null,
  url: string,
  /**
   * Dirección ABSOLUTA de la imagen de vista previa. /i/<slug> no la pasa:
   * su `opengraph-image` se añade solo. Quien entra por un dominio propio
   * (/d/…) no tiene esa carpeta y la declara aquí.
   */
  imagen?: string
): Metadata {
  if (!invitacion) return { title: "Invitación — Invifty" };

  /**
   * Privacidad de una página que es de una persona:
   *  - noindex/nofollow/noarchive: el enlace es semisecreto (slug con
   *    sufijo al azar) y los buscadores no deben ni guardarle copia.
   *  - referrer no-referrer: al tocar un enlace externo (Maps, Waze, un
   *    registro de regalos) no se le cuenta al otro sitio ni siquiera
   *    nuestro dominio. La cabecera global deja pasar el dominio; aquí ni eso.
   */
  const privada = {
    robots: { index: false, follow: false, noarchive: true },
    referrer: "no-referrer",
  } as const;

  // Los borradores no anuncian nada: aún no son del cliente para compartir.
  if (invitacion.estado !== "publicada") {
    return { title: "Invitación — Invifty", ...privada };
  }

  const datos = invitacion.datos;
  const titulo = datos.titulo || "Nuestra celebración";
  const descripcion =
    [datos.subtitulo, datos.fechaEvento ? fechaLarga(datos.fechaEvento) : ""]
      .filter(Boolean)
      .join(" · ") || "Estás invitado. Abre tu invitación digital.";

  return {
    // "Evento · Fecha — Invifty": lo que se lee en la pestaña y al compartir.
    title: [titulo, datos.fechaEvento ? fechaSinDiaSemana(datos.fechaEvento) : ""]
      .filter(Boolean)
      .join(" · ") + " — Invifty",
    description: descripcion,
    ...privada,
    openGraph: {
      type: "website",
      siteName: "Invifty",
      locale: "es_DO",
      title: titulo,
      description: descripcion,
      url,
      ...(imagen && { images: [{ url: imagen, width: 1200, height: 630, type: "image/jpeg", alt: titulo }] }),
    },
    twitter: {
      card: "summary_large_image",
      title: titulo,
      description: descripcion,
      ...(imagen && { images: [imagen] }),
    },
  };
}

export default async function Publicada({
  invitacion,
  esBorrador,
  hogar,
}: {
  invitacion: InvitacionPublicable;
  esBorrador: boolean;
  /** El hogar del enlace personal (?h=<token>), si el invitado llegó con uno. */
  hogar?: HogarInvitado;
}) {
  const datos = invitacion.datos;

  // Fotos del pedido con URLs firmadas (frescas en cada visita). Se sirven
  // las versiones ligeras: la miniatura en la cuadrícula de la galería y la
  // versión web en la portada y el visor a pantalla completa.
  const admin = crearClienteAdmin();
  const archivos = await listarArchivos(admin, invitacion.pedido_id, 60);

  // El orden lo decide el equipo en el editor; la primera es la portada.
  const fotos = ordenarFotos(
    await Promise.all(
      archivos
        .filter((a) => !a.esVideo)
        .map((a) => urlsDeFoto(admin, invitacion.pedido_id, a))
    ),
    datos.ordenFotos,
    datos.fotosOcultas
  );

  // Si el cliente subió un video, va de portada por delante de las fotos:
  // es lo que promete el plan Luxury. El equipo puede apagarlo en el editor.
  const archivoVideo = archivos.find((a) => a.esVideo);
  const medios = conVideoDePortada(
    fotos,
    archivoVideo ? await urlsDeFoto(admin, invitacion.pedido_id, archivoVideo) : undefined,
    datos.efectos?.videoPortada !== false
  );

  // Imágenes, videos y tipografías que el HTML de código propio lleva
  // alojados aparte (marcadores {{MEDIO_…}}), con dirección fresca.
  // La canción que se subió desde el panel vive en `datos.musicaUrl` como marcador
  // {{MEDIO_…}} (en cualquier tipo de invitación): se resuelve con las mismas direcciones frescas.
  const marcadorDeMusica = esMarcadorDeMedio(datos.musicaUrl) ? datos.musicaUrl : "";
  const archivosCodigo =
    esInvitacionDeCodigo(invitacion.plantilla) || marcadorDeMusica
      ? await urlsDeMedios(
          admin,
          invitacion.pedido_id,
          // Una imagen puesta en un campo de la plantilla vive en los datos, no en el HTML.
          (esInvitacionDeCodigo(invitacion.plantilla)
            ? aplicarCampos(invitacion.codigo_html ?? "", datos.plantillaHtml, datos)
            : "") +
            " " +
            marcadorDeMusica
        )
      : {};
  // Los datos que se dibujan: con la canción ya como dirección real (o sin ella si el archivo no existe).
  const datosVisibles: DatosInvitacion = datos.musicaUrl
    ? { ...datos, musicaUrl: resolverMarcadorDeMedio(datos.musicaUrl, archivosCodigo) }
    : datos;

  // El plan manda también en el código propio: las partes del HTML ligadas a
  // una sección que el pedido no tiene (ni por plan ni por cortesía) se ocultan.
  let seccionesDisponibles: string[] | undefined;
  if (esInvitacionDeCodigo(invitacion.plantilla)) {
    const cargado = await cargarContratoDePedido(admin, invitacion.pedido_id);
    if (cargado) seccionesDisponibles = seccionesDelPedido(cargado.contrato, cargado.cortesias).map((s) => s.id);
  }

  return (
    <>
      {/* Solo se cargan las familias tipográficas que esta invitación usa */}
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      <link rel="stylesheet" href={urlFuentes(datos.tipografia)} />

      <ProveedorInvitacion
        slug={invitacion.slug}
        esBorrador={esBorrador}
        hogar={hogar}
        arte={datos.arte}
      >
        <RegistroVisita />
        {esInvitacionDeCodigo(invitacion.plantilla) ? (
          <CodigoPropio
            html={invitacion.codigo_html}
            datos={datosVisibles}
            fotos={medios}
            archivos={archivosCodigo}
            seccionesDisponibles={seccionesDisponibles}
          />
        ) : (
          <Renderizador
            plantilla={invitacion.plantilla}
            datos={datosVisibles}
            fotos={medios}
            esBorrador={esBorrador}
          />
        )}
      </ProveedorInvitacion>
    </>
  );
}
