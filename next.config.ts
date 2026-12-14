import type { NextConfig } from "next";
import { networkInterfaces } from "node:os";

// En desarrollo, permite abrir el servidor local desde el celular por Wi-Fi
// (http://IP-de-la-compu:3000).
const ipsLocales = Object.values(networkInterfaces())
  .flat()
  .filter((i) => i && i.family === "IPv4" && !i.internal)
  .map((i) => i!.address);

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Duración de las cachés de datos (ver src/lib/datos.ts). Con `stale` de 5
  // minutos el contenido entra en la precarga de cada sección, y al tocar el
  // menú la página aparece al instante. Cada cambio hecho en la app borra
  // estas cachés (updateTag) y RefrescoSilencioso trae lo nuevo de otros.
  cacheLife: {
    app: { stale: 300, revalidate: 300, expire: 3600 },
  },
  allowedDevOrigins: ipsLocales,
  experimental: {
    // Fotos de documentos y productos (se achican en el navegador a ~0,5 MB;
    // Vercel acepta hasta 4,5 MB por pedido).
    serverActions: { bodySizeLimit: "4mb" },
  },
  // En modo demo se oculta el botón de herramientas de Next.js.
  devIndicators: process.env.PTV_DEMO === "1" ? false : undefined,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
