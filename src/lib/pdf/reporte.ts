/**
 * Reporte de kilómetros en PDF (A4 vertical): totales, resumen, tablas por
 * móvil, día y camarógrafo, y la lista de viajes agrupada por día.
 */
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import { textoDuracion, textoExtra } from "@/lib/planillas";
import { fechaConDia, horario, miles, type Reporte } from "@/lib/reportes";
import { partir, textoPdf } from "./ficha";

const ANCHO = 595.28;
const ALTO = 841.89;
const MARGEN = 30;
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

type Columna = { titulo: string; ancho: number; derecha?: boolean; centro?: boolean; envolver?: boolean };
/** Una fila: sus celdas y, si va, una raya más marcada arriba (cambio de día). */
type Fila = string[] | { celdas: string[]; separar?: boolean; negrita?: boolean; /** Celdas a usar si la fila abre una hoja (repite el día). */ alAbrirHoja?: string[] };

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
  const porRenglon = 3;
  const anchoCaja = (UTIL - hueco * (porRenglon - 1)) / porRenglon;
  y -= 14;
  datos.forEach(([valor, etiqueta], i) => {
    const col = i % porRenglon;
    if (col === 0) y -= (i ? hueco : 0) + 46;
    const x = MARGEN + col * (anchoCaja + hueco);
    pagina.drawRectangle({ x, y, width: anchoCaja, height: 46, color: FONDO });
    escribir(recortar(valor, negrita, 15, anchoCaja - 20), x + 10, y + 23, 15, negrita, i === 1 ? ROJO : NEGRO);
    escribir(recortar(etiqueta, normal, 8, anchoCaja - 20), x + 10, y + 10, 8, normal, GRIS);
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
  const tabla = (
    titulo: string,
    columnas: Columna[],
    filas: Fila[],
    { nota, tam = 8.5, hojaNueva = false }: { nota?: string; tam?: number; hojaNueva?: boolean } = {},
  ) => {
    const altoRenglon = tam + 3;
    // El ancho sobrante se lo lleva la última columna que envuelve (o la última).
    const fijas = columnas.reduce((s, c) => s + c.ancho, 0);
    const flexible = Math.max(columnas.findLastIndex((c) => c.envolver), 0) || columnas.length - 1;
    const anchos = columnas.map((c, i) => (i === flexible ? c.ancho + Math.max(0, UTIL - fijas) : c.ancho));
    const xs = anchos.map((_, i) => MARGEN + anchos.slice(0, i).reduce((s, a) => s + a, 0));
    const enCelda = (t: string, i: number, alto: number, tamano: number, fuente: PDFFont, color = NEGRO) => {
      const c = columnas[i];
      if (c.derecha) escribirDerecha(t, xs[i] + anchos[i] - 4, alto, tamano, fuente, color);
      else if (c.centro) escribir(t, xs[i] + (anchos[i] - fuente.widthOfTextAtSize(textoPdf(t), tamano)) / 2, alto, tamano, fuente, color);
      else escribir(t, xs[i], alto, tamano, fuente, color);
    };
    const encabezado = () => {
      // Los títulos pueden ir en dos renglones ("Km\ninicial").
      const renglones = Math.max(...columnas.map((c) => c.titulo.split("\n").length));
      y -= 14;
      columnas.forEach((c, i) =>
        c.titulo.split("\n").forEach((t, j) => {
          const desde = renglones - c.titulo.split("\n").length;
          enCelda(recortar(t, negrita, tam - 1, anchos[i] - 4), i, y - (desde + j) * (tam + 1), tam - 1, negrita, GRIS);
        }),
      );
      y -= (renglones - 1) * (tam + 1) + 5;
      linea(0.8, GRIS);
    };

    // Una tabla larga arranca en hoja nueva si queda menos de media hoja.
    if (hojaNueva && y < ALTO / 2) nuevaPagina();
    else lugar(70);
    y -= 24;
    escribir(titulo, MARGEN, y, 12, negrita);
    if (nota) escribir(nota, MARGEN + negrita.widthOfTextAtSize(textoPdf(titulo), 12) + 10, y, 8, normal, GRIS);
    encabezado();
    if (filas.length === 0) {
      y -= 14;
      escribir("Sin datos.", MARGEN, y, 9, normal, GRIS);
      return;
    }
    for (const fila of filas) {
      const f = Array.isArray(fila) ? { celdas: fila } : fila;
      const { separar, negrita: fuerte } = f;
      const fuente = fuerte ? negrita : normal;
      const medir = (textos: string[]) => textos.map((texto, i) =>
        columnas[i].envolver ? partir(texto, fuente, tam, anchos[i] - 6).slice(0, 6) : [recortar(texto, fuente, tam, anchos[i] - 5)],
      );
      let celdas = medir(f.celdas);
      let renglones = Math.max(...celdas.map((c) => c.length));
      let alto = renglones * altoRenglon + 5;
      if (y - alto < MARGEN + 16) {
        if (f.alAbrirHoja) {
          celdas = medir(f.alAbrirHoja);
          renglones = Math.max(...celdas.map((c) => c.length));
          alto = renglones * altoRenglon + 5;
        }
        nuevaPagina();
        escribir(`${titulo} (sigue)`, MARGEN, y - 10, 9, negrita, GRIS);
        y -= 12;
        encabezado();
      } else if (separar) {
        // Cambio de día: raya más marcada arriba.
        pagina.drawLine({ start: { x: MARGEN, y }, end: { x: ANCHO - MARGEN, y }, thickness: 0.8, color: GRIS });
      }
      if (fuerte) pagina.drawRectangle({ x: MARGEN, y: y - alto, width: UTIL, height: alto, color: FONDO });
      y -= altoRenglon + 1;
      celdas.forEach((lineas, i) => lineas.forEach((t, j) => enCelda(t, i, y - j * altoRenglon, tam, fuente)));
      y -= (renglones - 1) * altoRenglon + 4;
      linea();
    }
  };

  const conImporte = r.porMovil.some((m) => m.importe != null);
  tabla(
    "Por móvil",
    [
      { titulo: "Móvil", ancho: 80 },
      { titulo: "Patente", ancho: 70 },
      { titulo: "Planillas", ancho: 60, derecha: true },
      { titulo: "Días", ancho: 45, derecha: true },
      { titulo: "Km", ancho: 70, derecha: true },
      { titulo: "Km exceso", ancho: 70, derecha: true },
      ...(conImporte ? [{ titulo: "Importe exceso", ancho: 90, derecha: true }] : []),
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

  if (r.porCamarografo.length) {
    tabla(
      "Por camarógrafo",
      [
        { titulo: "Camarógrafo", ancho: 190 },
        { titulo: "Turnos", ancho: 55, derecha: true },
        { titulo: "Km", ancho: 70, derecha: true },
        { titulo: "Horas", ancho: 85, derecha: true },
        { titulo: "Horas adicionales", ancho: 100, derecha: true },
        { titulo: "", ancho: 0 },
      ],
      r.porCamarografo.map((c) => [c.nombre, String(c.turnos), km(c.km), c.minutos ? textoDuracion(c.minutos) : "—", c.extra ? textoExtra(c.extra) : "—", ""]),
    );
  }

  tabla(
    "Por día",
    [
      { titulo: "Día", ancho: 90 },
      { titulo: "Móviles", ancho: 60, derecha: true },
      { titulo: "Planillas", ancho: 60, derecha: true },
      { titulo: "Km", ancho: 70, derecha: true },
      { titulo: "Km exceso", ancho: 70, derecha: true },
      { titulo: "", ancho: 0 },
    ],
    r.porDia.map((x) => [fechaConDia(x.fecha), String(x.moviles), String(x.planillas), km(x.km), km(x.exceso), ""]),
  );

  // Viajes: el día va solo en el primer turno de cada día, con una raya que los separa.
  const horas = (minutos: number | null) => (minutos == null ? "-" : minutos ? textoExtra(minutos) : "—");
  const filasViajes: Fila[] = r.viajes.map((v, i) => {
    const nuevoDia = i === 0 || r.viajes[i - 1].fecha !== v.fecha;
    const celdas = [
        fechaConDia(v.fecha),
        v.movil,
        v.mochila ?? "-",
        horario(v.hora_entrada, v.hora_salida) || "-",
        horas(v.extra),
        km(v.km_inicio),
        km(v.km_fin),
        km(v.km_total),
        km(v.km_exceso),
        v.camarografo ?? "-",
        v.destinos.join(" / ") || "-",
    ];
    return { separar: nuevoDia && i > 0, celdas: nuevoDia ? celdas : ["", ...celdas.slice(1)], alAbrirHoja: celdas };
  });
  if (r.viajes.length) {
    const sumaExtra = r.viajes.reduce((s, v) => s + (v.extra ?? 0), 0);
    filasViajes.push({
      negrita: true,
      celdas: ["Total", "", "", `${r.viajes.length} turnos`, sumaExtra ? textoExtra(sumaExtra) : "—", "", "", km(r.km), km(r.exceso), "", ""],
    });
  }
  tabla(
    "Viajes",
    [
      { titulo: "Día", ancho: 42 },
      { titulo: "Móvil", ancho: 36 },
      { titulo: "Mochila", ancho: 30, centro: true },
      { titulo: "Horario", ancho: 52 },
      { titulo: "Horas\nadicionales", ancho: 55, derecha: true },
      { titulo: "Km\ninicial", ancho: 37, derecha: true },
      { titulo: "Km\nfinal", ancho: 37, derecha: true },
      { titulo: "Km\ntotales", ancho: 32, derecha: true },
      { titulo: "Km\nexceso", ancho: 32, derecha: true },
      { titulo: "", ancho: 5 },
      { titulo: "Camarógrafo", ancho: 76, envolver: true },
      { titulo: "Destinos", ancho: 80, envolver: true },
    ],
    filasViajes.map((f) => {
      if (Array.isArray(f)) return f;
      const conHueco = (c: string[]) => [...c.slice(0, 9), "", ...c.slice(9)];
      return { ...f, celdas: conHueco(f.celdas), alAbrirHoja: f.alAbrirHoja && conHueco(f.alAbrirHoja) };
    }),
    {
      tam: 7.5,
      hojaNueva: true,
      nota: r.viajes.some((v) => v.km_exceso == null && v.km_total != null) ? "En las planillas 'todo junto' el exceso es del día entero." : undefined,
    },
  );

  // --- Pie con número de página
  const paginas = pdf.getPages();
  paginas.forEach((p, i) => {
    const pie = textoPdf(`Pergamino TV · Reporte de km · ${d.titulo} · Página ${i + 1} de ${paginas.length}`);
    p.drawText(pie, { x: ANCHO / 2 - normal.widthOfTextAtSize(pie, 8) / 2, y: MARGEN / 2, size: 8, font: normal, color: GRIS });
  });

  return pdf.save();
}
