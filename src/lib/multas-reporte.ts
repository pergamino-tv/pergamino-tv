/**
 * Reporte de multas de un responsable (o de las que no tienen a nadie):
 * los totales, el detalle de cada multa y la versión en Excel.
 * El PDF está en lib/pdf/multas.ts.
 */
import ExcelJS from "exceljs";
import * as XLSX from "xlsx";
import { formatearFechaSola } from "@/lib/formato";
import { filtrarPorBusqueda, filtrarPorJurisdiccion, filtrarPorResponsable, JURISDICCIONES, NOMBRE_ESTADO_MULTA, NOMBRE_JURISDICCION, nombresResponsables, SIN_RESPONSABLE, type EstadoMulta } from "@/lib/multas";
import type { JurisdiccionMulta, Multa } from "@/lib/tipos";

export type ConsultaReporteMultas = {
  /** Id de un empleado o SIN_RESPONSABLE. */
  responsable: string;
  jurisdiccion?: JurisdiccionMulta;
  estado?: EstadoMulta;
  acta?: string;
  fecha?: string;
};

export type FilaReporteMulta = {
  id: string;
  fecha: string;
  hora: string | null;
  movil: string;
  /** La patente del móvil cargado ("078"); null si la multa no tiene móvil. */
  patente: string | null;
  dominio: string | null;
  acta: string | null;
  jurisdiccion: JurisdiccionMulta;
  organismo: string | null;
  lugar: string | null;
  infraccion: string | null;
  monto: number | null;
  vencimiento: string | null;
  estado: EstadoMulta;
  /** Los otros responsables de la misma multa (el monto es el de la multa entera). */
  compartidaCon: string | null;
  notas: string | null;
};

export type ReporteMultas = {
  nombre: string;
  /** "Solo pendientes · Acta 123", o "" si no hay filtros. */
  filtros: string;
  filas: FilaReporteMulta[];
  cantidad: number;
  /** Suma de todas menos las anuladas. */
  total: number;
  /** Pendientes y en descargo. */
  aPagar: number;
  pagado: number;
  descontado: number;
  anuladas: number;
  compartidas: number;
};

const abierta = (e: EstadoMulta) => e === "pendiente" || e === "en_descargo";
const suma = (filas: FilaReporteMulta[], cuales: (f: FilaReporteMulta) => boolean) =>
  filas.filter(cuales).reduce((s, f) => s + (f.monto ?? 0), 0);

