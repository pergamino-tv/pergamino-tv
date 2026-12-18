"use server";

import { redirect } from "next/navigation";
import { datosCambiaron } from "@/lib/cache";
import { obtenerUsuario, requerirAdmin } from "@/lib/auth";
import { esTablaFaltante } from "@/lib/datos";
import { MODO_DEMO } from "@/lib/demo/modo";
import { BUCKET_EMPLEADOS, CAMPOS_FOTO, type FotosEmpleado } from "@/lib/documentos";
import { validarEmpleado } from "@/lib/empleados";
import type { DatosFicha } from "@/lib/fichas-empleados";
import { formatearDni, formatearFechaSola } from "@/lib/formato";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { NombreEmpleado } from "@/lib/tipos";

export type EstadoEmpleado = { error?: string; ok?: string };

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** La base todavía no tiene las columnas de fotos (falta la migración de fotos). */
function faltanColumnasFotos(error: { code?: string } | null): boolean {
  return error?.code === "PGRST204" || error?.code === "42703";
}

const MENSAJE_SIN_FOTOS = "Falta preparar las fotos en Supabase (la migración de fotos). Quitá las fotos o avisale al administrador.";

/** Fotos que tenía guardadas y ya no están: se borran del almacenamiento (si falla, no pasa nada). */
async function borrarFotosViejas(
  supabase: Awaited<ReturnType<typeof crearClienteServidor>>,
  antes: Partial<FotosEmpleado> | null,
  despues: FotosEmpleado | null,
) {
  if (!antes) return;
  const quedan = new Set(Object.values(despues ?? {}).filter(Boolean));
  const viejas = Object.values(antes).filter((r): r is string => Boolean(r) && !quedan.has(r!));
  if (viejas.length) await supabase.storage.from(BUCKET_EMPLEADOS).remove(viejas);
}

async function fotosGuardadas(supabase: Awaited<ReturnType<typeof crearClienteServidor>>, id: string) {
  const { data } = await supabase.from("empleados").select(CAMPOS_FOTO.join(", ")).eq("id", id).maybeSingle();
  return (data as Partial<FotosEmpleado> | null) ?? null;
}

function explicar(error: { code?: string; message?: string }): string {
  if (esTablaFaltante(error)) return "Falta crear la tabla de empleados en Supabase (mirá las instrucciones en la lista).";
  if (error.code === "23505") {
    return error.message?.includes("email") ? "Ya hay un empleado con ese email." : "Ya hay un empleado con ese DNI.";
  }
  if (error.code === "23503") return "No se puede borrar: el empleado ya figura en planillas o multas. Desactivalo.";
  if (error.code === "23514") return "Hay un dato que no es válido. Revisá el email y el DNI.";
  return "No se pudo guardar. Probá de nuevo en un momento.";
}

/** Crea (sin id) o actualiza (con id) un empleado. */
export async function guardarEmpleado(_previo: EstadoEmpleado, formData: FormData): Promise<EstadoEmpleado> {
  const yo = await requerirAdmin();
  if (MODO_DEMO) return { error: "En el modo demo no se guarda nada." };

  const id = String(formData.get("id") ?? "");
  if (id && !RE_UUID.test(id)) return { error: "Empleado no válido." };
  const validacion = validarEmpleado(formData);
  if ("error" in validacion) return { error: validacion.error };

  const { datos, fotos } = validacion;
  const conFotos = fotos !== null && Object.values(fotos).some(Boolean);
  const supabase = await crearClienteServidor();

  if (id) {
    const antes = fotos ? await fotosGuardadas(supabase, id) : null;
    const cambios = { ...datos, updated_by: yo.id };
    let { error } = await supabase.from("empleados").update({ ...cambios, ...fotos }).eq("id", id);
    if (error && faltanColumnasFotos(error)) {
      if (conFotos) return { error: MENSAJE_SIN_FOTOS };
      ({ error } = await supabase.from("empleados").update(cambios).eq("id", id));
    }
    if (error) return { error: explicar(error) };
    await borrarFotosViejas(supabase, antes, fotos);
    datosCambiaron();
    return { ok: "Cambios guardados." };
  }

  let { error } = await supabase.from("empleados").insert({ ...datos, ...fotos });
  if (error && faltanColumnasFotos(error)) {
    if (conFotos) return { error: MENSAJE_SIN_FOTOS };
    ({ error } = await supabase.from("empleados").insert(datos));
  }
  if (error) return { error: explicar(error) };
  datosCambiaron();
  redirect("/empleados?creado=1");
}

/**
 * Alta rápida con solo el nombre, desde la carga de planillas (un camarógrafo
 * que no estaba en la lista). El resto de los datos se completa en Empleados.
 */
