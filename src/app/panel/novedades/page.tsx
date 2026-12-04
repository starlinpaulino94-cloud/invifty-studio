import Link from "next/link";
import { AlertTriangle, BellRing, CheckCircle2 } from "lucide-react";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { configuracionEnvio } from "@/lib/notificaciones";
import { haceTiempo } from "@/lib/errores";
import MarcarVistas from "@/components/panel/MarcarVistas";

export const dynamic = "force-dynamic";

/**
 * NOVEDADES — el timbre del panel
 * ================================
 * Todo lo que merece atención, en el orden en que pasó: un cliente eligió
 * plantilla, llenó su formulario, aprobó o pidió cambios, reportó un pago…
 * Queda aquí aunque el correo de avisos no esté configurado: el correo es un
 * canal más, no el único registro.
 */

const ICONO: Record<string, string> = {
  plantilla_elegida: "🎨",
  formulario_completado: "📋",
  revision_aprobada: "🎉",
  revision_cambios: "✏️",
  comentario_nuevo: "💬",
  pago_reportado: "💰",
  portal_activado: "🔑",
  portal_colaborador: "👥",
  portal_textos: "📝",
  portal_password: "🔐",
};

interface Novedad {
  id: string;
  tipo: string;
  titulo: string;
  detalle: string | null;
  ruta: string | null;
  creado_en: string;
  vista_en: string | null;
}

export default async function PaginaNovedades() {
  const supabase = await crearClienteServidor();

  const [{ data, error }, { count: fallidos }] = await Promise.all([
    supabase
      .from("novedades")
      .select("id, tipo, titulo, detalle, ruta, creado_en, vista_en")
      .order("creado_en", { ascending: false })
      .limit(100),
    supabase.from("avisos").select("id", { count: "exact", head: true }).eq("estado", "fallido"),
  ]);

  const novedades = (data ?? []) as Novedad[];
  const pendientes = novedades.filter((n) => !n.vista_en).length;
  const migracionFalta = !!error;
  const correo = configuracionEnvio();

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl text-gray-900 flex items-center gap-3">
            <BellRing className="w-7 h-7 text-[#D4AF37]" /> Novedades
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            {pendientes > 0 ? `${pendientes} sin ver.` : "Estás al día."} Lo más reciente primero.
          </p>
        </div>
        <MarcarVistas pendientes={pendientes} />
      </div>

      {/* ¿Llegan los avisos al correo? */}
      {correo ? (
        <p className="flex items-start gap-2 text-xs bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-px" />
          <span>
            <strong>Avisos por correo activos.</strong> Se envían a {correo.destinatarios.length}{" "}
            {correo.destinatarios.length === 1 ? "dirección" : "direcciones"} del equipo.
            {!!fallidos && fallidos > 0 && (
              <> Hay <strong>{fallidos}</strong> aviso{fallidos === 1 ? "" : "s"} que no se pudo{fallidos === 1 ? "" : "n"} enviar: revisa Mantenimiento.</>
            )}
          </span>
        </p>
      ) : (
        <div className="text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-3 space-y-1.5">
          <p className="flex items-start gap-2 font-semibold">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-px" />
            El correo de avisos NO está activo: las novedades solo se ven aquí.
          </p>
          <p className="pl-6 leading-relaxed">
            Para recibirlas también por correo, en Vercel (Settings → Environment Variables) agrega{" "}
            <code className="font-mono">RESEND_API_KEY</code> (de resend.com, gratis hasta 3,000 correos al mes) y{" "}
            <code className="font-mono">NOTIFICACIONES_EMAIL</code> (el correo del equipo, o varios separados por coma) y
            vuelve a desplegar. Instrucciones completas en el README, «Aviso por email».
          </p>
        </div>
      )}

      {migracionFalta ? (
        <p className="bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-xl px-4 py-3">
          Falta correr la migración <code className="font-mono">20261207090000_agencias-y-eleccion</code> en Supabase
          para que las novedades se guarden aquí. Los correos de aviso, si están activos, siguen saliendo.
        </p>
      ) : novedades.length === 0 ? (
        <div className="bg-white border border-dashed border-gray-200 rounded-2xl p-10 text-center">
          <p className="text-sm text-gray-500">Todavía no hay novedades.</p>
          <p className="text-xs text-gray-400 mt-1">Aparecerán aquí cuando un cliente elija, llene o apruebe algo.</p>
        </div>
      ) : (
        <ul className="bg-white border border-gray-100 rounded-2xl shadow-sm divide-y divide-gray-100 overflow-hidden">
          {novedades.map((n) => {
            const contenido = (
              <>
                <span className="text-xl leading-none mt-0.5" aria-hidden>{ICONO[n.tipo] ?? "🔔"}</span>
                <span className="min-w-0 flex-1">
                  <span className={`block text-sm ${n.vista_en ? "text-gray-700" : "font-semibold text-gray-900"}`}>{n.titulo}</span>
                  {n.detalle && <span className="block text-xs text-gray-500 mt-0.5">{n.detalle}</span>}
                </span>
                <span className="text-[11px] text-gray-400 whitespace-nowrap">{haceTiempo(n.creado_en)}</span>
                {!n.vista_en && <span className="w-2 h-2 rounded-full bg-[#D4AF37] mt-1.5 shrink-0" aria-label="Sin ver" />}
              </>
            );
            return (
              <li key={n.id}>
                {n.ruta ? (
                  <Link href={n.ruta} className="flex items-start gap-3 px-5 py-4 hover:bg-gray-50 transition-colors">
                    {contenido}
                  </Link>
                ) : (
                  <div className="flex items-start gap-3 px-5 py-4">{contenido}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
