import * as XLSX from "xlsx";
import { requerirAdmin } from "@/lib/auth";
import { buscarPlanillas, nombresEmpleados } from "@/lib/datos";
import { armarNomina, enHoras, leerConsultaFacturacion, tituloVista, type DiaNomina, type EmpleadoNomina, type TurnoNomina } from "@/lib/facturacion";
import { fechaYHora, hoyISO } from "@/lib/formato";
import { NOMBRE_BLOQUE } from "@/lib/planillas";

export const maxDuration = 60;

/** Excel guarda la fecha como fecha: medianoche local, para que no se corra un día. */
const fechaExcel = (dia: string) => {
  const [a, m, d] = dia.split("-").map(Number);
  return new Date(a, m - 1, d);
};

/** Horas de cada empleado para la nómina: Excel (resumen, por día y turnos) o CSV (por día). */
export async function GET(pedido: Request) {
  await requerirAdmin();
  const sp = new URL(pedido.url).searchParams;
  const formato = sp.get("formato") === "csv" ? "csv" : "xlsx";
  const c = leerConsultaFacturacion(sp, hoyISO(Date.now()));
  const [{ planillas, faltaTabla }, empleados] = await Promise.all([buscarPlanillas({ desde: c.rango.desde, hasta: c.rango.hasta }), nombresEmpleados()]);
  if (faltaTabla) return new Response("Falta correr la migración de planillas en Supabase.", { status: 409 });

  const n = armarNomina(planillas, empleados);
  const filas = c.empleado ? n.empleados.filter((e) => e.clave === c.empleado) : n.empleados;
  const sinHorario = c.empleado ? n.sinHorario.filter((t) => t.clave === c.empleado) : [...n.sinHorario, ...n.sinCamarografo];
  const titulo = tituloVista(c.vista, c.rango);
  const nombre = `facturacion-${c.rango.desde}-al-${c.rango.hasta}${c.empleado && filas[0] ? `-${filas[0].nombre.normalize("NFD").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase()}` : ""}`;

  const dias = diasDe(filas);
  if (formato === "csv") {
    // Con ";", coma decimal y BOM para que Excel en castellano lo abra bien.
    const celda = (v: string | number) => (typeof v === "number" ? String(v).replace(".", ",") : /[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    const lineas = [COLUMNAS_POR_DIA, ...dias.map((d) => [`${d.fecha.slice(8, 10)}/${d.fecha.slice(5, 7)}/${d.fecha.slice(0, 4)}`, ...valoresDia(d)])];
    const csv = lineas.map((l) => l.map(celda).join(";")).join("\r\n");
    return archivo(new TextEncoder().encode(`\uFEFF${csv}\r\n`), "text/csv; charset=utf-8", `${nombre}.csv`);
  }

  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hojaResumen(filas, titulo, fechaYHora(Date.now())), "Resumen");
  XLSX.utils.book_append_sheet(libro, hojaPorDia(dias), "Por día");
  XLSX.utils.book_append_sheet(libro, hojaTurnos(filas.flatMap((e) => e.dias.flatMap((d) => d.turnos.map((t) => ({ ...t, empleado: e.nombre }))))), "Turnos");
  if (sinHorario.length) XLSX.utils.book_append_sheet(libro, hojaSinContar(sinHorario), "Sin contar");
  const bytes: Uint8Array = XLSX.write(libro, { type: "array", bookType: "xlsx" });
  return archivo(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", `${nombre}.xlsx`);
}

function archivo(bytes: Uint8Array, tipo: string, nombre: string) {
  return new Response(bytes as BodyInit, {
    headers: { "Content-Type": tipo, "Content-Disposition": `attachment; filename="${nombre}"`, "Cache-Control": "private, no-store" },
  });
}

function hojaResumen(filas: EmpleadoNomina[], titulo: string, generado: string) {
  const suma = (f: (e: EmpleadoNomina) => number) => filas.reduce((s, e) => s + f(e), 0);
  const datos: (string | number | null)[][] = [
    ["Facturación · horas trabajadas", titulo],
    ["Generado", generado],
    ["Jornada", "8 h por día (sumando los turnos del día); lo que pasa es hora extra"],
    ["Horas", "En decimales: 7,5 = 7 h 30 min"],
    [],
    ["Empleado", "Días trabajados", "Turnos", "Horas", "Horas normales", "Horas extra", "Días con horas extra", "Vinculado a la lista de empleados"],
    ...filas.map((e) => [e.nombre, e.dias.length, e.turnos, enHoras(e.minutos), enHoras(e.normales), enHoras(e.extra), e.diasConExtra, e.empleado_id ? "Sí" : "No"]),
    [],
    [
      "Total",
      suma((e) => e.dias.length),
      suma((e) => e.turnos),
      enHoras(suma((e) => e.minutos)),
      enHoras(suma((e) => e.normales)),
      enHoras(suma((e) => e.extra)),
      suma((e) => e.diasConExtra),
    ],
  ];
  const hoja = XLSX.utils.aoa_to_sheet(datos);
  hoja["!cols"] = [30, 16, 10, 10, 15, 12, 20, 30].map((wch) => ({ wch }));
  return hoja;
}

const COLUMNAS_POR_DIA = ["Fecha", "Empleado", "Turnos", "Horas", "Horas normales", "Horas extra"];
type DiaEmpleado = DiaNomina & { empleado: string };

/** Un renglón por empleado y por día, ordenado por fecha. */
function diasDe(filas: EmpleadoNomina[]): DiaEmpleado[] {
  return filas
    .flatMap((e) => e.dias.map((d) => ({ ...d, empleado: e.nombre })))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.empleado.localeCompare(b.empleado, "es"));
}

const valoresDia = (d: DiaEmpleado) => [d.empleado, d.turnos.length, enHoras(d.minutos), enHoras(d.normales), enHoras(d.extra)];

function hojaPorDia(dias: DiaEmpleado[]) {
  const datos = dias.map((d) => [fechaExcel(d.fecha), ...valoresDia(d)]);
  const hoja = XLSX.utils.aoa_to_sheet([COLUMNAS_POR_DIA, ...datos], { cellDates: true, dateNF: "dd/mm/yyyy" });
  hoja["!cols"] = [12, 30, 8, 9, 15, 12].map((wch) => ({ wch }));
  hoja["!autofilter"] = { ref: `A1:F${datos.length + 1}` };
  return hoja;
}

function hojaTurnos(turnos: (TurnoNomina & { empleado: string })[]) {
  const columnas = ["Fecha", "Empleado", "Móvil", "Turno", "Entrada", "Salida", "Horas"];
  const datos = turnos
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.empleado.localeCompare(b.empleado, "es") || (a.entrada ?? "").localeCompare(b.entrada ?? ""))
    .map((t) => [fechaExcel(t.fecha), t.empleado, t.movil, NOMBRE_BLOQUE[t.tipo], t.entrada, t.salida, t.minutos == null ? null : enHoras(t.minutos)]);
  const hoja = XLSX.utils.aoa_to_sheet([columnas, ...datos], { cellDates: true, dateNF: "dd/mm/yyyy" });
  hoja["!cols"] = [12, 30, 10, 11, 9, 9, 8].map((wch) => ({ wch }));
  hoja["!autofilter"] = { ref: `A1:G${datos.length + 1}` };
  return hoja;
}

function hojaSinContar(turnos: TurnoNomina[]) {
  const columnas = ["Fecha", "Móvil", "Turno", "Camarógrafo", "Entrada", "Salida", "Por qué no se cuenta"];
  const datos = turnos.map((t) => [
    fechaExcel(t.fecha),
    t.movil,
    NOMBRE_BLOQUE[t.tipo],
    t.camarografo,
    t.entrada,
    t.salida,
    t.minutos == null ? "Falta la hora de entrada o de salida" : "No tiene camarógrafo",
  ]);
  const hoja = XLSX.utils.aoa_to_sheet([columnas, ...datos], { cellDates: true, dateNF: "dd/mm/yyyy" });
  hoja["!cols"] = [12, 10, 11, 24, 9, 9, 36].map((wch) => ({ wch }));
  return hoja;
}
