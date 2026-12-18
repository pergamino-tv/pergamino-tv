/**
 * Reporte de kilómetros en PDF (A4 apaisado): totales, resumen, tablas por
 * móvil, día, camarógrafo y cliente, y la lista de viajes.
 */
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import { NOMBRE_BLOQUE, textoDuracion, textoExtra } from "@/lib/planillas";
import { fechaConDia, horario, miles, type Reporte } from "@/lib/reportes";
import { partir, textoPdf } from "./ficha";

const ANCHO = 841.89;
const ALTO = 595.28;
const MARGEN = 36;
const UTIL = ANCHO - MARGEN * 2;

const NEGRO = rgb(0.09, 0.09, 0.11);
const GRIS = rgb(0.44, 0.44, 0.48);
const LINEA = rgb(0.89, 0.89, 0.91);
const FONDO = rgb(0.96, 0.96, 0.97);
const ROJO = rgb(0.83, 0.07, 0.11);

export type DatosReportePdf = {
  titulo: string;
  filtros: string;
  generado: string;
  /** Resumen de la IA (opcional). */
  resumen: string | null;
  reporte: Reporte;
  kmCubiertos: number;
};

type Columna = { titulo: string; ancho: number; derecha?: boolean; envolver?: boolean };

const pesos = (n: number | null) => (n == null ? "-" : `$${n.toLocaleString("es-AR", { maximumFractionDigits: 2 })}`);
const km = (n: number | null) => (n == null ? "-" : miles(n));

