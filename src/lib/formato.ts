import { diaMes, isoATexto } from "@/lib/fechas";

const ZONA = "America/Argentina/Buenos_Aires";

const hora = new Intl.DateTimeFormat("es-AR", { timeZone: ZONA, hour: "2-digit", minute: "2-digit", hour12: false });

/** "14/12/2026" (día en Argentina). */
export function formatearFecha(iso: string | null | undefined): string {
  if (!iso) return "";
  return isoATexto(claveDia.format(new Date(iso)));
}

export function plural(n: number, singular: string, pluralTexto = `${singular}s`): string {
  return `${n.toLocaleString("es-AR")} ${n === 1 ? singular : pluralTexto}`;
}

/** Orden natural de SKU: BAT-2 antes que BAT-10. */
export function compararSku(a: string, b: string): number {
  return a.localeCompare(b, "es", { numeric: true });
}

const MS_DIA = 86_400_000;
const claveDia = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit" });
const diaLargo = new Intl.DateTimeFormat("es-AR", { timeZone: ZONA, weekday: "long", day: "numeric", month: "long" });

// Las funciones que dependen de "hoy" reciben la hora (`ahora`, en ms) como
// dato: la página la toma una sola vez con `ahora()` de "@/lib/reloj", así
// el contenido puede precargarse y abrir al instante.

/** Días de calendario (en Argentina) entre la fecha y hoy. */
function diasAtras(iso: string, ahora: number): number {
  const aUtc = (d: Date) => Date.parse(`${claveDia.format(d)}T00:00:00Z`);
  return Math.round((aUtc(new Date(ahora)) - aUtc(new Date(iso))) / MS_DIA);
}

/** "Hoy", "Ayer" o "03/12" (con año si es de otro año). */
export function formatearDia(iso: string | null | undefined, ahora: number): string {
  if (!iso) return "";
  const dias = diasAtras(iso, ahora);
  if (dias === 0) return "Hoy";
  if (dias === 1) return "Ayer";
  // Armado a mano: el formato de Intl para es-AR ignora "2-digit" y da "1/12".
  const dia = claveDia.format(new Date(iso));
  return dia.slice(0, 4) === hoyISO(ahora).slice(0, 4) ? diaMes(dia) : isoATexto(dia);
}

/** "Hoy 18:40", "Ayer 09:30", "13/12 18:40". */
export function formatearCuando(iso: string | null | undefined, ahora: number, separador = " "): string {
  if (!iso) return "";
  return `${formatearDia(iso, ahora)}${separador}${hora.format(new Date(iso))}`;
}

/** "Lunes 14 de diciembre" */
export function fechaDeHoy(ahora: number): string {
  const texto = diaLargo.format(new Date(ahora)).replace(",", "");
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** "Cámara Sony PXW-Z190", o solo la categoría si no hay marca ni modelo. */
export function nombreEquipo(categoria: string | null | undefined, marca?: string | null, modelo?: string | null): string {
  const marcaModelo = [marca, modelo].filter(Boolean).join(" ");
  // "Starlink" + "Starlink Standard" → "Starlink Standard"
  if (categoria && marcaModelo.toLowerCase().startsWith(categoria.toLowerCase())) return marcaModelo;
  return [categoria, marcaModelo].filter(Boolean).join(" ") || "Equipo";
}

/** "CAM-02", "CAM-02 y MON-02", "CAM-02, MON-02 y 3 más" */
export function resumirSkus(skus: string[]): string {
  if (skus.length <= 2) return skus.join(" y ");
  return `${skus.slice(0, 2).join(", ")} y ${skus.length - 2} más`;
}

/** Hoy en Argentina, "AAAA-MM-DD". */
export function hoyISO(ahora: number): string {
  return claveDia.format(new Date(ahora));
}

/** "2027-01-05" → "05/01/2027" (fechas sin hora, sin correrse por la zona horaria). */
export function formatearFechaSola(fecha: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(fecha ?? "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

/** 86400 → "$86.400"; null → "—". */
/** "$527.886", "$1.234,50" (con centavos, siempre los dos dígitos). */
export function formatearPesos(n: number | null | undefined): string {
  if (n == null) return "—";
  const centavos = Math.round(n * 100) % 100 !== 0;
  return `$${n.toLocaleString("es-AR", centavos ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 0 })}`;
}

/** "30123456" → "30.123.456" */
export function formatearDni(dni: string | null | undefined): string {
  return dni ? dni.replace(/\B(?=(\d{3})+(?!\d))/g, ".") : "";
}

const horaArgentina = new Intl.DateTimeFormat("en-US", { timeZone: ZONA, hour: "numeric", hourCycle: "h23" });

/** "Buenos días" (5 a 12), "Buenas tardes" (12 a 20) o "Buenas noches", según la hora de Argentina. */
export function saludo(ahora: number | Date): string {
  const h = Number(horaArgentina.format(new Date(ahora)));
  return h >= 5 && h < 12 ? "Buenos días" : h >= 12 && h < 20 ? "Buenas tardes" : "Buenas noches";
}

/** "14/12/2026 09:05" (hora de Argentina). */
export function fechaYHora(iso: string | number | null | undefined): string {
  if (iso === null || iso === undefined || iso === "") return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${isoATexto(claveDia.format(d))} ${hora.format(d)}`;
}
