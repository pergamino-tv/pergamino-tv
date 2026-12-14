/**
 * Un id al azar con forma de UUID v4 ("3f0c…-…"). `crypto.randomUUID()` solo
 * existe en páginas seguras (https o localhost): desde el celular, con la app
 * abierta por http y la IP de la compu, no está y la carga de fotos se cortaba
 * sin aviso. `crypto.getRandomValues()` sí está siempre.
 */
export function idAlAzar(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; // versión 4
  b[8] = (b[8] & 0x3f) | 0x80; // variante
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
