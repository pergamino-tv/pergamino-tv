import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import { Entrada } from "@/components/entrada";
import { GUION_ENTRADA } from "@/lib/guion-entrada";
import "./globals.css";
import "./movimiento.css";

const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });

export const metadata: Metadata = {
  title: { default: "Pergamino TV", template: "%s · Pergamino TV" },
  description: "Inventario de equipos y planillas de kilómetros de Pergamino TV.",
  applicationName: "Pergamino TV",
  appleWebApp: { capable: true, title: "Pergamino TV", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  // Next.js emite "mobile-web-app-capable"; Safari en iPhone también lee este.
  other: { "apple-mobile-web-app-capable": "yes" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#e6e3df",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // El guion de la entrada agrega un atributo a <html> antes de hidratar.
    <html lang="es-AR" className={`${archivo.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="min-h-full bg-fondo text-zinc-900">
        <script dangerouslySetInnerHTML={{ __html: GUION_ENTRADA }} />
        <Entrada />
        {children}
      </body>
    </html>
  );
}
