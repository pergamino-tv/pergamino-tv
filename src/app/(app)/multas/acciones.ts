"use server";

import { z } from "zod";
import { requerirAdmin } from "@/lib/auth";
import { MAX_CLAVE, mensajeErrorBorrar, type ResultadoBorrar } from "@/lib/borrar";
import { datosCambiaron } from "@/lib/cache";
import { BUCKET_MULTAS, buscarPlanillas, listarEmpleados, listarMultas, listarVehiculos } from "@/lib/datos";
import { MODO_DEMO } from "@/lib/demo/modo";
import { RE_UUID } from "@/lib/documentos";
import { hoyISO } from "@/lib/formato";
import { diaAnterior, ESTADOS_MULTA, JURISDICCIONES, MAX_ARCHIVOS_POR_MULTA, normalizarActa, proponerResponsable, RE_ARCHIVO_MULTA, type Propuesta } from "@/lib/multas";
import { crearClienteServidor } from "@/lib/supabase/server";

const MAX_BYTES = 4 * 1024 * 1024;
const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const RE_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Sube una foto (JPEG, ya achicada) o el PDF de una multa. */
export async function subirArchivoMulta(formData: FormData): Promise<{ ruta: string } | { error: string }> {
  await requerirAdmin();
  const archivo = formData.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) return { error: "No llegó el archivo. Probá de nuevo." };
  if (archivo.size > MAX_BYTES) return { error: "El archivo es demasiado pesado (máximo 4 MB)." };
  const bytes = new Uint8Array(await archivo.arrayBuffer());
  const esJpg = bytes[0] === 0xff && bytes[1] === 0xd8;
  const esPdf = String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-";
  if (!esJpg && !esPdf) return { error: "Tiene que ser una foto o un PDF." };

  const ruta = `${crypto.randomUUID()}/${Date.now()}.${esPdf ? "pdf" : "jpg"}`;
  if (MODO_DEMO) return { ruta };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.storage
    .from(BUCKET_MULTAS)
    .upload(ruta, bytes, { contentType: esPdf ? "application/pdf" : "image/jpeg", upsert: false });
  if (error) {
    if (/bucket not found/i.test(error.message)) return { error: "Falta preparar las multas en Supabase (la migración de multas)." };
    return { error: "No se pudo subir el archivo. Probá de nuevo." };
  }
  return { ruta };
}

/**
 * Archivo subido que no quedó en ninguna multa (se editó la foto o se
 * descartó la carga): se borra. Si alguna multa lo usa, no se toca.
 */
export async function descartarArchivoMulta(ruta: string): Promise<void> {
  await requerirAdmin();
  if (MODO_DEMO || typeof ruta !== "string" || !RE_ARCHIVO_MULTA.test(ruta)) return;
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.from("multas").select("id").contains("archivos", [ruta]).limit(1);
  if (error || (data && data.length > 0)) return;
  await supabase.storage.from(BUCKET_MULTAS).remove([ruta]);
}

/** Quién manejaba: cruza el móvil, la fecha y la hora con las planillas. */
export async function proponerResponsableMulta(ubicacionId: string, fecha: string, hora: string | null): Promise<Propuesta | null> {
  await requerirAdmin();
  if (!RE_UUID.test(ubicacionId) || !RE_FECHA.test(fecha) || (hora && !RE_HORA.test(hora))) return null;
  const [{ planillas }, { empleados }, { vehiculos }] = await Promise.all([
    buscarPlanillas({ ubicacion: ubicacionId, desde: diaAnterior(fecha), hasta: fecha }),
    listarEmpleados(),
    listarVehiculos(),
  ]);
  const movil = vehiculos.find((v) => v.id === ubicacionId)?.codigo;
  return proponerResponsable({ fecha, hora, movil }, planillas, empleados.map(({ id, nombre }) => ({ id, nombre })));
}

const Uuid = z.string().regex(RE_UUID);
const Texto = (max: number) => z.string().trim().max(max).nullable();

const Entrada = z.object({
  ubicacion_id: Uuid.nullable(),
  dominio: Texto(10),
  fecha: z.string().regex(RE_FECHA),
  hora: z.string().regex(RE_HORA).nullable(),
  numero_acta: Texto(60),
  jurisdiccion: z.enum(JURISDICCIONES),
  organismo: Texto(120),
  lugar: Texto(200),
  infraccion: Texto(300),
  monto: z.number().min(0).max(1_000_000_000).nullable(),
  vencimiento: z.string().regex(RE_FECHA).nullable(),
  planilla_id: Uuid.nullable(),
  /** Uno o más responsables (el primero queda también como empleado_id). */
  responsables: z.array(Uuid).max(20),
  estado: z.enum(ESTADOS_MULTA),
  notas: Texto(2000),
});
export type EntradaMulta = z.infer<typeof Entrada>;

const Opciones = z.object({
  id: Uuid.optional(),
  archivos: z.array(z.string().regex(RE_ARCHIVO_MULTA)).max(MAX_ARCHIVOS_POR_MULTA),
  lectura: z.unknown().optional(),
});

