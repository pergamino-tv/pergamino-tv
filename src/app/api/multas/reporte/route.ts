import { requerirAdmin } from "@/lib/auth";
import { listarMultas } from "@/lib/datos";
import { fechaYHora } from "@/lib/formato";
import { ESTADOS_MULTA, JURISDICCIONES, SIN_RESPONSABLE } from "@/lib/multas";
import { armarPlanillaResponsablesExcel, armarReporteMultas, armarReporteMultasExcel, nombreArchivoMultas } from "@/lib/multas-reporte";
import { armarReporteMultasPdf } from "@/lib/pdf/multas";

/**
 * Reporte de multas de un responsable, en PDF o Excel:
 * ?responsable=<id o "ninguno">&formato=pdf|xlsx|planilla (MULTA / RESPONSABLE para completar), con los mismos filtros que la lista (zona, estado, acta, fecha).
 */
export async function GET(pedido: Request) {
  await requerirAdmin();
  const sp = new URL(pedido.url).searchParams;
  const responsable = sp.get("responsable");
  if (!responsable) return new Response("Falta elegir el responsable.", { status: 400 });

  const { multas, faltaTabla } = await listarMultas();
  if (faltaTabla) return new Response("Falta correr la migración de multas en Supabase.", { status: 409 });
  if (responsable !== SIN_RESPONSABLE && !multas.some((m) => m.responsables.some((r) => r.id === responsable))) {
    return new Response("Ese responsable no tiene multas.", { status: 404 });
  }

  const estado = ESTADOS_MULTA.find((e) => e === sp.get("estado"));
  const jurisdiccion = JURISDICCIONES.find((j) => j === sp.get("zona"));
  const acta = sp.get("acta")?.trim().slice(0, 60) || undefined;
  const pedidaFecha = sp.get("fecha");
  const fecha = pedidaFecha && /^\d{4}-\d{2}-\d{2}$/.test(pedidaFecha) ? pedidaFecha : undefined;

  const r = armarReporteMultas(multas, { responsable, jurisdiccion, estado, acta, fecha });
  const generado = fechaYHora(Date.now());
  const nombre = nombreArchivoMultas(r.nombre);

  const excel = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  if (sp.get("formato") === "planilla") return archivo(await armarPlanillaResponsablesExcel(r), excel, `${nombre}-para-completar.xlsx`);
  if (sp.get("formato") === "xlsx") {
    return archivo(armarReporteMultasExcel(r, generado), excel, `${nombre}.xlsx`);
  }
  return archivo(await armarReporteMultasPdf(r, generado), "application/pdf", `${nombre}.pdf`);
}

function archivo(bytes: Uint8Array, tipo: string, nombre: string) {
  return new Response(bytes as BodyInit, {
    headers: { "Content-Type": tipo, "Content-Disposition": `attachment; filename="${nombre}"`, "Cache-Control": "private, no-store" },
  });
}
