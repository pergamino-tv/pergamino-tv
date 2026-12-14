// Fechas y horas como se escriben en Argentina: DÍA/MES/AÑO y 24 horas.
// La app guarda las fechas como "AAAA-MM-DD" y las horas como "HH:MM"; estas
// funciones traducen entre lo que se ve en pantalla y lo que se guarda.
// Sirven en el navegador y en el servidor.

const pad = (n: number) => String(n).padStart(2, "0");

export const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** "2026-12-01" → "01/12/2026" ("" si no hay fecha). */
export function isoATexto(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

/** "2026-12-01" → "01/12". */
export function diaMes(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

/**
 * Lo escrito → "AAAA-MM-DD". Acepta "01/12/2026", "1/12/26", "1-12-2026",
 * "1.12.2026" y "01122026". null si no es una fecha que exista.
 */
export function textoAIso(texto: string): string | null {
  const t = texto.trim();
  const m =
    /^(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4}|\d{2})$/.exec(t) ?? /^(\d{2})(\d{2})(\d{4})$/.exec(t);
  if (!m) return null;
  const dia = Number(m[1]);
  const mes = Number(m[2]);
  const anio = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  if (anio < 1900 || anio > 2100) return null;
  const d = new Date(Date.UTC(anio, mes - 1, dia));
  if (d.getUTCFullYear() !== anio || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return null;
  return `${anio}-${pad(mes)}-${pad(dia)}`;
}

/**
 * Mientras se escribe una fecha: deja solo números y pone las barras solo
 * ("01122026" → "01/12/2026"; "4" → "04/", porque ningún día empieza con 4).
 * Al borrar no agrega nada, así se puede borrar la barra.
 */
export function enmascararFecha(nuevo: string, anterior: string): string {
  if (nuevo.length < anterior.length) return nuevo.replace(/[^\d/]/g, "");
  const crudo = nuevo.replace(/[-.\s]/g, "/").replace(/[^\d/]/g, "");
  let dia = "";
  let mes = "";
  let anio = "";
  let etapa = 0;
  for (const c of crudo) {
    if (etapa === 0) {
      if (c === "/") {
        if (dia) [dia, etapa] = [dia.padStart(2, "0"), 1];
        continue;
      }
      dia = dia === "" && Number(c) > 3 ? `0${c}` : dia + c;
      if (dia.length === 2) etapa = 1;
    } else if (etapa === 1) {
      if (c === "/") {
        if (mes) [mes, etapa] = [mes.padStart(2, "0"), 2];
        continue;
      }
      mes = mes === "" && Number(c) > 1 ? `0${c}` : mes + c;
      if (mes.length === 2) etapa = 2;
    } else if (c !== "/" && anio.length < 4) {
      anio += c;
    }
  }
  return etapa === 0 ? dia : etapa === 1 ? `${dia}/${mes}` : `${dia}/${mes}/${anio}`;
}

/** Lo mismo para la hora: "0630" → "06:30"; "7" → "07:". */
export function enmascararHora(nuevo: string, anterior: string): string {
  if (nuevo.length < anterior.length) return nuevo.replace(/[^\d:]/g, "");
  const crudo = nuevo.replace(/[.,h\s]/gi, ":").replace(/[^\d:]/g, "");
  let hora = "";
  let minutos = "";
  let etapa = 0;
  for (const c of crudo) {
    if (etapa === 0) {
      if (c === ":") {
        if (hora) [hora, etapa] = [hora.padStart(2, "0"), 1];
        continue;
      }
      hora = hora === "" && Number(c) > 2 ? `0${c}` : hora + c;
      if (hora.length === 2) etapa = 1;
    } else if (c !== ":" && minutos.length < 2) {
      minutos += c;
    }
  }
  return etapa === 0 ? hora : `${hora}:${minutos}`;
}

/** "2026-12" → "Diciembre 2026". */
export function nombreDelMes(mes: string): string {
  const nombre = MESES[Number(mes.slice(5, 7)) - 1] ?? "";
  return `${nombre.charAt(0).toUpperCase()}${nombre.slice(1)} ${mes.slice(0, 4)}`;
}

/** El mes anterior (-1) o el siguiente (+1): "2026-12" → "2027-01". */
export function mesVecino(mes: string, delta: number): string {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

/**
 * Las semanas del mes para el calendario, de lunes a domingo: cada casilla es
 * "AAAA-MM-DD" o null (días que caen en otro mes).
 */
export function semanasDelMes(mes: string): (string | null)[][] {
  const [a, m] = mes.split("-").map(Number);
  const cantidad = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const huecos = (new Date(Date.UTC(a, m - 1, 1)).getUTCDay() + 6) % 7; // lunes = 0
  const casillas: (string | null)[] = [
    ...Array<null>(huecos).fill(null),
    ...Array.from({ length: cantidad }, (_, i) => `${mes}-${pad(i + 1)}`),
  ];
  while (casillas.length % 7) casillas.push(null);
  return Array.from({ length: casillas.length / 7 }, (_, i) => casillas.slice(i * 7, i * 7 + 7));
}
