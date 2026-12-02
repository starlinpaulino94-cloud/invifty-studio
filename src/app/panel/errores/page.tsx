import Link from "next/link";
import { AlertTriangle, CheckCircle2, HeartPulse } from "lucide-react";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import AccionesError from "@/components/panel/AccionesError";
import { conActividadReciente, haceTiempo, saludDelRepaso } from "@/lib/errores";

export const dynamic = "force-dynamic";

/**
 * EL MONITOR DE ERRORES
 * ======================
 * Todo lo que se rompió, agrupado: el mismo fallo repetido 200 veces es UNA
 * fila con «200 veces». Vienen del servidor (rutas, acciones, páginas que
 * revientan) y del navegador (el teléfono de un invitado, el editor del
 * panel). Nada que identifique a nadie: las rutas van en su forma genérica
 * y los mensajes sin correos, teléfonos ni tokens.
 */

interface FilaError {
  id: string;
  origen: "servidor" | "navegador";
  ambito: string;
  ruta: string;
  mensaje: string;
  detalle: string | null;
  navegador: string | null;
  veces: number;
  primera_vez: string;
  ultima_vez: string;
  resuelto_en: string | null;
  resuelto_por: string | null;
}

export default async function PaginaErrores({
  searchParams,
}: {
  searchParams: Promise<{ ver?: string }>;
}) {
  const { ver } = await searchParams;
  const verResueltos = ver === "resueltos";
  const supabase = await crearClienteServidor();

  let filas: FilaError[] = [];
  let sinTabla = false;
  {
    let consulta = supabase.from("errores_app").select("*").order("ultima_vez", { ascending: false }).limit(200);
    consulta = verResueltos ? consulta.not("resuelto_en", "is", null) : consulta.is("resuelto_en", null);
    const { data, error } = await consulta;
    if (error) sinTabla = true;
    else filas = (data ?? []) as FilaError[];
  }

  const { data: latido } = await supabase.from("latidos").select("ultimo").eq("nombre", "vencimientos").maybeSingle();
  const repaso = saludDelRepaso((latido as { ultimo?: string } | null)?.ultimo);

  const ultimas24h = conActividadReciente(filas, 24);

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-serif text-3xl text-gray-900 flex items-center gap-2">
          <AlertTriangle className="w-6 h-6 text-[#D4AF37]" /> Errores
        </h1>
        <p className="text-sm text-gray-500 mt-1">
          Lo que se rompió, agrupado: el mismo fallo repetido es una sola fila. Sin datos de clientes.
        </p>
      </div>

      {sinTabla && (
        <p className="bg-amber-50 border border-amber-200 text-amber-800 text-xs rounded-xl px-4 py-3">
          Falta correr la migración <code className="font-mono">20261206090000_errores-y-latidos.sql</code> en
          Supabase (SQL Editor). Hasta entonces el monitor no guarda nada.
        </p>
      )}

      <div
        className={`rounded-xl border px-4 py-3 text-xs flex items-center gap-2 ${
          repaso === "atrasado"
            ? "bg-red-50 border-red-200 text-red-700"
            : "bg-white border-gray-100 text-gray-500"
        }`}
      >
        <HeartPulse className="w-4 h-4 shrink-0" />
        {repaso === "al_dia" && "El repaso diario de vencimientos corre con normalidad."}
        {repaso === "atrasado" && (
          <span>
            <strong>El repaso diario no corre desde hace más de un día y medio.</strong> Revisa el cron en
            Vercel (Logs → Cron) y que <code className="font-mono">CRON_SECRET</code> esté bien puesto.
          </span>
        )}
        {repaso === "sin_datos" && "Todavía no hay registro de que el repaso diario haya corrido (se anota la próxima vez que corra)."}
      </div>

      <div className="flex items-center gap-2 text-xs">
        <Link
          href="/panel/errores"
          className={`rounded-full px-4 py-1.5 font-semibold border ${!verResueltos ? "bg-gray-900 text-white border-gray-900" : "border-gray-200 text-gray-600"}`}
        >
          Abiertos
        </Link>
        <Link
          href="/panel/errores?ver=resueltos"
          className={`rounded-full px-4 py-1.5 font-semibold border ${verResueltos ? "bg-gray-900 text-white border-gray-900" : "border-gray-200 text-gray-600"}`}
        >
          Resueltos
        </Link>
        {!verResueltos && filas.length > 0 && (
          <span className="text-gray-400 ml-2">
            {filas.length} abierto{filas.length === 1 ? "" : "s"} · {ultimas24h} con actividad en 24 h
          </span>
        )}
      </div>

      {filas.length === 0 && !sinTabla ? (
        <div className="bg-white border border-gray-100 rounded-2xl p-10 text-center">
          <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-3" />
          <p className="text-sm text-gray-700 font-medium">
            {verResueltos ? "No hay errores resueltos." : "No hay errores abiertos."}
          </p>
          {!verResueltos && (
            <p className="text-xs text-gray-400 mt-1">Si algo se rompe, aparece aquí y te llega un correo.</p>
          )}
        </div>
      ) : (
        <ul className="space-y-3">
          {filas.map((f) => (
            <li key={f.id} className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span
                  className={`rounded-full px-2.5 py-0.5 font-semibold ${f.origen === "navegador" ? "bg-sky-100 text-sky-700" : "bg-orange-100 text-orange-700"}`}
                >
                  {f.origen === "navegador" ? "Navegador" : "Servidor"}
                </span>
                {f.ambito !== f.origen && <span className="text-gray-500 font-mono">{f.ambito}</span>}
                {f.ruta && <span className="text-gray-400 font-mono">{f.ruta}</span>}
                {f.navegador && <span className="text-gray-400">· {f.navegador}</span>}
                <span className="ml-auto rounded-full bg-gray-900 text-white px-2.5 py-0.5 font-semibold">
                  {f.veces} {f.veces === 1 ? "vez" : "veces"}
                </span>
              </div>

              <p className="text-sm text-gray-900 mt-3 break-words">{f.mensaje}</p>

              <p className="text-[11px] text-gray-400 mt-2">
                Primera vez {haceTiempo(f.primera_vez)} · última {haceTiempo(f.ultima_vez)}
                {f.resuelto_en && ` · resuelto ${haceTiempo(f.resuelto_en)}${f.resuelto_por ? ` por ${f.resuelto_por}` : ""}`}
              </p>

              {f.detalle && (
                <details className="mt-3">
                  <summary className="text-[11px] text-gray-500 cursor-pointer select-none">Detalle técnico</summary>
                  <pre className="mt-2 text-[11px] text-gray-600 bg-gray-50 rounded-lg p-3 overflow-x-auto whitespace-pre-wrap break-words">
                    {f.detalle}
                  </pre>
                </details>
              )}

              <div className="mt-4">
                <AccionesError id={f.id} resuelto={!!f.resuelto_en} />
              </div>
            </li>
          ))}
        </ul>
      )}

      <p className="text-[11px] text-gray-400 leading-relaxed">
        Un error resuelto que vuelve a ocurrir se reabre solo y te avisa de nuevo. Los errores sin actividad
        en 90 días se borran solos.
      </p>
    </div>
  );
}
