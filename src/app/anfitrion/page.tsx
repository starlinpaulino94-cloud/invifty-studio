import type { Metadata } from "next";
import FormularioEntrada from "@/components/anfitrion/FormularioEntrada";

/**
 * LA PUERTA DEL ANFITRIÓN
 * =======================
 * El cliente que eligió recibir las confirmaciones en su panel entra aquí con el usuario y el PIN
 * (4 o 6 números) que creó en su formulario. Lo lleva a su panel de confirmaciones (/lista/<token>).
 * Sin cuenta de correo ni contraseña difícil: ver lib/acceso-anfitrion.ts.
 */
export const metadata: Metadata = {
  title: "Entrar a mi panel — Invifty",
  description: "Mira quién ha confirmado su asistencia a tu evento.",
  robots: { index: false, follow: false },
};

export default function PaginaAnfitrion() {
  return <FormularioEntrada />;
}
