/**
 * Ficha de empleados para mandar a los canales (acreditaciones): todos los
 * datos y las fotos del DNI y la licencia, una hoja A4 por empleado, en PDF o
 * en JPG. Se arma en el navegador: los datos no pasan por ningún otro lado.
 */

/** Lo que tiene la lista para elegir empleados y avisar qué les falta. */
export type FichaEmpleado = { id: string; nombre: string; dni: string; nacimiento: string };

/** Todo lo que va en la hoja (lo trae el servidor al descargar, ya con formato). */
export type DatosFicha = {
  nombre: string;
  /** De a tres por fila; `ancho` 2 ocupa dos columnas. */
  campos: { etiqueta: string; valor: string; ancho?: 1 | 2 }[];
  /** Enlaces temporales a las fotos de los documentos que tenga cargadas. */
  fotos: { titulo: string; url: string }[];
};

const LOGO = "/logos/pergamino-tv-logo-1024.png";

/** Nombre de archivo: "datos-ana-perez" o "datos-personal-3-empleados". */
export function nombreArchivoFichas(nombres: string[], extension: "pdf" | "jpg"): string {
  const base = nombres.length === 1 ? `datos-${aSlug(nombres[0])}` : `datos-personal-${nombres.length}-empleados`;
  return `${base}.${extension}`;
}

function aSlug(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function hoyTexto(): string {
  return new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date());
}

// ---------------------------------------------------------------------------
// Diseño de la hoja (en puntos de A4, origen arriba a la izquierda). El PDF y
// el JPG dibujan lo mismo.
// ---------------------------------------------------------------------------
export const HOJA = { ancho: 595.28, alto: 841.89 };
const M = 40;
const UTIL = HOJA.ancho - 2 * M;
const COLOR = { negro: "#18181b", gris: "#71717a", linea: "#e4e4e7", fondo: "#f8f7f5", rojo: "#d4121c", suave: "#a1a1aa" };

type Color = keyof typeof COLOR;
type Medida = { w: number; h: number };
type Medir = (texto: string, tam: number, negrita: boolean) => number;
export type Trazo =
  | { t: "texto"; x: number; y: number; texto: string; tam: number; negrita?: boolean; color: Color; derecha?: boolean }
  | { t: "caja"; x: number; y: number; w: number; h: number; relleno?: Color; borde?: Color; radio: number }
  | { t: "imagen"; x: number; y: number; w: number; h: number; cual: "logo" | number };

