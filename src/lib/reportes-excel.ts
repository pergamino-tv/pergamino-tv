/**
 * Reporte de km en Excel (resumen, por día y viajes) y en CSV (los viajes).
 * Los viajes llevan las mismas columnas que el PDF.
 */
import * as XLSX from "xlsx";
import { horario, type Reporte } from "@/lib/reportes";

/**
 * Excel guarda la fecha como fecha (se puede ordenar y filtrar). Va como
 * número de serie de Excel (días desde el 30/12/1899), sin pasar por Date,
 * para que no se corra un día por la zona horaria del servidor.
 */
const fechaExcel = (dia: string) => {
  const [a, m, d] = dia.split("-").map(Number);
  return (Date.UTC(a, m - 1, d) - Date.UTC(1899, 11, 30)) / 86_400_000;
};

/** Le pone formato a una columna de números (fechas, horas). */
function formatoColumna(hoja: XLSX.WorkSheet, columna: number, filas: number, formato: string) {
  for (let i = 1; i <= filas; i++) {
    const celda = hoja[XLSX.utils.encode_cell({ r: i, c: columna })];
    if (celda && typeof celda.v === "number") celda.z = formato;
  }
}

export type DatosReporteExcel = {
  reporte: Reporte;
  titulo: string;
  filtros: string;
  generado: string;
  kmCubiertos: number;
  resumen: string | null;
};

export function armarReporteExcel(d: DatosReporteExcel): Uint8Array {
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hojaResumen(d.reporte, d.titulo, d.filtros, d.generado, d.kmCubiertos, d.resumen), "Resumen");
  XLSX.utils.book_append_sheet(libro, hojaDias(d.reporte), "Por día");
  XLSX.utils.book_append_sheet(libro, hojaViajes(d.reporte), "Viajes");
  return new Uint8Array(XLSX.write(libro, { type: "array", bookType: "xlsx" }) as ArrayBuffer);
}

/** Los viajes en CSV, con ";" y BOM para que Excel en castellano lo abra bien. */
export function armarReporteCsv(r: Reporte): Uint8Array {
  const csv = XLSX.utils.sheet_to_csv(hojaViajes(r), { FS: ";", RS: "\r\n" });
  return new TextEncoder().encode(`\ufeff${csv}`);
}

function hojaResumen(r: Reporte, titulo: string, filtros: string, generado: string, cubiertos: number, resumen: string | null) {
  const filas: (string | number | null)[][] = [
    ["Reporte de kilómetros", titulo],
    ["Filtros", filtros || "Todos los móviles"],
    ...(r.soloCamarografo ? [["Nota", `Se cuentan solo los turnos de ${r.soloCamarografo}`]] : []),
    ["Generado", generado],
    [],
    ["Km totales", r.km],
    [`Km excedidos (más de ${cubiertos})`, r.exceso],
    ["Días trabajados", r.dias],
    ["Promedio por día trabajado", r.promedioDiario],
    ["Planillas", r.planillas],
    ...(r.importe != null ? [["Importe del exceso", r.importe]] : []),
  ];
  if (resumen?.trim()) filas.push([], ["Resumen"], ...resumen.trim().split(/\n+/).map((l) => [l.trim()]));
  const conImporte = r.importe != null;
  filas.push([], ["POR MÓVIL"], ["Móvil", "Patente", "Planillas", "Días", "Km", "Km excedidos", ...(conImporte ? ["Importe exceso"] : [])]);
  for (const m of r.porMovil) filas.push([m.codigo, m.patente, m.planillas, m.dias, m.km, m.exceso, ...(conImporte ? [m.importe] : [])]);
  filas.push([], ["POR CAMARÓGRAFO"], ["Camarógrafo", "Turnos", "Km", "Horas", "Horas adicionales (más de 8 h por día)"]);
  const enHoras = (minutos: number) => Math.round((minutos / 60) * 100) / 100;
  for (const x of r.porCamarografo) filas.push([x.nombre, x.turnos, x.km, enHoras(x.minutos), enHoras(x.extra)]);
  const hoja = XLSX.utils.aoa_to_sheet(filas);
  hoja["!cols"] = [30, 22, 12, 10, 12, 14, 16].map((wch) => ({ wch }));
  return hoja;
}

function hojaDias(r: Reporte) {
  const filas = r.porDia.map((d) => [fechaExcel(d.fecha), d.moviles, d.planillas, d.km, d.exceso]);
  const hoja = XLSX.utils.aoa_to_sheet([["Fecha", "Móviles", "Planillas", "Km", "Km excedidos"], ...filas]);
  formatoColumna(hoja, 0, filas.length, "dd/mm/yyyy");
  hoja["!cols"] = [12, 10, 10, 12, 14].map((wch) => ({ wch }));
  hoja["!autofilter"] = { ref: `A1:E${filas.length + 1}` };
  return hoja;
}

/** Minutos como hora de Excel (fracción del día), para mostrarla como 5:30 y poder sumarla. */
const horaExcel = (minutos: number | null) => (minutos == null ? null : minutos / (24 * 60));

/** Los viajes con las mismas columnas que el PDF: cada día, por número de mochila. */
function hojaViajes(r: Reporte) {
  const columnas = ["Fecha", "Móvil", "Mochila", "Horario", "Horas adicionales", "Km inicial", "Km final", "Km totales", "Km exceso", "Camarógrafo", "Destinos"];
  const filas = r.viajes.map((v) => [
    fechaExcel(v.fecha),
    v.movil,
    v.mochila == null ? null : Number(v.mochila),
    horario(v.hora_entrada, v.hora_salida) || null,
    horaExcel(v.extra),
    v.km_inicio,
    v.km_fin,
    v.km_total,
    v.km_exceso,
    v.camarografo,
    v.destinos.join(" / "),
  ]);
  const hoja = XLSX.utils.aoa_to_sheet([columnas, ...filas]);
  formatoColumna(hoja, 0, filas.length, "dd/mm/yyyy");
  // Horas adicionales como horas:minutos (se pueden sumar).
  formatoColumna(hoja, 4, filas.length, "[h]:mm");
  hoja["!cols"] = [12, 10, 9, 15, 17, 11, 11, 11, 11, 26, 60].map((wch) => ({ wch }));
  hoja["!autofilter"] = { ref: `A1:K${filas.length + 1}` };
  return hoja;
}
