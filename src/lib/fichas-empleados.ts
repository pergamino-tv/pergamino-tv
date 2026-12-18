/**
 * Ficha breve de empleados para mandar a los canales (acreditaciones):
 * nombre completo, DNI y fecha de nacimiento, en PDF o en JPG.
 * Se arma en el navegador (no sale de la app ningún dato).
 */

export type FichaEmpleado = { nombre: string; dni: string; nacimiento: string };

const LOGO = "/logos/pergamino-tv-logo-1024.png";
const ROJO = "#d4121c";

/** Nombre de archivo: "datos-ana-perez" o "datos-personal-3-empleados". */
export function nombreArchivoFichas(fichas: FichaEmpleado[], extension: "pdf" | "jpg"): string {
  const base =
    fichas.length === 1
      ? `datos-${fichas[0].nombre
          .normalize("NFD")
          .replace(/[̀-ͯ]/g, "")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")}`
      : `datos-personal-${fichas.length}-empleados`;
  return `${base}.${extension}`;
}

function hoyTexto(): string {
  return new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date());
}

// ---------------------------------------------------------------------------
// PDF (A4, texto seleccionable)
// ---------------------------------------------------------------------------
export async function pdfFichas(fichas: FichaEmpleado[]): Promise<Blob> {
  const [{ PDFDocument, StandardFonts, rgb }, { textoPdf }] = await Promise.all([import("pdf-lib"), import("@/lib/pdf/ficha")]);
  const ANCHO = 595.28;
  const ALTO = 841.89;
  const M = 48;
  const NEGRO = rgb(0.09, 0.09, 0.11);
  const GRIS = rgb(0.45, 0.45, 0.49);
  const LINEA = rgb(0.88, 0.88, 0.9);
  const FONDO = rgb(0.975, 0.97, 0.965);
  const ROJO_PDF = rgb(0.83, 0.07, 0.11);

  const pdf = await PDFDocument.create();
  pdf.setTitle(fichas.length === 1 ? textoPdf(`Datos de ${fichas[0].nombre}`) : "Datos del personal");
  pdf.setAuthor("Pergamino TV");
  pdf.setCreator("Pergamino TV");
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logo = await fetch(LOGO)
    .then((r) => (r.ok ? r.arrayBuffer() : null))
    .then((b) => (b ? pdf.embedPng(b) : null))
    .catch(() => null);

  const ALTO_TARJETA = 92;
  const SEPARACION = 12;
  let pagina = pdf.addPage([ANCHO, ALTO]);
  let y = 0;

  const encabezado = () => {
    y = ALTO - M;
    if (logo) {
      const h = 40;
      const w = (logo.width / logo.height) * h;
      pagina.drawImage(logo, { x: M, y: y - h, width: w, height: h });
    } else {
      pagina.drawText("PERGAMINO TV", { x: M, y: y - 28, size: 22, font: negrita, color: ROJO_PDF });
    }
    const titulo = fichas.length === 1 ? "Datos del empleado" : "Datos del personal";
    pagina.drawText(titulo, { x: ANCHO - M - negrita.widthOfTextAtSize(titulo, 16), y: y - 18, size: 16, font: negrita, color: NEGRO });
    const fecha = `Al ${hoyTexto()}`;
    pagina.drawText(fecha, { x: ANCHO - M - normal.widthOfTextAtSize(fecha, 10), y: y - 34, size: 10, font: normal, color: GRIS });
    y -= 60;
    pagina.drawRectangle({ x: M, y, width: ANCHO - 2 * M, height: 2, color: ROJO_PDF });
    y -= 24;
  };
  encabezado();

  for (const f of fichas) {
    if (y - ALTO_TARJETA < M + 20) {
      pagina = pdf.addPage([ANCHO, ALTO]);
      encabezado();
    }
    const arriba = y;
    pagina.drawRectangle({ x: M, y: arriba - ALTO_TARJETA, width: ANCHO - 2 * M, height: ALTO_TARJETA, color: FONDO, borderColor: LINEA, borderWidth: 1 });
    const x = M + 18;
    pagina.drawText("NOMBRE COMPLETO", { x, y: arriba - 22, size: 8, font: negrita, color: GRIS });
    let nombre = textoPdf(f.nombre);
    let tam = 17;
    while (negrita.widthOfTextAtSize(nombre, tam) > ANCHO - 2 * M - 36 && tam > 10) tam -= 0.5;
    if (negrita.widthOfTextAtSize(nombre, tam) > ANCHO - 2 * M - 36) nombre = `${nombre.slice(0, 60)}…`;
    pagina.drawText(nombre, { x, y: arriba - 42, size: tam, font: negrita, color: NEGRO });
    const col = (ANCHO - 2 * M - 36) / 2;
    pagina.drawText("DNI", { x, y: arriba - 64, size: 8, font: negrita, color: GRIS });
    pagina.drawText(textoPdf(f.dni || "—"), { x, y: arriba - 80, size: 13, font: normal, color: NEGRO });
    pagina.drawText("FECHA DE NACIMIENTO", { x: x + col, y: arriba - 64, size: 8, font: negrita, color: GRIS });
    pagina.drawText(textoPdf(f.nacimiento || "—"), { x: x + col, y: arriba - 80, size: 13, font: normal, color: NEGRO });
    y = arriba - ALTO_TARJETA - SEPARACION;
  }

  const paginas = pdf.getPages();
  paginas.forEach((p, i) => {
    const pie = paginas.length > 1 ? `Pergamino TV · página ${i + 1} de ${paginas.length}` : "Pergamino TV";
    p.drawText(pie, { x: M, y: M - 18, size: 8, font: normal, color: GRIS });
  });
  const bytes = await pdf.save();
  return new Blob([bytes as BlobPart], { type: "application/pdf" });
}