/** Achica el texto hasta que entre en `ancho` (agrega "…"). */
function recortar(texto: string, ancho: number, tam: number, negrita: boolean, medir: Medir): string {
  if (medir(texto, tam, negrita) <= ancho) return texto;
  let t = texto;
  while (t.length > 1 && medir(`${t}…`, tam, negrita) > ancho) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

/** Lo que se dibuja en la hoja de un empleado. `fotos`: tamaño de cada foto (null si no se pudo bajar). */
export function armarHoja(f: DatosFicha, fotos: (Medida | null)[], logo: Medida | null, medir: Medir, pie: string): Trazo[] {
  const trazos: Trazo[] = [];
  const texto = (x: number, y: number, t: string, tam: number, color: Color, negrita = false, derecha = false) =>
    trazos.push({ t: "texto", x, y, texto: t, tam, color, negrita, derecha });

  // Encabezado
  if (logo) {
    const h = 34;
    trazos.push({ t: "imagen", cual: "logo", x: M, y: M, w: (logo.w / logo.h) * h, h });
  } else {
    texto(M, M + 26, "PERGAMINO TV", 20, "rojo", true);
  }
  texto(HOJA.ancho - M, M + 16, "Ficha del empleado", 15, "negro", true, true);
  texto(HOJA.ancho - M, M + 30, `Al ${hoyTexto()}`, 9, "gris", false, true);
  trazos.push({ t: "caja", x: M, y: M + 46, w: UTIL, h: 2, relleno: "rojo", radio: 0 });
  let y = M + 72;

  // Nombre
  texto(M, y, "NOMBRE COMPLETO", 8, "gris", true);
  let tam = 22;
  while (medir(f.nombre, tam, true) > UTIL && tam > 13) tam -= 0.5;
  texto(M, y + 26, recortar(f.nombre, UTIL, tam, true, medir), tam, "negro", true);
  y += 44;

  // Datos, de a tres por fila
  const filas: DatosFicha["campos"][] = [];
  let fila: DatosFicha["campos"] = [];
  let usadas = 0;
  for (const c of f.campos) {
    const ancho = c.ancho ?? 1;
    if (usadas + ancho > 3) {
      filas.push(fila);
      fila = [];
      usadas = 0;
    }
    fila.push(c);
    usadas += ancho;
  }
  if (fila.length) filas.push(fila);
  const PAD = 16;
  const ALTO_FILA = 42;
  const col = (UTIL - 2 * PAD) / 3;
  const altoCaja = PAD * 2 + filas.length * ALTO_FILA - 8;
  trazos.push({ t: "caja", x: M, y, w: UTIL, h: altoCaja, relleno: "fondo", borde: "linea", radio: 10 });
  filas.forEach((cs, i) => {
    let x = M + PAD;
    const arriba = y + PAD + i * ALTO_FILA;
    for (const c of cs) {
      const ancho = col * (c.ancho ?? 1) - 10;
      texto(x, arriba + 9, c.etiqueta.toUpperCase(), 7.5, "gris", true);
      texto(x, arriba + 27, recortar(c.valor || "—", ancho, 12.5, false, medir), 12.5, "negro");
      x += col * (c.ancho ?? 1);
    }
  });
  y += altoCaja + 26;

  // Fotos de los documentos, de a dos por fila, del tamaño que entre en la hoja
  const conFoto = f.fotos.map((foto, i) => ({ ...foto, i, medida: fotos[i] })).filter((x) => x.medida);
  if (conFoto.length) {
    texto(M, y, "DOCUMENTOS", 8, "gris", true);
    y += 14;
    const SEP = 16;
    const TITULO = 16;
    const anchoFoto = (UTIL - SEP) / 2;
    const filasFotos = Math.ceil(conFoto.length / 2);
    const disponible = HOJA.alto - M - 18 - y;
    const altoFoto = Math.min(210, (disponible - filasFotos * TITULO - (filasFotos - 1) * SEP) / filasFotos);
    conFoto.forEach((foto, n) => {
      const x = M + (n % 2) * (anchoFoto + SEP);
      const arriba = y + Math.floor(n / 2) * (TITULO + altoFoto + SEP);
      texto(x, arriba + 9, foto.titulo, 9.5, "negro", true);
      const m = foto.medida!;
      const escala = Math.min(anchoFoto / m.w, altoFoto / m.h);
      const w = m.w * escala;
      const h = m.h * escala;
      trazos.push({ t: "imagen", cual: foto.i, x, y: arriba + TITULO, w, h });
      trazos.push({ t: "caja", x, y: arriba + TITULO, w, h, borde: "linea", radio: 6 });
    });
  }

  texto(M, HOJA.alto - M + 16, pie, 8, "suave");
  return trazos;
}

// ---------------------------------------------------------------------------
// Fotos
// ---------------------------------------------------------------------------
type FotoBajada = { bytes: Uint8Array; tipo: string; medida: Medida } | null;

/** Baja las fotos de un empleado (si alguna falla, la hoja sale sin ella). */
async function bajarFotos(f: DatosFicha): Promise<FotoBajada[]> {
  return Promise.all(
    f.fotos.map(async ({ url }) => {
      try {
        const r = await fetch(url);
        if (!r.ok) return null;
        const blob = await r.blob();
        const bitmap = await createImageBitmap(blob);
        const medida = { w: bitmap.width, h: bitmap.height };
        bitmap.close();
        return { bytes: new Uint8Array(await blob.arrayBuffer()), tipo: blob.type, medida };
      } catch {
        return null;
      }
    }),
  );
}

async function bajarLogo(): Promise<Uint8Array | null> {
  try {
    const r = await fetch(LOGO);
    return r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// PDF (A4, una hoja por empleado, texto seleccionable)
// ---------------------------------------------------------------------------
export async function pdfFichas(fichas: DatosFicha[]): Promise<Blob> {
  const [{ PDFDocument, StandardFonts, rgb }, { textoPdf }] = await Promise.all([import("pdf-lib"), import("@/lib/pdf/ficha")]);
  const aRgb = (hex: string) => rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255);

  const pdf = await PDFDocument.create();
  pdf.setTitle(fichas.length === 1 ? textoPdf(`Datos de ${fichas[0].nombre}`) : "Datos del personal");
  pdf.setAuthor("Pergamino TV");
  pdf.setCreator("Pergamino TV");
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold);
  const bytesLogo = await bajarLogo();
  const logo = bytesLogo ? await pdf.embedPng(bytesLogo).catch(() => null) : null;
  const medir: Medir = (t, tam, n) => (n ? negrita : normal).widthOfTextAtSize(textoPdf(t), tam);

  for (const [n, f] of fichas.entries()) {
    const bajadas = await bajarFotos(f);
    const imagenes = await Promise.all(
      bajadas.map((b) => (b ? (b.tipo.includes("png") ? pdf.embedPng(b.bytes) : pdf.embedJpg(b.bytes)).catch(() => null) : null)),
    );
    const medidas = imagenes.map((img, i) => (img ? bajadas[i]!.medida : null));
    const pie = fichas.length > 1 ? `Pergamino TV · hoja ${n + 1} de ${fichas.length}` : "Pergamino TV";
    const pagina = pdf.addPage([HOJA.ancho, HOJA.alto]);
    for (const t of armarHoja(f, medidas, logo ? { w: logo.width, h: logo.height } : null, medir, pie)) {
      if (t.t === "texto") {
        const fuente = t.negrita ? negrita : normal;
        const txt = textoPdf(t.texto);
        const x = t.derecha ? t.x - fuente.widthOfTextAtSize(txt, t.tam) : t.x;
        pagina.drawText(txt, { x, y: HOJA.alto - t.y, size: t.tam, font: fuente, color: aRgb(COLOR[t.color]) });
      } else if (t.t === "caja") {
        pagina.drawRectangle({
          x: t.x,
          y: HOJA.alto - t.y - t.h,
          width: t.w,
          height: t.h,
          color: t.relleno ? aRgb(COLOR[t.relleno]) : undefined,
          borderColor: t.borde ? aRgb(COLOR[t.borde]) : undefined,
          borderWidth: t.borde ? 0.8 : 0,
        });
      } else {
        const img = t.cual === "logo" ? logo : imagenes[t.cual];
        if (img) pagina.drawImage(img, { x: t.x, y: HOJA.alto - t.y - t.h, width: t.w, height: t.h });
      }
    }
  }
  const bytes = await pdf.save();
  return new Blob([bytes as BlobPart], { type: "application/pdf" });
}

// ---------------------------------------------------------------------------
// JPG (una imagen A4 por empleado, para mandar por WhatsApp)
// ---------------------------------------------------------------------------
const FUENTE = `-apple-system, "Segoe UI", Helvetica, Arial, sans-serif`;

function rectRedondeado(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radio = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + radio, y);
  c.arcTo(x + w, y, x + w, y + h, radio);
  c.arcTo(x + w, y + h, x, y + h, radio);
  c.arcTo(x, y + h, x, y, radio);
  c.arcTo(x, y, x + w, y, radio);
  c.closePath();
}

