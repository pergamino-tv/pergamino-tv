/**
 * Reporte de multas de un responsable en PDF (A4 apaisado): totales y el
 * detalle de cada multa, con la misma estética que el reporte de km.
 */
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import { formatearFechaSola } from "@/lib/formato";
import { NOMBRE_ESTADO_MULTA, NOMBRE_JURISDICCION } from "@/lib/multas";
import type { ReporteMultas } from "@/lib/multas-reporte";
import { partir, textoPdf } from "./ficha";

const ANCHO = 841.89;
const ALTO = 595.28;
const MARGEN = 30;
const UTIL = ANCHO - MARGEN * 2;

const NEGRO = rgb(0.09, 0.09, 0.11);
const GRIS = rgb(0.44, 0.44, 0.48);
const LINEA = rgb(0.89, 0.89, 0.91);
const FONDO = rgb(0.96, 0.96, 0.97);
const ROJO = rgb(0.83, 0.07, 0.11);

const pesos = (n: number | null) => (n == null ? "-" : `$${n.toLocaleString("es-AR", { maximumFractionDigits: 2 })}`);

/** Cada celda es una lista de textos: cada uno arranca renglón nuevo (el segundo y los siguientes, en gris). */
type Columna = { titulo: string; ancho: number; derecha?: boolean; envolver?: boolean };

const COLUMNAS: Columna[] = [
  { titulo: "Fecha", ancho: 52 },
  { titulo: "Hora", ancho: 32 },
  { titulo: "Móvil", ancho: 62, envolver: true },
  { titulo: "N° de acta", ancho: 74, envolver: true },
  { titulo: "Infracción", ancho: 200, envolver: true },
  { titulo: "Lugar", ancho: 150, envolver: true },
  { titulo: "Estado", ancho: 76, envolver: true },
  { titulo: "Vence", ancho: 52 },
  { titulo: "Monto", ancho: 60, derecha: true },
];

