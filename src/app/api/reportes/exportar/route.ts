import { requerirAdmin } from "@/lib/auth";
import { buscarPlanillas, kmCubiertos, listarVehiculos } from "@/lib/datos";
import { fechaYHora, hoyISO } from "@/lib/formato";
import { importesVisibles } from "@/lib/importes";
import { armarReportePdf } from "@/lib/pdf/reporte";
import { aplicarTarifas } from "@/lib/planillas";
import { armarReporte, describirFiltros, leerConsultaReporte, tituloPeriodo } from "@/lib/reportes";
import { armarReporteCsv, armarReporteExcel } from "@/lib/reportes-excel";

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

  if (formato === "csv") return archivo(armarReporteCsv(r), "text/csv; charset=utf-8", `${nombre}.csv`);

  const bytes = armarReporteExcel({ reporte: r, titulo, filtros, generado, kmCubiertos: cubiertos, resumen });
  return archivo(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", `${nombre}.xlsx`);
}

function archivo(bytes: Uint8Array, tipo: string, nombre: string) {
  return new Response(bytes as BodyInit, {
    headers: { "Content-Type": tipo, "Content-Disposition": `attachment; filename="${nombre}"`, "Cache-Control": "private, no-store" },
  });
}
