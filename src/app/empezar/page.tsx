import type { Metadata } from "next";
import DatosDeContacto from "@/components/empezar/DatosDeContacto";
import { PLANES_WEB, planWebValido } from "@/lib/pago-paypal";
import { ORDEN_TIPOS_EVENTO, TIPOS_EVENTO } from "@/lib/planes";
import { enlaceWhatsAppSoporte } from "@/config/contacto";

export const metadata: Metadata = {
  title: "Empieza tu invitación — Invifty",
  description: "Déjanos tus datos de contacto y cuéntanos de tu evento para crear tu invitación digital.",
  // Es la página a la que PayPal devuelve al cliente: no es para buscadores.
  robots: { index: false, follow: false },
};

/**
 * EMPEZAR — /empezar?plan=<esencial|popular|premium|a-medida>
 * ============================================================
 * Aquí aterriza el cliente al terminar de pagar en PayPal (cada enlace de
 * pago de Invifty Web devuelve a la dirección de su plan). Es el PASO 1 de 2:
 * sus datos de contacto. Al continuar se crea su pedido con su formulario y
 * pasa al PASO 2 (/f/<token>): las características de su evento.
 */
export default async function PaginaEmpezar({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string }>;
}) {
  const { plan } = await searchParams;

  if (!planWebValido(plan)) {
    // El número de soporte lo pone el propietario (config/contacto.ts): sin él no se inventa uno.
    const whatsapp = enlaceWhatsAppSoporte("Hola, acabo de pagar mi plan y quiero empezar mi invitación.");
    return (
      <main className="min-h-dvh bg-[#FBF8F2] flex items-center justify-center px-5 py-10 font-sans">
        <div className="max-w-md text-center">
          <div className="w-10 h-px bg-[#B79049] mb-5 mx-auto" />
          <h1 className="font-serif text-[26px] leading-tight text-[#2E2A24]">No encontramos tu plan</h1>
          <p className="mt-3 text-sm text-[#6F675A] leading-relaxed">
            Este enlace no trae un plan válido. Si acabas de pagar, escríbenos por WhatsApp y te ayudamos a
            empezar tu invitación enseguida.
          </p>
          {whatsapp && (
            <a
              href={whatsapp}
              className="mt-6 inline-flex items-center justify-center rounded-full px-6 py-3 text-[14px] font-semibold bg-[#0B0B0C] text-[#F6F3EC] hover:bg-black transition"
            >
              Escribir por WhatsApp
            </a>
          )}
        </div>
      </main>
    );
  }

  return (
    <DatosDeContacto
      plan={plan}
      nombrePlan={PLANES_WEB[plan].nombre}
      tipos={ORDEN_TIPOS_EVENTO.map((valor) => ({ valor, etiqueta: TIPOS_EVENTO[valor] }))}
    />
  );
}