// ---------------------------------------------------------------------------
// JPG (para mandar por WhatsApp)
// ---------------------------------------------------------------------------
function cargarImagen(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function rectRedondeado(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

export async function jpgFichas(fichas: FichaEmpleado[]): Promise<Blob> {
  const ANCHO = 1080;
  const M = 64;
  const ALTO_TARJETA = 210;
  const SEPARACION = 24;
  const ENCABEZADO = 200;
  const PIE = 80;
  const alto = ENCABEZADO + fichas.length * ALTO_TARJETA + (fichas.length - 1) * SEPARACION + PIE;
  const escala = 2;

  const lienzo = document.createElement("canvas");
  lienzo.width = ANCHO * escala;
  lienzo.height = alto * escala;
  const c = lienzo.getContext("2d");
  if (!c) throw new Error("El navegador no puede armar la imagen.");
  c.scale(escala, escala);
  const fuente = (peso: number, tam: number) => `${peso} ${tam}px -apple-system, "Segoe UI", Helvetica, Arial, sans-serif`;

  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, ANCHO, alto);

  const logo = await cargarImagen(LOGO);
  if (logo) {
    const h = 72;
    c.drawImage(logo, M, 56, (logo.width / logo.height) * h, h);
  } else {
    c.fillStyle = ROJO;
    c.font = fuente(800, 44);
    c.fillText("PERGAMINO TV", M, 110);
  }
  c.textAlign = "right";
  c.fillStyle = "#18181b";
  c.font = fuente(700, 34);
  c.fillText(fichas.length === 1 ? "Datos del empleado" : "Datos del personal", ANCHO - M, 92);
  c.fillStyle = "#71717a";
  c.font = fuente(400, 22);
  c.fillText(`Al ${hoyTexto()}`, ANCHO - M, 126);
  c.textAlign = "left";
  c.fillStyle = ROJO;
  c.fillRect(M, 160, ANCHO - 2 * M, 4);

  let y = ENCABEZADO;
  const ancho = ANCHO - 2 * M;
  for (const f of fichas) {
    c.fillStyle = "#f8f7f5";
    rectRedondeado(c, M, y, ancho, ALTO_TARJETA, 24);
    c.fill();
    c.strokeStyle = "#e4e4e7";
    c.lineWidth = 2;
    c.stroke();

    const x = M + 36;
    c.fillStyle = "#71717a";
    c.font = fuente(700, 18);
    c.fillText("NOMBRE COMPLETO", x, y + 46);
    let tam = 40;
    c.font = fuente(700, tam);
    while (c.measureText(f.nombre).width > ancho - 72 && tam > 22) {
      tam -= 1;
      c.font = fuente(700, tam);
    }
    c.fillStyle = "#18181b";
    c.fillText(f.nombre, x, y + 96);

    const col = (ancho - 72) / 2;
    c.fillStyle = "#71717a";
    c.font = fuente(700, 18);
    c.fillText("DNI", x, y + 142);
    c.fillText("FECHA DE NACIMIENTO", x + col, y + 142);
    c.fillStyle = "#18181b";
    c.font = fuente(500, 32);
    c.fillText(f.dni || "—", x, y + 184);
    c.fillText(f.nacimiento || "—", x + col, y + 184);
    y += ALTO_TARJETA + SEPARACION;
  }

  c.fillStyle = "#a1a1aa";
  c.font = fuente(400, 18);
  c.fillText("Pergamino TV", M, alto - 36);

  return new Promise((resolve, reject) => lienzo.toBlob((b) => (b ? resolve(b) : reject(new Error("No se pudo armar la imagen."))), "image/jpeg", 0.92));
}

/** En el celular abre "Compartir" (WhatsApp, mail…); en la compu lo descarga. */
export async function entregarArchivo(blob: Blob, nombre: string): Promise<void> {
  const archivo = new File([blob], nombre, { type: blob.type });
  const celular = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  if (celular && typeof navigator.canShare === "function" && navigator.canShare({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo], title: nombre });
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      // Si no se pudo compartir, se descarga.
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