/** Las multas del responsable (con los mismos filtros que la lista), de la más vieja a la más nueva. */
export function armarReporteMultas(multas: Multa[], c: ConsultaReporteMultas): ReporteMultas {
  const sinNadie = c.responsable === SIN_RESPONSABLE;
  const nombre = sinNadie
    ? "Sin responsable asignado"
    : (multas.flatMap((m) => m.responsables).find((r) => r.id === c.responsable)?.nombre ?? "Responsable");
  const elegidas = filtrarPorResponsable(filtrarPorBusqueda(filtrarPorJurisdiccion(multas, c.jurisdiccion), { acta: c.acta, fecha: c.fecha }), c.responsable).filter(
    (m) => !c.estado || m.estado === c.estado,
  );
  const filas: FilaReporteMulta[] = elegidas
    .map((m) => {
      const otros = m.responsables.filter((r) => r.id !== c.responsable);
      return {
        id: m.id,
        fecha: m.fecha,
        hora: m.hora,
        movil: m.ubicacion?.codigo ?? m.dominio ?? "Sin móvil",
        patente: m.ubicacion?.patente ?? null,
        dominio: m.dominio ?? m.ubicacion?.patente ?? null,
        acta: m.numero_acta,
        jurisdiccion: m.jurisdiccion,
        organismo: m.organismo,
        lugar: m.lugar,
        infraccion: m.infraccion,
        monto: m.monto,
        vencimiento: m.vencimiento,
        estado: m.estado,
        compartidaCon: !sinNadie && otros.length ? nombresResponsables(otros) : null,
        notas: m.notas?.trim() || null,
      };
    })
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.hora ?? "").localeCompare(b.hora ?? ""));

  const filtros = [
    c.jurisdiccion && `De: ${NOMBRE_JURISDICCION[c.jurisdiccion]}`,
    c.estado && `Solo: ${NOMBRE_ESTADO_MULTA[c.estado].toLowerCase()}`,
    c.acta && `Acta: ${c.acta}`,
    c.fecha && `Fecha: ${formatearFechaSola(c.fecha)}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return {
    nombre,
    filtros,
    filas,
    cantidad: filas.length,
    total: suma(filas, (f) => f.estado !== "anulada"),
    aPagar: suma(filas, (f) => abierta(f.estado)),
    pagado: suma(filas, (f) => f.estado === "pagada"),
    descontado: suma(filas, (f) => f.estado === "descontada"),
    anuladas: filas.filter((f) => f.estado === "anulada").length,
    compartidas: filas.filter((f) => f.compartidaCon).length,
  };
}

/** "multas-juan-perez" para el nombre del archivo. */
export function nombreArchivoMultas(nombre: string): string {
  const base = nombre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `multas-${base || "responsable"}`;
}

/** Excel guarda la fecha como fecha (número de serie, sin pasar por Date para no correrse de día). */
const fechaExcel = (dia: string | null) => {
  if (!dia) return null;
  const [a, m, d] = dia.split("-").map(Number);
  return (Date.UTC(a, m - 1, d) - Date.UTC(1899, 11, 30)) / 86_400_000;
};

export function armarReporteMultasExcel(r: ReporteMultas, generado: string): Uint8Array {
  const resumen: (string | number | null)[][] = [
    ["Reporte de multas", r.nombre],
    ...(r.filtros ? [["Filtros", r.filtros]] : []),
    ["Generado", generado],
    [],
    ["Multas", r.cantidad],
    ["Total (sin anuladas)", r.total],
    ["A pagar (pendientes y en descargo)", r.aPagar],
    ...JURISDICCIONES.map((j) => [`A pagar de ${NOMBRE_JURISDICCION[j]}`, suma(r.filas, (f) => f.jurisdiccion === j && abierta(f.estado))]),
    ["Pagado", r.pagado],
    ["Descontado al empleado", r.descontado],
    ...(r.anuladas ? [["Anuladas", r.anuladas]] : []),
    ...(r.compartidas ? [["Nota", "En las multas compartidas el monto es el de la multa entera."]] : []),
  ];
  const hojaResumen = XLSX.utils.aoa_to_sheet(resumen);
  hojaResumen["!cols"] = [{ wch: 36 }, { wch: 40 }];

  const columnas = ["Fecha", "Hora", "Móvil", "Dominio", "N° de acta", "Infracción", "Lugar", "Organismo", "Monto", "Estado", "Vence", "Compartida con", "Notas", "De dónde es"];
  const filas = r.filas.map((f) => [
    fechaExcel(f.fecha),
    f.hora,
    f.movil,
    f.dominio,
    f.acta,
    f.infraccion,
    f.lugar,
    f.organismo,
    f.monto,
    NOMBRE_ESTADO_MULTA[f.estado],
    fechaExcel(f.vencimiento),
    f.compartidaCon,
    f.notas,
    NOMBRE_JURISDICCION[f.jurisdiccion],
  ]);
  const hoja = XLSX.utils.aoa_to_sheet([columnas, ...filas]);
  for (let i = 1; i <= filas.length; i++) {
    for (const [col, z] of [[0, "dd/mm/yyyy"], [10, "dd/mm/yyyy"], [8, '"$"#,##0.00']] as const) {
      const celda = hoja[XLSX.utils.encode_cell({ r: i, c: col })];
      if (celda && typeof celda.v === "number") celda.z = z;
    }
  }
  hoja["!cols"] = [12, 7, 10, 11, 16, 40, 34, 26, 12, 20, 12, 22, 40, 13].map((wch) => ({ wch }));
  hoja["!autofilter"] = { ref: `A1:N${filas.length + 1}` };

  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hojaResumen, "Resumen");
  XLSX.utils.book_append_sheet(libro, hoja, "Multas");
  return new Uint8Array(XLSX.write(libro, { type: "array", bookType: "xlsx" }) as ArrayBuffer);
}

/** "Auto 01 - 419": el móvil y los últimos 3 números de la patente (o el móvil solo, si no tiene). */
export function movilConPatente(f: Pick<FilaReporteMulta, "movil" | "patente">): string {
  const numeros = (f.patente ?? "").replace(/\D/g, "").slice(-3);
  return numeros ? `${f.movil} - ${numeros}` : f.movil;
}

/**
 * Planilla para completar a mano quién fue el responsable de cada multa:
 * MULTA (el móvil y, abajo, la fecha y la hora) y RESPONSABLE (vacía).
 * De la multa más nueva a la más vieja, como la lista. Va con exceljs
 * porque necesita formato (títulos, alto de filas, bordes), que la otra
 * librería no escribe.
 */
/** La última columna de una hoja de Excel (XFD). */
const ULTIMA_COLUMNA = 16_384;

export async function armarPlanillaResponsablesExcel(r: ReporteMultas): Promise<Uint8Array> {
  const filas = [...r.filas].sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.hora ?? "").localeCompare(a.hora ?? ""));

  // Solo hace falta aclarar de dónde es cada una si hay de las dos.
  const mezcladas = new Set(filas.map((f) => f.jurisdiccion)).size > 1;

  const libro = new ExcelJS.Workbook();
  libro.creator = "Pergamino TV";
  const hoja = libro.addWorksheet("Multas sin responsable", {
    views: [{ state: "frozen", ySplit: 1 }],
    pageSetup: { paperSize: 9, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: "1:1" },
  });
  hoja.columns = [{ width: 38 }, { width: 48 }];
  // Se ocultan todas las columnas vacías de al lado (C en adelante) para que se vean solo las dos.
  // (Con ancho fijo exceljs las escribe como un solo rango C:XFD y no una por una.)
  for (let n = 3; n <= ULTIMA_COLUMNA; n++) Object.assign(hoja.getColumn(n), { width: 9, hidden: true });

  const borde = { style: "thin" as const, color: { argb: "FFD4D4D8" } };
  const bordes = { top: borde, left: borde, bottom: borde, right: borde };

  const titulos = hoja.addRow(["MULTA", "RESPONSABLE"]);
  titulos.height = 28;
  titulos.eachCell((c) => {
    c.font = { name: "Arial", size: 13, bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF27272A" } };
    c.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    c.border = bordes;
  });

  for (const f of filas) {
    const cuando = `${formatearFechaSola(f.fecha)}${f.hora ? ` ${f.hora}` : ""}${mezcladas ? ` · ${NOMBRE_JURISDICCION[f.jurisdiccion]}` : ""}`;
    const fila = hoja.addRow([
      {
        richText: [
          { text: movilConPatente(f), font: { name: "Arial", size: 13, bold: true, color: { argb: "FF18181B" } } },
          { text: `\n${cuando}`, font: { name: "Arial", size: 12, color: { argb: "FF71717A" } } },
        ],
      },
      "",
    ]);
    fila.height = 36;
    const [multa, responsable] = [fila.getCell(1), fila.getCell(2)];
    multa.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF4F4F5" } };
    multa.alignment = { vertical: "middle", wrapText: true, indent: 1 };
    responsable.font = { name: "Arial", size: 13 };
    responsable.alignment = { vertical: "middle", indent: 1 };
    multa.border = bordes;
    responsable.border = bordes;
  }

  return new Uint8Array(await libro.xlsx.writeBuffer());
}