export async function armarReportePdf(d: DatosReportePdf): Promise<Uint8Array> {
  const r = d.reporte;
  const pdf = await PDFDocument.create();
  pdf.setTitle(textoPdf(`Reporte de km · ${d.titulo}`));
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
  /** Recorta un texto con "…" para que entre en `ancho`. */
  const recortar = (texto: string, fuente: PDFFont, tam: number, ancho: number) => {
    let t = textoPdf(texto);
    if (fuente.widthOfTextAtSize(t, tam) <= ancho) return t;
    while (t.length > 1 && fuente.widthOfTextAtSize(`${t}...`, tam) > ancho) t = t.slice(0, -1);
    return `${t.trimEnd()}...`;
  };
  const nuevaPagina = () => {
    pagina = pdf.addPage([ANCHO, ALTO]);
    y = ALTO - MARGEN;
  };
  const lugar = (alto: number) => {
    if (y - alto < MARGEN + 16) nuevaPagina();
  };
  const linea = (grosor = 0.5, color = LINEA) => pagina.drawLine({ start: { x: MARGEN, y }, end: { x: ANCHO - MARGEN, y }, thickness: grosor, color });

  // --- Encabezado
  escribir("PERGAMINO TV", MARGEN, y - 9, 9, negrita, ROJO);
  escribirDerecha(`Generado el ${d.generado}`, ANCHO - MARGEN, y - 9, 8, normal, GRIS);
  y -= 24;
  escribir("Reporte de kilómetros", MARGEN, y - 9, 10, normal, GRIS);
  y -= 30;
  escribir(d.titulo, MARGEN, y, 20, negrita);
  y -= 16;
  escribir(d.filtros ? `Filtros: ${d.filtros}` : "Todos los móviles", MARGEN, y, 9.5, normal, GRIS);
  if (r.soloCamarografo) {
    y -= 12;
    escribir(`Se cuentan solo los turnos de ${r.soloCamarografo}.`, MARGEN, y, 9.5, normal, GRIS);
  }
  y -= 12;
  linea(1, NEGRO);

  // --- Totales
  const datos: [string, string][] = [
    [`${km(r.km)} km`, "Km totales"],
    [`${km(r.exceso)} km`, `Km excedidos (más de ${d.kmCubiertos})`],
    [String(r.dias), r.dias === 1 ? "Día trabajado" : "Días trabajados"],
    [`${km(r.promedioDiario)} km`, "Promedio por día trabajado"],
    [String(r.planillas), r.planillas === 1 ? "Planilla" : "Planillas"],
  ];
  if (r.importe != null) datos.push([pesos(r.importe), "Importe del exceso"]);
  const hueco = 8;
  const anchoCaja = (UTIL - hueco * (datos.length - 1)) / datos.length;
  y -= 14 + 52;
  datos.forEach(([valor, etiqueta], i) => {
    const x = MARGEN + i * (anchoCaja + hueco);
    pagina.drawRectangle({ x, y, width: anchoCaja, height: 52, color: FONDO });
    escribir(recortar(valor, negrita, 16, anchoCaja - 20), x + 10, y + 26, 16, negrita);
    escribir(recortar(etiqueta, normal, 8.5, anchoCaja - 20), x + 10, y + 11, 8.5, normal, GRIS);
  });

  // --- Resumen
  if (d.resumen?.trim()) {
    y -= 30;
    escribir("Resumen", MARGEN, y, 13, negrita);
    y -= 6;
    for (const parrafo of d.resumen.split(/\n+/).map((p) => p.trim()).filter(Boolean)) {
      const vineta = /^[-•*]\s+/.test(parrafo);
      const texto = parrafo.replace(/^[-•*]\s+/, "");
      const sangria = vineta ? 12 : 0;
      for (const [i, renglon] of partir(texto, normal, 10, UTIL - sangria).entries()) {
        lugar(14);
        y -= 14;
        if (vineta && i === 0) escribir("•", MARGEN + 2, y, 10, negrita);
        escribir(renglon, MARGEN + sangria, y, 10);
      }
      y -= 3;
    }
  }

  // --- Tablas
  const ALTO_RENGLON = 11.5;
  const tabla = (titulo: string, columnas: Columna[], filas: string[][], nota?: string) => {
    // El ancho sobrante se lo lleva la última columna que envuelve (o la última).
    const fijas = columnas.reduce((s, c) => s + c.ancho, 0);
    const flexible = Math.max(columnas.findLastIndex((c) => c.envolver), 0) || columnas.length - 1;
    const anchos = columnas.map((c, i) => (i === flexible ? c.ancho + Math.max(0, UTIL - fijas) : c.ancho));
    const xs = anchos.map((_, i) => MARGEN + anchos.slice(0, i).reduce((s, a) => s + a, 0));
    const encabezado = () => {
      y -= 16;
      columnas.forEach((c, i) => {
        const t = recortar(c.titulo, negrita, 8, anchos[i] - 6);
        if (c.derecha) escribirDerecha(t, xs[i] + anchos[i] - 4, y, 8, negrita, GRIS);
        else escribir(t, xs[i], y, 8, negrita, GRIS);
      });
      y -= 5;
      linea(0.8, GRIS);
    };

    lugar(70);
    y -= 26;
    escribir(titulo, MARGEN, y, 13, negrita);
    if (nota) escribir(nota, MARGEN + negrita.widthOfTextAtSize(textoPdf(titulo), 13) + 10, y, 8.5, normal, GRIS);
    encabezado();
    if (filas.length === 0) {
      y -= 15;
      escribir("Sin datos.", MARGEN, y, 9, normal, GRIS);
      return;
    }
    for (const fila of filas) {
      const celdas = fila.map((texto, i) =>
        columnas[i].envolver ? partir(texto, normal, 8.5, anchos[i] - 6).slice(0, 4) : [recortar(texto, normal, 8.5, anchos[i] - 6)],
      );
      const renglones = Math.max(...celdas.map((c) => c.length));
      const alto = renglones * ALTO_RENGLON + 6;
      if (y - alto < MARGEN + 16) {
        nuevaPagina();
        escribir(`${titulo} (sigue)`, MARGEN, y - 10, 9, negrita, GRIS);
        y -= 12;
        encabezado();
      }
      y -= ALTO_RENGLON + 2;
      celdas.forEach((lineas, i) =>
        lineas.forEach((t, j) => {
          if (columnas[i].derecha) escribirDerecha(t, xs[i] + anchos[i] - 4, y - j * ALTO_RENGLON, 8.5);
          else escribir(t, xs[i], y - j * ALTO_RENGLON, 8.5);
        }),
      );
      y -= (renglones - 1) * ALTO_RENGLON + 4;
      linea();
    }
  };

  const conImporte = r.porMovil.some((m) => m.importe != null);
  tabla(
    "Por móvil",
    [
      { titulo: "Móvil", ancho: 110 },
      { titulo: "Patente", ancho: 90 },
      { titulo: "Planillas", ancho: 70, derecha: true },
      { titulo: "Días", ancho: 60, derecha: true },
      { titulo: "Km", ancho: 90, derecha: true },
      { titulo: "Km excedidos", ancho: 90, derecha: true },
      ...(conImporte ? [{ titulo: "Importe exceso", ancho: 100, derecha: true }] : []),
      { titulo: "", ancho: 0 },
    ],
    r.porMovil.map((m) => [
      m.codigo,
      m.patente ?? "-",
      String(m.planillas),
      String(m.dias),
      km(m.km),
      km(m.exceso),
      ...(conImporte ? [pesos(m.importe)] : []),
      "",
    ]),
  );

  tabla(
    "Por día",
    [
      { titulo: "Día", ancho: 110 },
      { titulo: "Móviles", ancho: 70, derecha: true },
      { titulo: "Planillas", ancho: 70, derecha: true },
      { titulo: "Km", ancho: 90, derecha: true },
      { titulo: "Km excedidos", ancho: 90, derecha: true },
      { titulo: "", ancho: 0 },
    ],
    r.porDia.map((x) => [fechaConDia(x.fecha), String(x.moviles), String(x.planillas), km(x.km), km(x.exceso), ""]),
  );

  if (r.porCamarografo.length) {
    tabla(
      "Por camarógrafo",
      [
        { titulo: "Camarógrafo", ancho: 170 },
        { titulo: "Turnos", ancho: 55, derecha: true },
        { titulo: "Km", ancho: 75, derecha: true },
        { titulo: "Horas", ancho: 80, derecha: true },
        { titulo: "Extra (+8 h)", ancho: 95, derecha: true },
      ],
      r.porCamarografo.map((c) => [c.nombre, String(c.turnos), km(c.km), c.minutos ? textoDuracion(c.minutos) : "—", c.extra ? textoExtra(c.extra) : "—"]),
    );
  }

  tabla(
    "Por cliente",
    [
      { titulo: "Cliente", ancho: 200 },
      { titulo: "Planillas", ancho: 70, derecha: true },
      { titulo: "Km", ancho: 90, derecha: true },
      { titulo: "Km excedidos", ancho: 90, derecha: true },
      { titulo: "", ancho: 0 },
    ],
    r.porCliente.map((c) => [c.cliente, String(c.planillas), km(c.km), km(c.exceso), ""]),
  );

  tabla(
    "Viajes",
    [
      { titulo: "Día", ancho: 56 },
      { titulo: "Móvil", ancho: 52 },
      { titulo: "Turno", ancho: 58 },
      { titulo: "Horario", ancho: 64 },
      { titulo: "Km inicio", ancho: 52, derecha: true },
      { titulo: "Km fin", ancho: 52, derecha: true },
      { titulo: "Km", ancho: 40, derecha: true },
      { titulo: "Exceso", ancho: 42, derecha: true },
      { titulo: "", ancho: 8 },
      { titulo: "Camarógrafo", ancho: 92, envolver: true },
      { titulo: "Cliente", ancho: 80 },
      { titulo: "Destinos", ancho: 100, envolver: true },
    ],
    r.viajes.map((v) => [
      fechaConDia(v.fecha),
      v.movil,
      NOMBRE_BLOQUE[v.tipo],
      horario(v.hora_entrada, v.hora_salida) || "-",
      km(v.km_inicio),
      km(v.km_fin),
      km(v.km_total),
      km(v.km_exceso),
      "",
      v.camarografo ?? "-",
      v.cliente ?? "-",
      v.destinos.join(" / ") || "-",
    ]),
    r.viajes.some((v) => v.km_exceso == null && v.km_total != null) ? "En las planillas 'todo junto' el exceso es del día entero." : undefined,
  );

  // --- Pie con número de página
  const paginas = pdf.getPages();
  paginas.forEach((p, i) => {
    const pie = textoPdf(`Pergamino TV · Reporte de km · ${d.titulo} · Página ${i + 1} de ${paginas.length}`);
    p.drawText(pie, { x: ANCHO / 2 - normal.widthOfTextAtSize(pie, 8) / 2, y: MARGEN / 2, size: 8, font: normal, color: GRIS });
  });

  return pdf.save();
}