/** Guarda una multa nueva o los cambios de una cargada. */
export async function guardarMulta(entrada: EntradaMulta, opciones: z.input<typeof Opciones>): Promise<{ id: string } | { error: string }> {
  const usuario = await requerirAdmin();
  const e = Entrada.safeParse(entrada);
  const o = Opciones.safeParse(opciones);
  if (!e.success || !o.success) return { error: "Hay datos con un formato que no corresponde. Revisá la multa." };
  if (e.data.fecha > hoyISO(Date.now())) return { error: "La fecha de la multa no puede ser posterior a hoy." };
  if (MODO_DEMO) return { error: "En el modo demo no se guardan multas." };

  const responsables = [...new Set(e.data.responsables)];
  const fila = {
    ...e.data,
    numero_acta: normalizarActa(e.data.numero_acta),
    responsables,
    empleado_id: responsables[0] ?? null,
    archivos: o.data.archivos,
    updated_by: usuario.id,
    ...(o.data.id ? {} : { lectura_ia: o.data.lectura && JSON.stringify(o.data.lectura).length < 20_000 ? o.data.lectura : null }),
  };
  const supabase = await crearClienteServidor();
  // Al corregir: los archivos que se reemplazaron (una foto editada) se borran después de guardar.
  const anteriores = o.data.id
    ? (((await supabase.from("multas").select("archivos").eq("id", o.data.id).maybeSingle()).data?.archivos ?? []) as string[])
    : [];
  const escribir = (f: Partial<typeof fila>) =>
    o.data.id ? supabase.from("multas").update(f).eq("id", o.data.id).select("id").maybeSingle() : supabase.from("multas").insert(f).select("id").single();
  let aGuardar: Partial<typeof fila> = fila;
  let { data, error } = await escribir(aGuardar);
  const faltaColumna = (nombre: string) => (error?.code === "42703" || error?.code === "PGRST204") && error.message.includes(nombre);
  // Sin la migración de CABA y Provincia: las de CABA se guardan igual; una de Provincia no, porque quedaría como de CABA.
  if (faltaColumna("jurisdiccion")) {
    if (e.data.jurisdiccion !== "caba") return { error: "Para cargar multas de Provincia falta preparar Supabase (la migración multas_jurisdiccion)." };
    const { jurisdiccion: _sinUso, ...sinJurisdiccion } = fila;
    void _sinUso;
    aGuardar = sinJurisdiccion;
    ({ data, error } = await escribir(aGuardar));
  }
  // Sin la migración de varios responsables: alcanza si hay uno solo.
  if (faltaColumna("responsables")) {
    if (responsables.length > 1) return { error: "Para poner más de un responsable falta preparar Supabase (la migración multas_responsables_y_borrar)." };
    const { responsables: _sinUso, ...sinLista } = aGuardar;
    void _sinUso;
    ({ data, error } = await escribir(sinLista));
  }
  if (error) {
    if (error.code === "23505") return { error: "Ya hay una multa cargada con ese número de acta." };
    if (error.code === "42P01" || error.code === "PGRST205") return { error: "Falta preparar las multas en Supabase (la migración de multas)." };
    console.error("guardarMulta:", error);
    return { error: "No se pudo guardar la multa. Probá de nuevo." };
  }
  if (!data) return { error: "La multa no existe." };
  const sobran = anteriores.filter((r) => !o.data.archivos.includes(r) && RE_ARCHIVO_MULTA.test(r));
  if (sobran.length) await supabase.storage.from(BUCKET_MULTAS).remove(sobran);
  datosCambiaron();
  return { id: data.id as string };
}

/** Enlaces (por una hora) a las fotos y PDF de esas multas, por ruta, para armar las placas. */
export async function archivosParaPlacas(ids: string[]): Promise<Record<string, string>> {
  await requerirAdmin();
  const pedidas = new Set(z.array(Uuid).max(1000).parse(ids));
  if (MODO_DEMO) return {};
  const { multas } = await listarMultas();
  const rutas = multas.filter((m) => pedidas.has(m.id)).flatMap((m) => m.archivos);
  if (!rutas.length) return {};
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.storage.from(BUCKET_MULTAS).createSignedUrls(rutas, 3600);
  if (error) throw new Error("No se pudieron preparar los archivos de las multas.");
  return Object.fromEntries(data.flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl]] : [])));
}

const Ids = z.array(Uuid).min(1).max(500);

/** Borra las multas elegidas (y sus archivos) con la contraseña de administrador. */
export async function borrarMultas(ids: string[], clave: string): Promise<ResultadoBorrar> {
  await requerirAdmin();
  const lista = Ids.safeParse(ids);
  if (!lista.success || typeof clave !== "string" || clave.length > MAX_CLAVE) return { error: "No hay multas elegidas." };
  if (MODO_DEMO) return { error: "En el modo demo no se borra nada." };
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("borrar_multas", { p_ids: lista.data, p_clave: clave });
  if (error) {
    if (error.code === "PTV03") await new Promise((r) => setTimeout(r, 800));
    else console.error("borrarMultas:", error);
    return { error: mensajeErrorBorrar(error, "multas") };
  }
  const archivos = ((data as string[] | null) ?? []).filter((r) => RE_ARCHIVO_MULTA.test(r));
  if (archivos.length) {
    // Solo los que no usa otra multa.
    const { data: usados } = await supabase.from("multas").select("archivos").overlaps("archivos", archivos);
    const enUso = new Set((usados ?? []).flatMap((m) => (m.archivos as string[]) ?? []));
    const sobran = archivos.filter((r) => !enUso.has(r));
    if (sobran.length) {
      const { error: e } = await supabase.storage.from(BUCKET_MULTAS).remove(sobran);
      if (e) console.error("borrarMultas (archivos):", e);
    }
  }
  datosCambiaron();
  return { borradas: lista.data.length };
}
