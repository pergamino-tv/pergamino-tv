"use server";

import { z } from "zod";
import { obtenerUsuario, requerirAdmin } from "@/lib/auth";
import { MAX_CLAVE, mensajeErrorBorrar, type ResultadoBorrar } from "@/lib/borrar";
import { datosCambiaron } from "@/lib/cache";
import { BUCKET_PLANILLAS, contextoKmPlanilla, kmCubiertos } from "@/lib/datos";
import { MODO_DEMO } from "@/lib/demo/modo";
import { RE_UUID } from "@/lib/documentos";
import { hoyISO } from "@/lib/formato";
import { RE_FOTO_PLANILLA, revisarPlanilla, TIPOS_BLOQUE, type PlanillaEntrada, type TipoBloque } from "@/lib/planillas";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { crearClienteServidor } from "@/lib/supabase/server";

const MAX_BYTES = 4 * 1024 * 1024;

/** Sube la foto (ya achicada a JPEG en el navegador) de una planilla. */
export async function subirFotoPlanilla(formData: FormData): Promise<{ ruta: string } | { error: string }> {
  await obtenerUsuario();
  const archivo = formData.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) return { error: "No llegó la foto. Probá de nuevo." };
  if (archivo.size > MAX_BYTES) return { error: "La foto es demasiado pesada." };
  const bytes = new Uint8Array(await archivo.arrayBuffer());
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return { error: "El archivo no es una foto JPEG." };

  const ruta = `${crypto.randomUUID()}/${Date.now()}.jpg`;
  if (MODO_DEMO) return { ruta };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.storage
    .from(BUCKET_PLANILLAS)
    .upload(ruta, bytes, { contentType: "image/jpeg", upsert: false });
  if (error) {
    if (/bucket not found/i.test(error.message)) {
      return { error: "Falta preparar las planillas en Supabase (la migración de planillas). Avisale al administrador." };
    }
    return { error: "No se pudo subir la foto. Probá de nuevo." };
  }
  return { ruta };
}

/** Km de la planilla anterior de ese móvil y si ya hay una ese día. */
export async function contextoPlanilla(ubicacionId: string, fecha: string, excluir?: string) {
  await obtenerUsuario();
  if (!RE_UUID.test(ubicacionId) || !/^\d{4}-\d{2}-\d{2}$/.test(fecha) || (excluir && !RE_UUID.test(excluir))) {
    return { anterior: null, existente: null };
  }
  return contextoKmPlanilla(ubicacionId, fecha, excluir);
}

const Uuid = z.string().regex(RE_UUID);
const Hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable();
const Km = z.number().int().min(0).max(9_999_999).nullable();
const TextoCorto = (max: number) => z.string().trim().max(max).nullable();

const Entrada = z.object({
  ubicacion_id: Uuid.nullable(),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  cliente: TextoCorto(200),
  patente_planilla: TextoCorto(20),
  movil_planilla: TextoCorto(20),
  chofer_id: Uuid.nullable(),
  modo: z.enum(["por_turno", "todo_junto"]),
  tarifa_km: z.number().min(0).max(10_000_000).nullable(),
  observaciones: TextoCorto(2000),
  bloques: z
    .array(
      z.object({
        tipo: z.enum(TIPOS_BLOQUE),
        hora_entrada: Hora,
        hora_salida: Hora,
        km_inicio: Km,
        km_fin: Km,
        destinos: z.array(z.string().trim().max(200)).max(30),
        camarografo: TextoCorto(120),
        empleado_id: Uuid.nullable(),
      }),
    )
    .max(3),
});

const Opciones = z.object({
  id: Uuid.optional(),
  fotos: z.array(z.string().regex(RE_FOTO_PLANILLA)).max(6),
  duplicado: z.boolean().optional(),
  motivo: z.string().trim().max(500).optional(),
  lectura: z.unknown().optional(),
});

export type ResultadoGuardar = { id: string } | { error: string } | { duplicada: string | null };

/**
 * Guarda una planilla revisada (o corrige una guardada, solo admin). Nada se
 * guarda sin este paso: lo llama el botón "Confirmar y guardar".
 */
