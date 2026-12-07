import { URL_PRIVACIDAD, URL_TERMINOS } from "@/config/contacto";

/**
 * Enlaces a la Política de privacidad y a los Términos (publicados en la web de Invifty).
 * Va en toda pantalla de Studio donde alguien entrega datos personales. El color lo
 * hereda del texto que lo rodea, para servir tanto en fondos claros como oscuros.
 */
export default function EnlacesLegales({
  prefijo,
  className = "",
}: {
  /** Texto antes de los enlaces, p. ej. «Al enviar aceptas». */
  prefijo?: string;
  className?: string;
}) {
  return (
    <p className={`text-[11px] leading-relaxed text-center ${className}`}>
      {prefijo ? `${prefijo} ` : ""}
      <a href={URL_PRIVACIDAD} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:opacity-80">
        Política de privacidad
      </a>
      {" · "}
      <a href={URL_TERMINOS} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:opacity-80">
        Términos del servicio
      </a>
    </p>
  );
}
