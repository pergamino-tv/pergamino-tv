/**
 * Ficha de un equipo en PDF (A4): datos, fotos e historial de ubicaciones.
 * Usa las fuentes estándar del PDF (Helvetica), que solo tienen los
 * caracteres de Europa occidental: el resto se reemplaza (ver `textoPdf`).
 */
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";

const ANCHO = 595.28;
const ALTO = 841.89;
const MARGEN = 42;
const UTIL = ANCHO - MARGEN * 2;

const NEGRO = rgb(0.09, 0.09, 0.11);
const GRIS = rgb(0.44, 0.44, 0.48);
const LINEA = rgb(0.89, 0.89, 0.91);
const ROJO = rgb(0.83, 0.07, 0.11);

export type DatosFichaPdf = {
  titulo: string;
  sku: string;
  /** Filas "etiqueta: valor" (las vacías se omiten). */
  datos: [string, string | null | undefined][];
  fotos: { jpeg: Uint8Array; deSerie: boolean }[];
  /** Fotos que no entraron (o no se pudieron bajar). */
  fotosOmitidas: number;
  historial: { fecha: string; movimiento: string; detalle: string }[];
  generado: string;
};

const EXTRA_WINANSI = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");

/** Deja solo caracteres que Helvetica puede escribir (á, ñ, ° sí; emojis y flechas no). */
export function textoPdf(texto: string): string {
  let salida = "";
  for (const ch of texto.normalize("NFC")) {
    const c = ch.codePointAt(0)!;
    if (ch === "\n" || ch === "\r" || ch === "\t") salida += " ";
    else if ((c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || EXTRA_WINANSI.has(ch)) salida += ch;
    else if (ch === "→") salida += "->";
    else {
      const base = ch.normalize("NFD").replace(/[̀-ͯ]/g, "");
      salida += base && /^[\x20-\x7e]+$/.test(base) ? base : "?";
    }
  }
  return salida;
}

/** Corta un texto en renglones que entren en `ancho`. */
export function partir(texto: string, fuente: PDFFont, tamano: number, ancho: number): string[] {
  const medir = (t: string) => fuente.widthOfTextAtSize(t, tamano);
  const renglones: string[] = [];
  let actual = "";
  for (const palabra of textoPdf(texto).split(/ +/).filter(Boolean)) {
    const prueba = actual ? `${actual} ${palabra}` : palabra;
    if (medir(prueba) <= ancho) {
      actual = prueba;
      continue;
    }
    if (actual) renglones.push(actual);
    // Palabra más larga que el renglón (ej. un N° de serie enorme): se corta.
    actual = "";
    for (const ch of palabra) {
      if (medir(actual + ch) > ancho && actual) {
        renglones.push(actual);
        actual = "";
      }
      actual += ch;
    }
  }
  if (actual) renglones.push(actual);
  return renglones.length ? renglones : [""];
}

export async function armarFichaPdf(f: DatosFichaPdf): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(textoPdf(`Ficha ${f.sku}`));
  pdf.setAuthor("Pergamino TV");
  pdf.setCreator("Pergamino TV");
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold);
  const mono = await pdf.embedFont(StandardFonts.Courier);

  let pagina: PDFPage = pdf.addPage([ANCHO, ALTO]);
  let y = ALTO - MARGEN;

  const escribir = (texto: string, x: number, alto: number, tam: number, fuente = normal, color = NEGRO) =>
    pagina.drawText(textoPdf(texto), { x, y: alto, size: tam, font: fuente, color });

  /** Si no entra `alto` en la página, pasa a una nueva. */
  const lugar = (alto: number) => {
    if (y - alto >= MARGEN + 20) return;
    pagina = pdf.addPage([ANCHO, ALTO]);
    y = ALTO - MARGEN;
  };

  /** Título de sección: si no entra junto con al menos una fila, pasa a la página siguiente. */
  const titulo = (texto: string) => {
    lugar(80);
    y -= 26;
    escribir(texto, MARGEN, y, 13, negrita);
    y -= 10;
  };

  // --- Encabezado
  escribir("PERGAMINO TV", MARGEN, y - 9, 9, negrita, ROJO);
  const generado = `Generada el ${f.generado}`;
  escribir(generado, ANCHO - MARGEN - normal.widthOfTextAtSize(textoPdf(generado), 8), y - 9, 8, normal, GRIS);
  y -= 22;
  escribir("Ficha de equipo", MARGEN, y - 9, 10, normal, GRIS);
  y -= 16;
  for (const renglon of partir(f.titulo, negrita, 20, UTIL)) {
    y -= 22;
    escribir(renglon, MARGEN, y, 20, negrita);
  }
  y -= 10;
  pagina.drawLine({ start: { x: MARGEN, y }, end: { x: ANCHO - MARGEN, y }, thickness: 1, color: NEGRO });

  // --- Datos
  const anchoEtiqueta = 130;
  for (const [etiqueta, valor] of f.datos) {
    if (!valor) continue;
    const esMono = etiqueta === "SKU" || etiqueta.startsWith("N°");
    const fuente = esMono ? mono : normal;
    const renglones = partir(valor, fuente, 10.5, UTIL - anchoEtiqueta);
    const alto = renglones.length * 14 + 10;
    lugar(alto);
    y -= 17;
    escribir(etiqueta, MARGEN, y, 9.5, normal, GRIS);
    renglones.forEach((r, i) => escribir(r, MARGEN + anchoEtiqueta, y - i * 14, 10.5, esMono ? mono : negrita));
    y -= (renglones.length - 1) * 14 + 7;
    pagina.drawLine({ start: { x: MARGEN, y }, end: { x: ANCHO - MARGEN, y }, thickness: 0.5, color: LINEA });
  }

  // --- Fotos (3 por fila)
  const imagenes: { img: PDFImage; deSerie: boolean }[] = [];
  let fallidas = 0;
  for (const foto of f.fotos) {
    try {
      imagenes.push({ img: await pdf.embedJpg(foto.jpeg), deSerie: foto.deSerie });
    } catch {
      fallidas++;
    }
  }
  if (imagenes.length) {
    titulo("Fotos");
    const hueco = 10;
    const lado = (UTIL - hueco * 2) / 3;
    for (let i = 0; i < imagenes.length; i += 3) {
      const fila = imagenes.slice(i, i + 3);
      const conLeyenda = fila.some((x) => x.deSerie);
      lugar(lado + (conLeyenda ? 16 : 6));
      y -= lado;
      fila.forEach(({ img, deSerie }, j) => {
        const escala = Math.min(lado / img.width, lado / img.height);
        const w = img.width * escala;
        const h = img.height * escala;
        const x0 = MARGEN + j * (lado + hueco);
        pagina.drawRectangle({ x: x0, y, width: lado, height: lado, color: rgb(0.96, 0.96, 0.97) });
        pagina.drawImage(img, { x: x0 + (lado - w) / 2, y: y + (lado - h) / 2, width: w, height: h });
        if (deSerie) escribir("Foto del N° de serie", x0, y - 11, 8, normal, GRIS);
      });
      y -= conLeyenda ? 16 : 6;
      y -= hueco;
    }
  }
  const omitidas = f.fotosOmitidas + fallidas;
  if (omitidas > 0) {
    lugar(16);
    y -= 12;
    escribir(`(${omitidas} ${omitidas === 1 ? "foto más" : "fotos más"} en la app)`, MARGEN, y, 8.5, normal, GRIS);
  }

  // --- Historial
  titulo("Historial de ubicaciones");
  const colFecha = 105;
  const colMov = 170;
  const anchoDetalle = UTIL - colFecha - colMov;
  if (f.historial.length === 0) {
    y -= 14;
    escribir("Sin movimientos registrados.", MARGEN, y, 10, normal, GRIS);
  }
  for (const m of f.historial) {
    const mov = partir(m.movimiento, negrita, 10, colMov - 10);
    const detalle = m.detalle ? partir(m.detalle, normal, 9, anchoDetalle) : [];
    const renglones = Math.max(mov.length, detalle.length, 1);
    lugar(renglones * 13 + 10);
    y -= 15;
    escribir(m.fecha, MARGEN, y, 9.5, normal, GRIS);
    mov.forEach((r, i) => escribir(r, MARGEN + colFecha, y - i * 13, 10, negrita));
    detalle.forEach((r, i) => escribir(r, MARGEN + colFecha + colMov, y - i * 13, 9, normal, GRIS));
    y -= (renglones - 1) * 13 + 7;
    pagina.drawLine({ start: { x: MARGEN, y }, end: { x: ANCHO - MARGEN, y }, thickness: 0.5, color: LINEA });
  }

  // --- Pie con número de página
  const paginas = pdf.getPages();
  paginas.forEach((p, i) => {
    const pie = textoPdf(`Pergamino TV · Ficha ${f.sku} · Página ${i + 1} de ${paginas.length}`);
    p.drawText(pie, {
      x: ANCHO / 2 - normal.widthOfTextAtSize(pie, 8) / 2,
      y: MARGEN / 2,
      size: 8,
      font: normal,
      color: GRIS,
    });
  });

  return pdf.save();
}
