import MenuAgencia from "./MenuAgencia";

/**
 * El marco del portal: cabecera con la marca, el menú y el contenido. Lo usan
 * el portal de la agencia y la vista de soporte «entrar como la agencia»; en
 * soporte lleva una FRANJA fija que no se puede ocultar.
 */
export default function Marco({
  base, nombreAgencia, salir, franja, children,
}: {
  base: string;
  nombreAgencia: string;
  /** Formulario/botón de salir (el de la agencia cierra sesión; el de soporte vuelve al panel). */
  salir: React.ReactNode;
  franja?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-[#FAF8F3] text-gray-900">
      {franja}
      <header className="print:hidden bg-[#0D0D0F]">
        {/* Mismo ancho que el contenido: en PC el logo y el contenido quedan alineados. */}
        <div className="max-w-5xl mx-auto px-4 sm:px-5 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="font-serif text-base tracking-[0.25em] text-white uppercase">Invifty</span>
            <span className="block text-[9px] uppercase tracking-[0.3em] text-[#D4AF37] font-semibold truncate">
              Portal de agencias · {nombreAgencia}
            </span>
          </div>
          <div className="shrink-0">{salir}</div>
        </div>
      </header>
      <MenuAgencia base={base} />
      {/* En el celular la barra de abajo es fija: el contenido deja su espacio para que nada quede tapado. */}
      <main className="max-w-5xl mx-auto px-4 sm:px-5 pt-5 sm:pt-8 pb-28 md:pb-10 print:pb-0">{children}</main>
    </div>
  );
}
