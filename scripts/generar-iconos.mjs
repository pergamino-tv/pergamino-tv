// Genera los íconos de la app (PWA, iPhone y favicon).
// Uso: npm run iconos
// Para usar el logo real, reemplazá la función svg() por el SVG del logo o
// cambiá ORIGEN por la ruta a un PNG cuadrado de al menos 1024 px.
import sharp from "sharp";
import { mkdirSync } from "node:fs";

const ORIGEN = null; // ej. "scripts/logo.png"
const FONDO = "#18181b";

function svg({ tam = 1024, escala = 1 } = {}) {
  const c = tam / 2;
  const fuente = 300 * escala * (tam / 1024);
  const punto = 46 * escala * (tam / 1024);
  return Buffer.from(`
  <svg xmlns="http://www.w3.org/2000/svg" width="${tam}" height="${tam}" viewBox="0 0 ${tam} ${tam}">
    <rect width="${tam}" height="${tam}" fill="${FONDO}"/>
    <circle cx="${c}" cy="${c - fuente * 0.55}" r="${punto}" fill="#ef4444"/>
    <text x="${c}" y="${c + fuente * 0.6}" text-anchor="middle"
      font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-weight="800"
      font-size="${fuente}" letter-spacing="${-fuente * 0.02}" fill="#ffffff">PTV</text>
  </svg>`);
}

async function base(escala) {
  return ORIGEN ? sharp(ORIGEN) : sharp(svg({ escala }));
}

mkdirSync("public/icons", { recursive: true });

const salidas = [
  ["public/icons/icon-192.png", 192, 1],
  ["public/icons/icon-512.png", 512, 1],
  ["public/icons/icon-maskable-512.png", 512, 0.78], // con margen para recortes redondos
  ["public/apple-touch-icon.png", 180, 1],
  ["src/app/apple-icon.png", 180, 1],
  ["src/app/icon.png", 64, 1],
];

for (const [ruta, tam, escala] of salidas) {
  await (await base(escala)).resize(tam, tam).flatten({ background: FONDO }).png().toFile(ruta);
  console.log("✓", ruta);
}
