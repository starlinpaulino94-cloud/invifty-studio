import type { Metadata, Viewport } from "next";
import RegistrarServiceWorker from "@/components/RegistrarServiceWorker";

/** La app instalable de los clientes: manifiesto, ícono de iPhone y service worker solo con su alcance. */
export const metadata: Metadata = {
  manifest: "/portal.webmanifest",
  icons: { apple: "/pwa/portal-180.png" },
  appleWebApp: { capable: true, title: "Invifty", statusBarStyle: "black" },
};

export const viewport: Viewport = { themeColor: "#0D0D0F", viewportFit: "cover" };

export default function LayoutPortalCliente({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <RegistrarServiceWorker alcance="/portal/" />
    </>
  );
}
