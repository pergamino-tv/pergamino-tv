"use server";

import { requerirAdmin } from "@/lib/auth";
import { MODO_DEMO } from "@/lib/demo/modo";
import {
  BUCKET_EMPLEADOS,
  CAMPOS_FOTO,
  RE_UUID,
  rutaDocumento,
  rutaValida,
  type LadoDocumento,
  type TipoDocumento,
} from "@/lib/documentos";
import { leerDocumento, type DatosDocumento } from "@/lib/ia/leer-documento";
import { crearClienteServidor } from "@/lib/supabase/server";

const MAX_BYTES = 4 * 1024 * 1024;
const TIPOS: TipoDocumento[] = ["dni", "licencia"];
const LADOS: LadoDocumento[] = ["frente", "dorso"];

function explicarStorage(error: { message?: string; statusCode?: string | number }): string {
  if (/bucket not found/i.test(error.message ?? "")) {
    return "Falta preparar el espacio para fotos en Supabase (la migración de fotos). Avisale al administrador.";
  }
  if (/row-level security|unauthorized|403/i.test(`${error.message} ${error.statusCode}`)) {
    return "No tenés permiso para subir fotos de documentos.";
  }
  return "No se pudo subir la foto. Probá de nuevo.";
}

/** Sube la foto (ya achicada a JPEG en el navegador) de un lado de un documento. */
export async function subirDocumento(formData: FormData): Promise<{ ruta: string } | { error: string }> {
  await requerirAdmin();
  if (MODO_DEMO) return { error: "En el modo demo no se suben fotos." };

  const tipo = String(formData.get("tipo")) as TipoDocumento;
  const lado = String(formData.get("lado")) as LadoDocumento;
  const carpeta = String(formData.get("carpeta") ?? "");
  const archivo = formData.get("archivo");
  if (!TIPOS.includes(tipo) || !LADOS.includes(lado) || !RE_UUID.test(carpeta)) return { error: "Foto no válida." };
  if (!(archivo instanceof File) || archivo.size === 0) return { error: "No llegó la foto. Probá de nuevo." };
  if (archivo.size > MAX_BYTES) return { error: "La foto es demasiado pesada." };
  const bytes = new Uint8Array(await archivo.arrayBuffer());
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return { error: "El archivo no es una foto JPEG." };

  const ruta = rutaDocumento(carpeta, tipo, lado, Date.now());
  const supabase = await crearClienteServidor();
  const { error } = await supabase.storage
    .from(BUCKET_EMPLEADOS)
    .upload(ruta, bytes, { contentType: "image/jpeg", upsert: false });
  if (error) return { error: explicarStorage(error) };
  return { ruta };
}

export type LecturaParaFormulario = { datos: DatosDocumento } | { aviso: string };

/** Lee con Claude las fotos ya subidas de un documento (frente y/o dorso). */
export async function leerFotosDocumento(
  tipo: TipoDocumento,
  rutas: { lado: LadoDocumento; ruta: string }[],
): Promise<LecturaParaFormulario> {
  await requerirAdmin();
  if (MODO_DEMO) return { aviso: "En el modo demo no se leen fotos." };
  if (!TIPOS.includes(tipo) || rutas.length === 0 || rutas.length > 2) return { aviso: "Fotos no válidas." };
  if (!rutas.every((r) => LADOS.includes(r.lado) && rutaValida(r.ruta, tipo, r.lado))) return { aviso: "Fotos no válidas." };

  const supabase = await crearClienteServidor();
  const fotos = [];
  for (const { lado, ruta } of rutas) {
    const { data, error } = await supabase.storage.from(BUCKET_EMPLEADOS).download(ruta);
    if (error || !data) return { aviso: "No se pudo abrir la foto para leerla. Probá de nuevo." };
    fotos.push({ lado, jpeg: new Uint8Array(await data.arrayBuffer()) });
  }

  const lectura = await leerDocumento(tipo, fotos);
  if (lectura.ok) return { datos: lectura.datos };
  switch (lectura.motivo) {
    case "sin_clave":
      return { aviso: "La lectura automática no está configurada (falta la clave de Claude). La foto quedó guardada: completá los datos a mano." };
    case "otro_documento":
      return { aviso: `La foto no parece ${tipo === "dni" ? "un DNI" : "una licencia de conducir"}. Fijate que sea la correcta.` };
    case "ilegible":
      return { aviso: "No se llega a leer bien. Probá con otra foto: con buena luz, sin reflejos y con el documento entero." };
    default:
      console.error("Lectura de documento fallida:", lectura.detalle);
      return { aviso: "No se pudo leer la foto ahora. Quedó guardada: probá de nuevo o completá los datos a mano." };
  }
}

/**
 * Borra una foto recién subida que se reemplazó o se quitó antes de guardar.
 * Si ya está guardada en algún empleado no la toca (eso lo resuelve guardar).
 */
export async function descartarFoto(ruta: string): Promise<void> {
  await requerirAdmin();
  if (MODO_DEMO || !rutaValida(ruta)) return;
  const supabase = await crearClienteServidor();
  const filtro = CAMPOS_FOTO.map((c) => `${c}.eq.${ruta}`).join(",");
  const { data, error } = await supabase.from("empleados").select("id").or(filtro).limit(1);
  if (error || (data && data.length > 0)) return;
  await supabase.storage.from(BUCKET_EMPLEADOS).remove([ruta]);
}