export async function guardarPlanilla(entrada: PlanillaEntrada, opciones: z.input<typeof Opciones>): Promise<ResultadoGuardar> {
  const usuario = await obtenerUsuario();
  const e = Entrada.safeParse(entrada);
  const o = Opciones.safeParse(opciones);
  if (!e.success || !o.success) return { error: "Hay datos con un formato que no corresponde. Revisá la planilla." };
  if (o.data.id && usuario.rol !== "admin") return { error: "Solo un administrador puede corregir una planilla guardada." };
  if (o.data.id && !o.data.motivo) return { error: "Contá brevemente qué corregiste." };
  if (!o.data.id && o.data.fotos.length === 0) return { error: "Falta la foto de la planilla." };

  const datos = e.data;
  const tipos = datos.bloques.map((b) => b.tipo);
  if (new Set(tipos).size !== tipos.length) return { error: "Hay un turno repetido." };
  const errores = revisarPlanilla(datos, { hoy: hoyISO(Date.now()), cubiertos: await kmCubiertos() }).filter((a) => a.nivel === "error");
  if (errores.length) return { error: errores[0].texto };

  if (MODO_DEMO) return { error: "En el modo demo no se guardan planillas." };

  // La lectura de la IA se guarda tal cual, pero acotada.
  const lectura = o.data.lectura && JSON.stringify(o.data.lectura).length < 50_000 ? o.data.lectura : null;
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("guardar_planilla", {
    // tarifa_km: ya no se guarda por planilla (el valor está protegido en tarifas_km).
    p_datos: { ...datos, tarifa_km: null, fotos: o.data.fotos, lectura_ia: o.data.id ? undefined : lectura },
    p_id: o.data.id ?? null,
    p_duplicado: o.data.duplicado ?? false,
    p_motivo: o.data.motivo ?? null,
  });
  if (error) {
    if (error.code === "PTV01") return { duplicada: error.details || null };
    if (error.code === "P0001" || error.code === "42501") return { error: error.message };
    if (error.code === "PGRST202" || esFaltante(error.code)) {
      return { error: "Falta preparar las planillas en Supabase (la migración de planillas). Avisale al administrador." };
    }
    console.error("guardar_planilla:", error);
    return { error: "No se pudo guardar la planilla. Probá de nuevo." };
  }
  datosCambiaron();
  return { id: data as string };
}

const esFaltante = (code?: string) => code === "42883" || code === "42P01" || code === "PGRST205";

const IdsPlanillas = z.array(z.string().regex(RE_UUID)).min(1).max(200);

/**
 * Borra las planillas elegidas con la contraseña de administrador (la puede
 * usar cualquiera que la sepa). La base guarda una copia de cada una y
 * reacomoda el km de los móviles y las mochilas; acá se borran las fotos.
 */
export async function borrarPlanillas(ids: string[], clave: string): Promise<ResultadoBorrar> {
  await obtenerUsuario();
  const lista = IdsPlanillas.safeParse(ids);
  if (!lista.success || typeof clave !== "string" || clave.length > MAX_CLAVE) return { error: "No hay planillas elegidas." };
  if (MODO_DEMO) return { error: "En el modo demo no se borra nada." };
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("borrar_planillas", { p_ids: lista.data, p_clave: clave });
  if (error) {
    if (error.code === "PTV03") await new Promise((r) => setTimeout(r, 800));
    else console.error("borrarPlanillas:", error);
    return { error: mensajeErrorBorrar(error, "planillas") };
  }
  const fotos = ((data as string[] | null) ?? []).filter((r) => RE_FOTO_PLANILLA.test(r));
  if (fotos.length) {
    // Solo las que no usa otra planilla.
    const { data: usadas } = await supabase.from("planillas").select("fotos").overlaps("fotos", fotos);
    const enUso = new Set((usadas ?? []).flatMap((p) => (p.fotos as string[]) ?? []));
    const sobran = fotos.filter((r) => !enUso.has(r));
    if (sobran.length) {
      const { error: e } = await supabase.storage.from(BUCKET_PLANILLAS).remove(sobran);
      if (e) console.error("borrarPlanillas (fotos):", e);
    }
  }
  datosCambiaron();
  return { borradas: lista.data.length };
}

/**
 * Foto subida en la carga que ya no se usa (se editó o se descartó la
 * planilla). La base solo deja borrar fotos que ninguna planilla guardada usa.
 */