/** Una imagen por empleado, del tamaño de una hoja A4 a 150 ppp (1240 × 1754). */
export async function jpgFichas(fichas: DatosFicha[]): Promise<Blob[]> {
  const k = 1240 / HOJA.ancho;
  const bytesLogo = await bajarLogo();
  const logo = bytesLogo ? await createImageBitmap(new Blob([bytesLogo as BlobPart], { type: "image/png" })).catch(() => null) : null;
  const salida: Blob[] = [];

  for (const f of fichas) {
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.round(HOJA.ancho * k);
    lienzo.height = Math.round(HOJA.alto * k);
    const c = lienzo.getContext("2d");
    if (!c) throw new Error("El navegador no puede armar la imagen.");
    c.scale(k, k);
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, HOJA.ancho, HOJA.alto);
    const medir: Medir = (t, tam, n) => {
      c.font = `${n ? 700 : 400} ${tam}px ${FUENTE}`;
      return c.measureText(t).width;
    };

    const bajadas = await bajarFotos(f);
    const imagenes = await Promise.all(
      bajadas.map((b) => (b ? createImageBitmap(new Blob([b.bytes as BlobPart], { type: b.tipo || "image/jpeg" })).catch(() => null) : null)),
    );
    const medidas = imagenes.map((img) => (img ? { w: img.width, h: img.height } : null));
    for (const t of armarHoja(f, medidas, logo ? { w: logo.width, h: logo.height } : null, medir, "Pergamino TV")) {
      if (t.t === "texto") {
        c.font = `${t.negrita ? 700 : 400} ${t.tam}px ${FUENTE}`;
        c.fillStyle = COLOR[t.color];
        c.textAlign = t.derecha ? "right" : "left";
        c.fillText(t.texto, t.x, t.y);
      } else if (t.t === "caja") {
        rectRedondeado(c, t.x, t.y, t.w, t.h, t.radio);
        if (t.relleno) {
          c.fillStyle = COLOR[t.relleno];
          c.fill();
        }
        if (t.borde) {
          c.strokeStyle = COLOR[t.borde];
          c.lineWidth = 1;
          c.stroke();
        }
      } else {
        const img = t.cual === "logo" ? logo : imagenes[t.cual];
        if (!img) continue;
        c.save();
        rectRedondeado(c, t.x, t.y, t.w, t.h, t.cual === "logo" ? 0 : 6);
        c.clip();
        c.drawImage(img, t.x, t.y, t.w, t.h);
        c.restore();
      }
    }
    imagenes.forEach((img) => img?.close());
    salida.push(
      await new Promise<Blob>((resolve, reject) =>
        lienzo.toBlob((b) => (b ? resolve(b) : reject(new Error("No se pudo armar la imagen."))), "image/jpeg", 0.9),
      ),
    );
  }
  logo?.close();
  return salida;
}

/**
 * En el celular abre "Compartir" (WhatsApp, mail…) con todos los archivos; en
 * la compu los descarga.
 */
export async function entregarArchivos(archivos: { blob: Blob; nombre: string }[]): Promise<void> {
  const files = archivos.map((a) => new File([a.blob], a.nombre, { type: a.blob.type }));
  const celular = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  if (celular && typeof navigator.canShare === "function" && navigator.canShare({ files })) {
    try {
      await navigator.share({ files, title: archivos.length === 1 ? archivos[0].nombre : "Datos del personal" });
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      // Si no se pudo compartir, se descargan.
    }
  }
  for (const [i, a] of archivos.entries()) {
    if (i > 0) await new Promise((r) => setTimeout(r, 400));
    const url = URL.createObjectURL(a.blob);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = a.nombre;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
}
