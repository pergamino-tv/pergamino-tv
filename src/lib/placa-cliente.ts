import { nombresResponsables } from "@/lib/multas";
import { datosPlaca } from "@/lib/multas-placas";
import type { Multa } from "@/lib/tipos";

const ANCHO = 1600;
const MARGEN = 60;
const UTIL = ANCHO - 2 * MARGEN;

export function cargarImagen(url: string): Promise<HTMLImageElement> {
  return new Promise((resolver, rechazar) => {
    const i = new Image();
    i.crossOrigin = "anonymous"; // sin esto, el navegador no deja guardar el dibujo
    i.onload = () => resolver(i);
    i.onerror = () => rechazar(new Error("No se pudo abrir una foto."));
    i.src = url;
  });
}

/** La captura de la web de CABA con el detalle de la multa tiene el encabezado azul; la otra es la foto del auto. */
function esDetalle(i: HTMLImageElement): boolean {
  const c = document.createElement("canvas");
  c.width = 40;
  c.height = 4;
  const x = c.getContext("2d", { willReadFrequently: true })!;
  x.drawImage(i, 0, i.naturalHeight * 0.03, i.naturalWidth, i.naturalHeight * 0.08, 0, 0, 40, 4);
  const d = x.getImageData(0, 0, 40, 4).data;
  let azules = 0;
  for (let p = 0; p < d.length; p += 4) if (d[p + 2] - d[p] > 60) azules++;
  return azules > 80;
}

function renglones(x: CanvasRenderingContext2D, texto: string, max: number): string[] {
  const r: string[] = [];
  let linea = "";
  for (const palabra of texto.split(/\s+/)) {
    const junta = linea ? `${linea} ${palabra}` : palabra;
    if (linea && x.measureText(junta).width > max) {
      r.push(linea);
      linea = palabra;
    } else linea = junta;
  }
  if (linea) r.push(linea);
  return r;
}

/** Placa de una multa (JPEG): los datos arriba, la foto del auto y la captura con el detalle. */
export async function dibujarPlaca(m: Multa, urls: string[], logo: HTMLImageElement): Promise<Blob> {
  const fotos = (await Promise.all(urls.map(cargarImagen))).map((i) => ({ i, detalle: esDetalle(i) }));
  fotos.sort((a, b) => Number(a.detalle) - Number(b.detalle));

  const lienzo = document.createElement("canvas");
  const x = lienzo.getContext("2d");
  if (!x) throw new Error("No se pudo armar la placa.");
  const familia = getComputedStyle(document.body).fontFamily;
  const letra = (peso: number, px: number) => {
    x.font = `${peso} ${px}px ${familia}`;
  };

  letra(600, 34);
  const infraccion = renglones(x, m.infraccion ?? "Infracción sin detallar", UTIL);
  letra(400, 30);
  const detalles = [m.lugar && `Lugar: ${m.lugar}`, `Responsable: ${m.responsables.length ? nombresResponsables(m.responsables) : "Sin asignar"}`]
    .filter((t): t is string => Boolean(t))
    .flatMap((t) => renglones(x, t, UTIL));

  const yInfraccion = 350;
  const yDetalles = yInfraccion + infraccion.length * 44 + 14;
  const yFotos = yDetalles + detalles.length * 42 + 10;
  const cajas = fotos.map((f) => {
    const escala = Math.min(UTIL / f.i.naturalWidth, 1300 / f.i.naturalHeight);
    return { ...f, w: f.i.naturalWidth * escala, h: f.i.naturalHeight * escala };
  });

  // Cambiar el tamaño borra el lienzo y sus ajustes: se dibuja todo después.
  lienzo.width = ANCHO;
  lienzo.height = Math.round(yFotos + (cajas.length ? cajas.reduce((s, c) => s + c.h + 80, 0) : 60) + 30);
  x.imageSmoothingQuality = "high";
  x.fillStyle = "#f1eeea";
  x.fillRect(0, 0, ANCHO, lienzo.height);

  x.fillStyle = "#470d17";
  x.fillRect(0, 0, ANCHO, 170);
  const altoLogo = 100;
  const anchoLogo = (altoLogo * logo.naturalWidth) / logo.naturalHeight;
  x.drawImage(logo, ANCHO - MARGEN - anchoLogo, 35, anchoLogo, altoLogo);
  x.fillStyle = "#fff";
  letra(600, 66);
  x.fillText(m.numero_acta ? `Acta ${m.numero_acta}` : "Sin número de acta", MARGEN, 108, UTIL - anchoLogo - 40);

  datosPlaca(m).forEach(([etiqueta, valor], n) => {
    const izquierda = MARGEN + [0, 440, 890, 1210][n];
    x.fillStyle = "#71696a";
    letra(400, 25);
    x.fillText(etiqueta, izquierda, 222);
    x.fillStyle = "#1c1416";
    letra(600, 36);
    x.fillText(valor, izquierda, 266, [420, 430, 300, 270][n]);
  });
  x.fillStyle = "#d8d0c9";
  x.fillRect(MARGEN, 296, UTIL, 2);

  x.fillStyle = "#1c1416";
  letra(600, 34);
  infraccion.forEach((t, n) => x.fillText(t, MARGEN, yInfraccion + n * 44));
  x.fillStyle = "#4b4244";
  letra(400, 30);
  detalles.forEach((t, n) => x.fillText(t, MARGEN, yDetalles + n * 42));

  letra(600, 26);
  let y = yFotos;
  if (!cajas.length) {
    x.fillStyle = "#71696a";
    x.fillText("Sin fotos cargadas", MARGEN, y + 26);
  }
  for (const c of cajas) {
    x.fillStyle = "#71696a";
    x.fillText(c.detalle ? "Detalle de la multa" : "Foto", MARGEN, y + 26);
    y += 44;
    const izquierda = (ANCHO - c.w) / 2;
    x.drawImage(c.i, izquierda, y, c.w, c.h);
    x.strokeStyle = "#d8d0c9";
    x.lineWidth = 2;
    x.strokeRect(izquierda, y, c.w, c.h);
    y += c.h + 36;
  }

  return new Promise((resolver, rechazar) =>
    lienzo.toBlob((b) => (b ? resolver(b) : rechazar(new Error("No se pudo armar la placa."))), "image/jpeg", 0.9),
  );
}