export async function descartarFotoPlanilla(ruta: string): Promise<void> {
  await obtenerUsuario();
  if (MODO_DEMO || typeof ruta !== "string" || !RE_FOTO_PLANILLA.test(ruta)) return;
  const supabase = await crearClienteServidor();
  await supabase.storage.from(BUCKET_PLANILLAS).remove([ruta]);
}

/**
 * Reemplaza una foto de una planilla guardada por la versión editada
 * (recortada o girada). Solo administradores; queda en el historial de
 * correcciones, como cualquier otro cambio.
 */
export async function editarFotoPlanilla(formData: FormData): Promise<{ ok: true } | { error: string }> {
  const usuario = await requerirAdmin();
  const id = String(formData.get("id") ?? "");
  const vieja = String(formData.get("ruta") ?? "");
  const archivo = formData.get("archivo");
  if (!RE_UUID.test(id) || !RE_FOTO_PLANILLA.test(vieja)) return { error: "Foto no válida." };
  if (!(archivo instanceof File) || archivo.size === 0) return { error: "No llegó la foto. Probá de nuevo." };
  if (archivo.size > MAX_BYTES) return { error: "La foto es demasiado pesada." };
  const bytes = new Uint8Array(await archivo.arrayBuffer());
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return { error: "El archivo no es una foto JPEG." };
  if (MODO_DEMO) return { error: "En el modo demo no se guardan cambios." };

  // Las planillas no se modifican directo (ni los administradores): se usa la
  // clave del servidor, después de comprobar que quien llama es administrador.
  const admin = crearClienteAdmin();
  const { data: planilla } = await admin
    .from("planillas")
    .select(
      "ubicacion_id, fecha, cliente, patente_planilla, movil_planilla, chofer_id, modo, km_cubiertos, tarifa_km, km_total, km_exceso, observaciones, fotos, planilla_bloques(tipo, hora_entrada, hora_salida, km_inicio, km_fin, km_total, km_exceso, destinos, camarografo, empleado_id)",
    )
    .eq("id", id)
    .maybeSingle();
  const fotos = (planilla?.fotos ?? []) as string[];
  if (!planilla || !fotos.includes(vieja)) return { error: "Esa foto ya no está en la planilla. Recargá la página." };

  const nueva = `${crypto.randomUUID()}/${Date.now()}.jpg`;
  const subida = await admin.storage.from(BUCKET_PLANILLAS).upload(nueva, bytes, { contentType: "image/jpeg", upsert: false });
  if (subida.error) return { error: "No se pudo subir la foto. Probá de nuevo." };

  const nuevas = fotos.map((f) => (f === vieja ? nueva : f));
  const { error } = await admin.from("planillas").update({ fotos: nuevas, updated_by: usuario.id }).eq("id", id);
  if (error) {
    await admin.storage.from(BUCKET_PLANILLAS).remove([nueva]);
    console.error("editarFotoPlanilla:", error);
    return { error: "No se pudo guardar la foto. Probá de nuevo." };
  }
  // En el historial, igual que una corrección (mismo formato que planilla_json en la base).
  const { planilla_bloques: bloques, ...datos } = planilla as typeof planilla & { planilla_bloques: Record<string, unknown>[] };
  const hora = (h: unknown) => (typeof h === "string" ? h.slice(0, 5) : null);
  const antes = {
    ...datos,
    bloques: [...bloques]
      .sort((a, b) => TIPOS_BLOQUE.indexOf(a.tipo as TipoBloque) - TIPOS_BLOQUE.indexOf(b.tipo as TipoBloque))
      .map((b) => ({ ...b, hora_entrada: hora(b.hora_entrada), hora_salida: hora(b.hora_salida) })),
  };
  const { error: errorHistorial } = await admin
    .from("planilla_cambios")
    .insert({ planilla_id: id, cambiado_por: usuario.id, antes, despues: { ...antes, fotos: nuevas }, motivo: "Foto editada (recorte o giro)." });
  if (errorHistorial) console.error("editarFotoPlanilla (historial):", errorHistorial);
  await admin.storage.from(BUCKET_PLANILLAS).remove([vieja]);
  datosCambiaron();
  return { ok: true };
}
