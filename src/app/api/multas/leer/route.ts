import { requerirAdmin } from "@/lib/auth";
import { BUCKET_MULTAS } from "@/lib/datos";
import { MODO_DEMO } from "@/lib/demo/modo";
import { hoyISO } from "@/lib/formato";
import { lecturaMultaDemo, leerMulta, type ArchivoMulta, type LecturaMulta } from "@/lib/ia/leer-multa";
import { RE_ARCHIVO_MULTA } from "@/lib/multas";
import { crearClienteServidor } from "@/lib/supabase/server";

export const maxDuration = 120;

export type RespuestaLecturaMulta = { lectura: LecturaMulta } | { aviso: string };

/** Lee con Claude los archivos ya subidos de una multa (fotos y/o PDF). */
export async function POST(pedido: Request): Promise<Response> {
  await requerirAdmin();
  const cuerpo = (await pedido.json().catch(() => null)) as { rutas?: unknown } | null;
  const rutas = Array.isArray(cuerpo?.rutas) ? cuerpo.rutas : [];
  if (rutas.length === 0 || rutas.length > 6 || !rutas.every((r) => typeof r === "string" && RE_ARCHIVO_MULTA.test(r))) {
    return Response.json({ aviso: "Archivos no válidos." } satisfies RespuestaLecturaMulta, { status: 400 });
  }
  const hoy = hoyISO(Date.now());
  if (MODO_DEMO) {
    await new Promise((r) => setTimeout(r, 1500));
    return Response.json({ lectura: lecturaMultaDemo(hoy) } satisfies RespuestaLecturaMulta);
  }

  const supabase = await crearClienteServidor();
  const archivos: ArchivoMulta[] = [];
  for (const ruta of rutas as string[]) {
    const { data, error } = await supabase.storage.from(BUCKET_MULTAS).download(ruta);
    if (error || !data) return Response.json({ aviso: "No se pudo abrir el archivo para leerlo. Probá de nuevo." } satisfies RespuestaLecturaMulta);
    archivos.push({ tipo: ruta.endsWith(".pdf") ? "pdf" : "jpg", bytes: new Uint8Array(await data.arrayBuffer()) });
  }
  const r = await leerMulta(archivos, hoy);
  if (r.ok) return Response.json({ lectura: r.lectura } satisfies RespuestaLecturaMulta);
  const avisos: Record<typeof r.motivo, string> = {
    sin_clave: "La lectura automática no está configurada (falta la clave de Claude). Completá los datos a mano.",
    no_es_multa: "El archivo no parece una multa de tránsito. Fijate que sea el correcto.",
    ilegible: "No se llega a leer bien. Probá con otra foto o con el PDF original.",
    error: "No se pudo leer la multa ahora. Completá los datos a mano o probá de nuevo.",
  };
  if (r.motivo === "error") console.error("Lectura de multa fallida:", r.detalle);
  return Response.json({ aviso: avisos[r.motivo] } satisfies RespuestaLecturaMulta);
}