export async function armarReporteMultasPdf(r: ReporteMultas, generado: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(textoPdf(`Multas · ${r.nombre}`));
  pdf.setAuthor("Pergamino TV");
  pdf.setCreator("Pergamino TV");
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold);

  let pagina: PDFPage = pdf.addPage([ANCHO, ALTO]);
  let y = ALTO - MARGEN;

  const escribir = (texto: string, x: number, alto: number, tam: number, fuente: PDFFont = normal, color = NEGRO) =>
    pagina.drawText(textoPdf(texto), { x, y: alto, size: tam, font: fuente, color });
  const escribirDerecha = (texto: string, xDerecha: number, alto: number, tam: number, fuente: PDFFont = normal, color = NEGRO) =>
    escribir(texto, xDerecha - fuente.widthOfTextAtSize(textoPdf(texto), tam), alto, tam, fuente, color);
  const recortar = (texto: string, fuente: PDFFont, tam: number, ancho: number) => {
    let t = textoPdf(texto);
    if (fuente.widthOfTextAtSize(t, tam) <= ancho) return t;
    while (t.length > 1 && fuente.widthOfTextAtSize(`${t}...`, tam) > ancho) t = t.slice(0, -1);
    return `${t.trimEnd()}...`;
  };
  const linea = (grosor = 0.5, color = LINEA) => pagina.drawLine({ start: { x: MARGEN, y }, end: { x: ANCHO - MARGEN, y }, thickness: grosor, color });

  // --- Encabezado
  escribir("PERGAMINO TV", MARGEN, y - 9, 9, negrita, ROJO);
  escribirDerecha(`Generado el ${generado}`, ANCHO - MARGEN, y - 9, 8, normal, GRIS);
  y -= 24;
  escribir("Reporte de multas", MARGEN, y - 9, 10, normal, GRIS);
  y -= 30;
  escribir(r.nombre, MARGEN, y, 20, negrita);
  y -= 16;
  escribir(r.filtros ? `Filtros: ${r.filtros}` : "Todas las multas", MARGEN, y, 9.5, normal, GRIS);
  y -= 12;
  linea(1, NEGRO);

  // --- Totales
  const datos: [string, string, boolean?][] = [
    [String(r.cantidad), r.cantidad === 1 ? "Multa" : "Multas"],
    [pesos(r.total), "Total (sin anuladas)"],
    [pesos(r.aPagar), "A pagar (pendientes y en descargo)", r.aPagar > 0],
    [pesos(r.pagado), "Pagado"],
    [pesos(r.descontado), "Descontado al empleado"],
  ];
  const hueco = 8;
  const anchoCaja = (UTIL - hueco * (datos.length - 1)) / datos.length;
  y -= 14 + 46;
  datos.forEach(([valor, etiqueta, rojo], i) => {
    const x = MARGEN + i * (anchoCaja + hueco);
    pagina.drawRectangle({ x, y, width: anchoCaja, height: 46, color: FONDO });
    escribir(recortar(valor, negrita, 15, anchoCaja - 20), x + 10, y + 23, 15, negrita, rojo ? ROJO : NEGRO);
    escribir(recortar(etiqueta, normal, 8, anchoCaja - 20), x + 10, y + 10, 8, normal, GRIS);
  });
  const notas = [
    r.anuladas ? `${r.anuladas} ${r.anuladas === 1 ? "multa anulada" : "multas anuladas"} (no suman al total).` : "",
    r.compartidas ? "En las multas compartidas con otro responsable el monto es el de la multa entera." : "",
  ].filter(Boolean);
  if (notas.length) {
    y -= 14;
    escribir(notas.join(" "), MARGEN, y, 8.5, normal, GRIS);
  }

  // --- Detalle
  const tam = 8;
  const altoRenglon = tam + 3;
  const fijas = COLUMNAS.reduce((s, c) => s + c.ancho, 0);
  const flexible = COLUMNAS.findIndex((c) => c.titulo === "Infracción");
  const anchos = COLUMNAS.map((c, i) => (i === flexible ? c.ancho + Math.max(0, UTIL - fijas) : c.ancho));
  const xs = anchos.map((_, i) => MARGEN + anchos.slice(0, i).reduce((s, a) => s + a, 0));

  const encabezado = () => {
    y -= 14;
    COLUMNAS.forEach((c, i) => {
      const t = recortar(c.titulo, negrita, tam - 0.5, anchos[i] - 4);
      if (c.derecha) escribirDerecha(t, xs[i] + anchos[i] - 4, y, tam - 0.5, negrita, GRIS);
      else escribir(t, xs[i], y, tam - 0.5, negrita, GRIS);
    });
    y -= 5;
    linea(0.8, GRIS);
  };
  const nuevaPagina = (titulo: string) => {
    pagina = pdf.addPage([ANCHO, ALTO]);
    y = ALTO - MARGEN;
    escribir(titulo, MARGEN, y - 10, 9, negrita, GRIS);
    y -= 12;
    encabezado();
  };

  y -= 26;
  escribir("Detalle de multas", MARGEN, y, 12, negrita);
  encabezado();
  if (r.filas.length === 0) {
    y -= 14;
    escribir("No hay multas con estos filtros.", MARGEN, y, 9, normal, GRIS);
  }

  /** Cada texto de la celda en renglones; devuelve [renglón, es el primero (negro) o no (gris)]. */
  const renglones = (textos: (string | null)[], i: number, fuente: PDFFont): [string, boolean][] => {
    const c = COLUMNAS[i];
    const salida: [string, boolean][] = [];
    textos.forEach((texto, j) => {
      if (!texto) return;
      const partes = c.envolver ? partir(texto, j === 0 ? fuente : normal, tam, anchos[i] - 6).slice(0, 8) : [recortar(texto, fuente, tam, anchos[i] - 5)];
      for (const p of partes) salida.push([p, j === 0]);
    });
    // Una celda sin textos (la fila del total) queda vacía; una con datos faltantes muestra "-".
    return salida.length || textos.length === 0 ? salida : [["-", true]];
  };

  const fila = (celdas: (string | null)[][], fuerte = false) => {
    const fuente = fuerte ? negrita : normal;
    const medidas = celdas.map((textos, i) => renglones(textos, i, fuente));
    const cuantos = Math.max(1, ...medidas.map((m) => m.length));
    const alto = cuantos * altoRenglon + 5;
    if (y - alto < MARGEN + 16) nuevaPagina(`Multas de ${r.nombre} (sigue)`);
    if (fuerte) pagina.drawRectangle({ x: MARGEN, y: y - alto, width: UTIL, height: alto, color: FONDO });
    y -= altoRenglon + 1;
    medidas.forEach((lineas, i) =>
      lineas.forEach(([t, principal], j) => {
        const alto = y - j * altoRenglon;
        const color = principal ? NEGRO : GRIS;
        if (COLUMNAS[i].derecha) escribirDerecha(t, xs[i] + anchos[i] - 4, alto, tam, fuente, color);
        else escribir(t, xs[i], alto, tam, fuente, color);
      }),
    );
    y -= (cuantos - 1) * altoRenglon + 4;
    linea();
  };

  for (const f of r.filas) {
    fila([
      [formatearFechaSola(f.fecha)],
      [f.hora],
      [f.movil, f.dominio && f.dominio !== f.movil ? f.dominio : null],
      [f.acta ?? "-", NOMBRE_JURISDICCION[f.jurisdiccion], f.organismo],
      [f.infraccion ?? "Sin detallar", f.compartidaCon && `Compartida con ${f.compartidaCon}`, f.notas && `Nota: ${f.notas}`],
      [f.lugar],
      [NOMBRE_ESTADO_MULTA[f.estado]],
      [f.vencimiento ? formatearFechaSola(f.vencimiento) : null],
      [pesos(f.monto)],
    ]);
  }
  if (r.filas.length) fila([["Total"], [], [], [], [`${r.cantidad} ${r.cantidad === 1 ? "multa" : "multas"}`], [], [], [], [pesos(r.total)]], true);

  // --- Pie con número de página
  const paginas = pdf.getPages();
  paginas.forEach((p, i) => {
    const pie = textoPdf(`Pergamino TV · Multas de ${r.nombre} · Página ${i + 1} de ${paginas.length}`);
    p.drawText(pie, { x: ANCHO / 2 - normal.widthOfTextAtSize(pie, 8) / 2, y: MARGEN / 2, size: 8, font: normal, color: GRIS });
  });

  return pdf.save();
}
