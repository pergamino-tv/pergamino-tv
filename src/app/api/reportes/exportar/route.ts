import * as XLSX from "xlsx";
import { requerirAdmin } from "@/lib/auth";
import { buscarPlanillas, kmCubiertos, listarVehiculos } from "@/lib/datos";
import { fechaYHora, hoyISO } from "@/lib/formato";
import { importesVisibles } from "@/lib/importes";
import { armarReportePdf } from "@/lib/pdf/reporte";
import { aplicarTarifas, NOMBRE_BLOQUE } from "@/lib/planillas";
import { armarReporte, describirFiltros, leerConsultaReporte, tituloPeriodo, type Reporte } from "@/lib/reportes";

export const maxDuration = 60;

type Formato = "xlsx" | "csv" | "pdf";

/** Reporte de km en Excel, CSV (los viajes) o PDF. GET con la consulta; POST (formulario) para mandar también el resumen. */
export async function GET(pedido: Request) {
  return exportar(new URL(pedido.url).searchParams, null);
}

export async function POST(pedido: Request) {
  const formulario = await pedido.formData().catch(() => null);
  const sp = new URLSearchParams();
  let resumen: string | null = null;
  for (const [clave, valor] of formulario ?? []) {
    if (typeof valor !== "string") continue;
    if (clave === "resumen") resumen = valor.slice(0, 8000);
    else sp.set(clave, valor);
  }
  return exportar(sp, resumen);
}

/**
 * Excel guarda la fecha como fecha (se puede ordenar y filtrar). SheetJS la
 * convierte con la hora local del servidor: medianoche local, no UTC, para
 * que no se corra un día.
 */
const fechaExcel = (dia: string) => {
  const [a, m, d] = dia.split("-").map(Number);
  return new Date(a, m - 1, d);
};

async function exportar(sp: URLSearchParams, resumen: string | null): Promise<Response> {
  await requerirAdmin();
  const formato: Formato = sp.get("formato") === "pdf" ? "pdf" : sp.get("formato") === "csv" ? "csv" : "xlsx";
  const c = leerConsultaReporte(sp, hoyISO(Date.now()));
  const [{ planillas, faltaTabla }, cubiertos, { vehiculos }, { tarifas }] = await Promise.all([
    buscarPlanillas(c.filtros),
    kmCubiertos(),
    listarVehiculos(),
    importesVisibles(),
  ]);
  if (faltaTabla) return new Response("Falta correr la migración de planillas en Supabase.", { status: 409 });

  // Los importes del km adicional (el reporte es solo para administradores, que los ven siempre).
  const r = armarReporte(aplicarTarifas(planillas, tarifas), c.filtros.camarografo);
  const titulo = tituloPeriodo(c.periodo, c.rango);
  const filtros = describirFiltros(c.filtros, vehiculos.find((v) => v.id === c.filtros.ubicacion)?.codigo);
  const generado = fechaYHora(Date.now());
  const nombre = `reporte-km-${c.rango.desde}-al-${c.rango.hasta}`;

  if (formato === "pdf") {
    const bytes = await armarReportePdf({ titulo, filtros, generado, resumen: resumen?.trim() || null, reporte: r, kmCubiertos: cubiertos });
    return archivo(bytes, "application/pdf", `${nombre}.pdf`);
  }

  const viajes = hojaViajes(r);
  if (formato === "csv") {
    // Con ";" y BOM para que Excel en castellano lo abra bien.
    const csv = XLSX.utils.sheet_to_csv(viajes, { FS: ";", RS: "\r\n", dateNF: "dd/mm/yyyy" });
    return archivo(new TextEncoder().encode(`﻿${csv}`), "text/csv; charset=utf-8", `${nombre}.csv`);
  }

  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hojaResumen(r, titulo, filtros, generado, cubiertos, resumen), "Resumen");
  XLSX.utils.book_append_sheet(libro, hojaDias(r), "Por día");
  XLSX.utils.book_append_sheet(libro, viajes, "Viajes");
  const bytes: Uint8Array = XLSX.write(libro, { type: "array", bookType: "xlsx" });
  return archivo(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", `${nombre}.xlsx`);
}

function archivo(bytes: Uint8Array, tipo: string, nombre: string) {
  return new Response(bytes as BodyInit, {
    headers: { "Content-Type": tipo, "Content-Disposition": `attachment; filename="${nombre}"`, "Cache-Control": "private, no-store" },
  });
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
  filas.push([], ["POR CAMARÓGRAFO"], ["Camarógrafo", "Turnos", "Km", "Horas", "Horas extra (más de 8 h por día)"]);
  const enHoras = (minutos: number) => Math.round((minutos / 60) * 100) / 100;
  for (const x of r.porCamarografo) filas.push([x.nombre, x.turnos, x.km, enHoras(x.minutos), enHoras(x.extra)]);
  filas.push([], ["POR CLIENTE"], ["Cliente", "Planillas", "Km", "Km excedidos"]);
  for (const x of r.porCliente) filas.push([x.cliente, x.planillas, x.km, x.exceso]);
  const hoja = XLSX.utils.aoa_to_sheet(filas);
  hoja["!cols"] = [30, 22, 12, 10, 12, 14, 16].map((wch) => ({ wch }));
  return hoja;
}

function hojaDias(r: Reporte) {
  const filas = r.porDia.map((d) => [fechaExcel(d.fecha), d.moviles, d.planillas, d.km, d.exceso]);
  const hoja = XLSX.utils.aoa_to_sheet([["Fecha", "Móviles", "Planillas", "Km", "Km excedidos"], ...filas], { cellDates: true, dateNF: "dd/mm/yyyy" });
  hoja["!cols"] = [12, 10, 10, 12, 14].map((wch) => ({ wch }));
  hoja["!autofilter"] = { ref: `A1:E${filas.length + 1}` };
  return hoja;
}

function hojaViajes(r: Reporte) {
  const columnas = ["Fecha", "Móvil", "Patente", "Cliente", "Turno", "Entrada", "Salida", "Km inicio", "Km fin", "Km", "Km excedidos", "Camarógrafo", "Destinos"];
  const filas = r.viajes.map((v) => [
    fechaExcel(v.fecha),
    v.movil,
    v.patente,
    v.cliente,
    NOMBRE_BLOQUE[v.tipo],
    v.hora_entrada,
    v.hora_salida,
    v.km_inicio,
    v.km_fin,
    v.km_total,
    v.km_exceso,
    v.camarografo,
    v.destinos.join(" / "),
  ]);
  const hoja = XLSX.utils.aoa_to_sheet([columnas, ...filas], { cellDates: true, dateNF: "dd/mm/yyyy" });
  hoja["!cols"] = [12, 10, 10, 22, 11, 9, 9, 11, 11, 9, 13, 22, 50].map((wch) => ({ wch }));
  hoja["!autofilter"] = { ref: `A1:M${filas.length + 1}` };
  return hoja;
}
