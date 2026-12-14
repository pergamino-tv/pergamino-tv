import { requerirAdmin } from "@/lib/auth";
import { buscarPlanillas, kmCubiertos, listarVehiculos } from "@/lib/datos";
import { MODO_DEMO } from "@/lib/demo/modo";
import { hoyISO } from "@/lib/formato";
import { resumenDemo, resumirReporte } from "@/lib/ia/resumir-reporte";
import { armarReporte, describirFiltros, leerConsultaReporte, textoParaIA, tituloPeriodo } from "@/lib/reportes";

export const maxDuration = 120;

export type RespuestaIAReporte = { texto: string } | { aviso: string };

/**
 * Resumen con IA del reporte, o respuesta a una pregunta sobre él. El reporte
 * se vuelve a armar acá con la consulta (no se confía en datos del navegador).
 */
export async function POST(pedido: Request): Promise<Response> {
  await requerirAdmin();
  const cuerpo = (await pedido.json().catch(() => null)) as { consulta?: unknown; pregunta?: unknown } | null;
  const consulta = typeof cuerpo?.consulta === "string" ? cuerpo.consulta.slice(0, 1000) : "";
  const pregunta = typeof cuerpo?.pregunta === "string" ? cuerpo.pregunta.replace(/\s+/g, " ").trim().slice(0, 500) : "";
  const responder = (r: RespuestaIAReporte) => Response.json(r);

  const c = leerConsultaReporte(new URLSearchParams(consulta), hoyISO(Date.now()));
  const [{ planillas, faltaTabla }, cubiertos, { vehiculos }] = await Promise.all([buscarPlanillas(c.filtros), kmCubiertos(), listarVehiculos()]);
  if (faltaTabla) return responder({ aviso: "Todavía no se corrió la migración de planillas en Supabase." });
  const reporte = armarReporte(planillas, c.filtros.camarografo);
  if (reporte.planillas === 0) return responder({ aviso: "No hay planillas en este período con estos filtros." });

  if (MODO_DEMO) {
    await new Promise((r) => setTimeout(r, 1200));
    return responder({
      texto: pregunta
        ? `En el modo demo no se consulta a la IA. Con la clave de Claude cargada, acá aparece la respuesta a: "${pregunta}".`
        : resumenDemo(reporte),
    });
  }

  const nombreMovil = vehiculos.find((v) => v.id === c.filtros.ubicacion)?.codigo;
  const datos = textoParaIA(reporte, tituloPeriodo(c.periodo, c.rango), describirFiltros(c.filtros, nombreMovil), cubiertos);
  const r = await resumirReporte(datos, pregunta || null);
  if (r.ok) return responder({ texto: r.texto });
  if (r.motivo === "sin_clave") return responder({ aviso: "El resumen con IA no está configurado (falta la clave de Claude)." });
  console.error("Resumen de reporte fallido:", r.detalle);
  return responder({ aviso: "No se pudo armar el resumen ahora. Probá de nuevo en un rato." });
}
