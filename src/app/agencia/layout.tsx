import type { Metadata, Viewport } from "next";
import RegistrarServiceWorker from "@/components/RegistrarServiceWorker";

/** La app instalable de las agencias: manifiesto, ícono de iPhone y service worker solo con su alcance. */
export const metadata: Metadata = {
  manifest: "/agencia.webmanifest",
  icons: { apple: "/pwa/agencia-180.png" },
  appleWebApp: { capable: true, title: "Agencias", statusBarStyle: "black" },
};

export const viewport: Viewport = { themeColor: "#0D0D0F", viewportFit: "cover" };

export default function LayoutAgencias({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <RegistrarServiceWorker alcance="/agencia/" />
    </>
  );
}