export async function crearEmpleadoRapido(nombre: string): Promise<{ empleado: NombreEmpleado } | { error: string }> {
  // Sin redirigir: quien carga planillas no pierde lo que está haciendo.
  if ((await obtenerUsuario()).rol !== "admin") return { error: "Solo un administrador puede crear empleados." };
  const limpio = String(nombre ?? "").replace(/\s+/g, " ").trim();
  if (limpio.length < 2 || limpio.length > 120 || !/\p{L}/u.test(limpio)) return { error: "Poné el nombre del empleado." };
  if (MODO_DEMO) return { error: "En el modo demo no se guarda nada." };

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.from("empleados").insert({ nombre: limpio }).select("id, nombre").single();
  if (error || !data) return { error: error ? explicar(error) : "No se pudo guardar. Probá de nuevo en un momento." };
  datosCambiaron();
  return { empleado: { id: data.id, nombre: data.nombre } };
}

export async function eliminarEmpleado(_previo: EstadoEmpleado, formData: FormData): Promise<EstadoEmpleado> {
  await requerirAdmin();
  if (MODO_DEMO) return { error: "En el modo demo no se borra nada." };
  const id = String(formData.get("id") ?? "");
  if (!RE_UUID.test(id)) return { error: "Empleado no válido." };

  const supabase = await crearClienteServidor();
  const antes = await fotosGuardadas(supabase, id);
  const { error } = await supabase.from("empleados").delete().eq("id", id);
  if (error) return { error: explicar(error) };
  await borrarFotosViejas(supabase, antes, null);
  datosCambiaron();
  redirect("/empleados?borrado=1");
}

type FilaFicha = Partial<FotosEmpleado> & {
  id: string;
  nombre: string;
  email: string | null;
  telefono: string | null;
  dni: string | null;
  nacionalidad: string | null;
  fecha_nacimiento: string | null;
  licencia_numero: string | null;
  licencia_categoria: string | null;
  licencia_vencimiento: string | null;
};

const TITULOS_FOTO: Record<(typeof CAMPOS_FOTO)[number], string> = {
  dni_frente: "DNI · frente",
  dni_dorso: "DNI · dorso",
  licencia_frente: "Licencia de conducir · frente",
  licencia_dorso: "Licencia de conducir · dorso",
};

/**
 * Todo lo que va en la ficha de cada empleado (para el PDF o el JPG que se
 * arma en el navegador), con enlaces a las fotos que vencen en 10 minutos.
 */
export async function datosFichas(ids: string[]): Promise<{ fichas: DatosFicha[] } | { error: string }> {
  await requerirAdmin();
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 100 || !ids.every((id) => typeof id === "string" && RE_UUID.test(id))) {
    return { error: "Elegí entre 1 y 100 empleados." };
  }
  if (MODO_DEMO) return { error: "En el modo demo no hay fichas." };

  const supabase = await crearClienteServidor();
  const columnas = "id, nombre, email, telefono, dni, nacionalidad, fecha_nacimiento, licencia_numero, licencia_categoria, licencia_vencimiento";
  const consulta = (c: string) => supabase.from("empleados").select(c).in("id", ids);
  let { data, error } = await consulta(`${columnas}, ${CAMPOS_FOTO.join(", ")}`);
  // Sin la migración de fotos todavía: la ficha sale sin fotos.
  if (faltanColumnasFotos(error)) ({ data, error } = await consulta(columnas));
  if (error || !data) return { error: "No se pudieron traer los datos. Probá de nuevo." };
  const filas = data as unknown as FilaFicha[];

  const rutas = filas.flatMap((f) => CAMPOS_FOTO.flatMap((c) => f[c] ?? []));
  const enlaces = new Map<string, string>();
  if (rutas.length) {
    const { data: firmadas } = await supabase.storage.from(BUCKET_EMPLEADOS).createSignedUrls(rutas, 600);
    for (const d of firmadas ?? []) if (d.path && d.signedUrl) enlaces.set(d.path, d.signedUrl);
  }

  const porId = new Map(filas.map((f) => [f.id, f]));
  const fichas = ids.flatMap((id): DatosFicha[] => {
    const f = porId.get(id);
    if (!f) return [];
    return [
      {
        nombre: f.nombre,
        campos: [
          { etiqueta: "DNI", valor: formatearDni(f.dni) },
          { etiqueta: "Fecha de nacimiento", valor: formatearFechaSola(f.fecha_nacimiento) },
          { etiqueta: "Nacionalidad", valor: f.nacionalidad ?? "" },
          { etiqueta: "Teléfono", valor: f.telefono ?? "" },
          { etiqueta: "Email", valor: f.email ?? "", ancho: 2 },
          { etiqueta: "Licencia de conducir", valor: f.licencia_numero ?? "" },
          { etiqueta: "Categoría", valor: f.licencia_categoria ?? "" },
          { etiqueta: "Vencimiento de la licencia", valor: formatearFechaSola(f.licencia_vencimiento) },
        ],
        fotos: CAMPOS_FOTO.flatMap((c) => {
          const url = f[c] ? enlaces.get(f[c]!) : undefined;
          return url ? [{ titulo: TITULOS_FOTO[c], url }] : [];
        }),
      },
    ];
  });
  return { fichas };
}
