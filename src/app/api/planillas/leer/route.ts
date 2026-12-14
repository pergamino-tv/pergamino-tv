import { obtenerUsuario } from "@/lib/auth";
import { BUCKET_PLANILLAS } from "@/lib/datos";
import { MODO_DEMO } from "@/lib/demo/modo";
import { hoyISO } from "@/lib/formato";
import { lecturaDemo, leerPlanilla, type LecturaPlanilla } from "@/lib/ia/leer-planilla";
import { RE_FOTO_PLANILLA } from "@/lib/planillas";
import { crearClienteServidor } from "@/lib/supabase/server";

// Leer una planilla lleva unos 5 segundos (más si hay que reintentar con otro modelo).
export const maxDuration = 120;

export type RespuestaLectura = { lectura: LecturaPlanilla } | { aviso: string };

/**
 * Lee con Claude las fotos ya subidas de una planilla. Es una ruta (y no una
 * acción del servidor) para que se puedan leer varias planillas a la vez.
 */
export async function POST(pedido: Request): Promise<Response> {
  await obtenerUsuario();
  const cuerpo = (await pedido.json().catch(() => null)) as { rutas?: unknown } | null;
  const rutas = Array.isArray(cuerpo?.rutas) ? cuerpo.rutas : [];
  if (rutas.length === 0 || rutas.length > 4 || !rutas.every((r) => typeof r === "string" && RE_FOTO_PLANILLA.test(r))) {
    return Response.json({ aviso: "Fotos no válidas." } satisfies RespuestaLectura, { status: 400 });
  }
  const hoy = hoyISO(Date.now());

  if (MODO_DEMO) {
    await new Promise((r) => setTimeout(r, 1500));
    const n = Number((rutas[0] as string).slice(-6, -4)) || 0;
    return Response.json({ lectura: lecturaDemo(hoy, n) } satisfies RespuestaLectura);
  }

  const supabase = await crearClienteServidor();
  const fotos: Uint8Array[] = [];
  for (const ruta of rutas as string[]) {
    const { data, error } = await supabase.storage.from(BUCKET_PLANILLAS).download(ruta);
    if (error || !data) {
      return Response.json({ aviso: "No se pudo abrir la foto para leerla. Probá de nuevo." } satisfies RespuestaLectura);
    }
    fotos.push(new Uint8Array(await data.arrayBuffer()));
  }

  // Las patentes de los móviles ayudan a leer la patente escrita a mano (es lo que identifica al móvil),
  // y los nombres de los empleados, a reconocer a los camarógrafos y al chofer.
  const [{ data: vehiculos }, { data: personal }] = await Promise.all([
    supabase.from("ubicaciones").select("patente, dominio").neq("tipo", "deposito"),
    supabase.rpc("nombres_empleados"),
  ]);
  const patentes = (vehiculos ?? [])
    .map((v) => [v.dominio, v.patente].filter(Boolean).join(" / "))
    .filter(Boolean);
  const empleados = ((personal ?? []) as { nombre: string }[]).map((e) => e.nombre);
  const r = await leerPlanilla(fotos, hoy, patentes, empleados);
  if (r.ok) return Response.json({ lectura: r.lectura } satisfies RespuestaLectura);
  const avisos: Record<typeof r.motivo, string> = {
    sin_clave: "La lectura automática no está configurada (falta la clave de Claude). Completá los datos a mano.",
    no_es_planilla: "La foto no parece una planilla de kilómetros. Fijate que sea la correcta.",
    ilegible: "No se llega a leer bien. Probá con otra foto: derecha, con buena luz y con la planilla entera.",
    error: "No se pudo leer la planilla ahora. Completá los datos a mano o probá de nuevo.",
  };
  if (r.motivo === "error") console.error("Lectura de planilla fallida:", r.detalle);
  return Response.json({ aviso: avisos[r.motivo] } satisfies RespuestaLectura);
}
