/** Para el `accept` de los campos de foto: incluye las fotos de iPhone (HEIC). */
export const ACEPTA_FOTOS = "image/*,.heic,.heif";

/**
 * Achica una foto en el navegador antes de subirla: JPEG con el lado mayor
 * de hasta `max` píxeles (1568 es lo que aprovecha Claude para leer). Una
 * foto de celular de 3–5 MB queda en unos 200–500 KB y sube rápido.
 */
export async function achicarFoto(archivo: File, max = 1568, calidad = 0.85): Promise<Blob> {
  const fuente = await abrirImagen(archivo);
  const ancho = "naturalWidth" in fuente ? fuente.naturalWidth : fuente.width;
  const alto = "naturalHeight" in fuente ? fuente.naturalHeight : fuente.height;
  const escala = Math.min(1, max / Math.max(ancho, alto));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.round(ancho * escala);
  lienzo.height = Math.round(alto * escala);
  const ctx = lienzo.getContext("2d");
  if (!ctx) throw new Error("No se pudo procesar la foto.");
  ctx.fillStyle = "#fff"; // las PNG con transparencia quedan sobre blanco
  ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  ctx.drawImage(fuente, 0, 0, lienzo.width, lienzo.height);
  if ("close" in fuente) fuente.close();
  return new Promise((resolver, rechazar) =>
    lienzo.toBlob((b) => (b ? resolver(b) : rechazar(new Error("No se pudo procesar la foto."))), "image/jpeg", calidad),
  );
}

const pareceHeic = (f: File) => /image\/hei[cf]/i.test(f.type) || /\.(heic|heif)$/i.test(f.name);

/**
 * Fotos de iPhone (HEIC): Safari las abre solo, pero Chrome, Edge y Windows
 * no. Para esos casos se carga un conversor (unos 3 MB) recién la primera vez
 * que hace falta.
 */
async function abrirHeic(archivo: File): Promise<ImageBitmap> {
  const { heicTo } = await import("heic-to");
  try {
    return await heicTo({ blob: archivo, type: "bitmap" });
  } catch {
    throw new Error("No se pudo abrir la foto del iPhone. Probá exportarla como JPG.");
  }
}

/** Abre una foto (también las HEIC del iPhone) respetando la orientación con que se sacó. */
export async function abrirImagen(archivo: File): Promise<ImageBitmap | HTMLImageElement> {
  try {
    // Respeta la orientación con que la sacó el celular.
    return await createImageBitmap(archivo, { imageOrientation: "from-image" });
  } catch {
    if (pareceHeic(archivo)) return abrirHeic(archivo);
  }
  const url = URL.createObjectURL(archivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } catch {
    // Puede ser una foto de iPhone con otro nombre o sin tipo.
    const { isHeic } = await import("heic-to");
    if (await isHeic(archivo).catch(() => false)) return abrirHeic(archivo);
    throw new Error("No se pudo abrir esa imagen. Probá con una foto JPG, PNG o de iPhone.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Foto de un equipo: la grande y una miniatura de 400 px para las listas. */
export async function fotoConMiniatura(archivo: File): Promise<{ foto: Blob; miniatura: Blob }> {
  const foto = await achicarFoto(archivo);
  const miniatura = await achicarFoto(new File([foto], "foto.jpg", { type: "image/jpeg" }), 400, 0.8);
  return { foto, miniatura };
}

/** Las multas también se cargan en PDF. */
export const ACEPTA_FOTOS_Y_PDF = `${ACEPTA_FOTOS},application/pdf,.pdf`;
export const esPdf = (f: File) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);
