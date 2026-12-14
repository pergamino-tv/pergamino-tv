import type { Metadata, Viewport } from "next";
import { Geist_Mono, Inter } from "next/font/google";
import "./globals.css";
import "./vidrio.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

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
  themeColor: "#fbf7f0",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR" className={`${inter.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="glass fondo-prolijo min-h-full bg-fondo text-zinc-900">{children}</body>
    </html>
  );
}
