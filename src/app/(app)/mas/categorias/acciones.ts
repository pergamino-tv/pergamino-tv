"use server";

import { requerirAdmin } from "@/lib/auth";
import { datosCambiaron } from "@/lib/cache";
import { MODO_DEMO } from "@/lib/demo/modo";
import { crearClienteServidor } from "@/lib/supabase/server";

export type EstadoCategoria = { ok?: string; error?: string };

const RE_PREFIJO = /^[A-Z0-9]{1,10}$/;

function leer(formData: FormData) {
  const prefijo = String(formData.get("prefijo") ?? "").trim().toUpperCase();
  const nombre = String(formData.get("nombre") ?? "").trim().replace(/\s+/g, " ").slice(0, 60);
  const ordenTexto = String(formData.get("orden") ?? "").trim();
  const orden = ordenTexto === "" ? null : Number(ordenTexto);
  return { prefijo, nombre, orden };
}

export async function crearCategoria(_previo: EstadoCategoria, formData: FormData): Promise<EstadoCategoria> {
  await requerirAdmin();
  if (MODO_DEMO) return { error: "En el modo demo no se guarda nada." };
  const { prefijo, nombre } = leer(formData);
  if (!RE_PREFIJO.test(prefijo)) return { error: "El prefijo va en mayúsculas, sin espacios ni guiones (ej. DRON)." };
  if (!nombre) return { error: "Poné el nombre de la categoría." };

  const supabase = await crearClienteServidor();
  const { data: ultima } = await supabase.from("categorias").select("orden").order("orden", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("categorias").insert({ prefijo, nombre, orden: (ultima?.orden ?? 0) + 1 });
  if (error) return { error: error.code === "23505" ? `Ya existe la categoría ${prefijo}.` : "No se pudo crear. Probá de nuevo." };
  datosCambiaron();
  return { ok: `Listo: los equipos nuevos de ${nombre} van a ser ${prefijo}-01, ${prefijo}-02…` };
}

export async function guardarCategoria(_previo: EstadoCategoria, formData: FormData): Promise<EstadoCategoria> {
  await requerirAdmin();
  if (MODO_DEMO) return { error: "En el modo demo no se guarda nada." };
  const { prefijo, nombre, orden } = leer(formData);
  if (!RE_PREFIJO.test(prefijo)) return { error: "Categoría no válida." };
  if (!nombre) return { error: "El nombre no puede quedar vacío." };
  if (orden !== null && (!Number.isInteger(orden) || orden < 0 || orden > 9999)) return { error: "El orden es un número entero." };

  const supabase = await crearClienteServidor();
  const { error } = await supabase
    .from("categorias")
    .update({ nombre, ...(orden !== null ? { orden } : {}) })
    .eq("prefijo", prefijo);
  if (error) return { error: "No se pudo guardar. Probá de nuevo." };
  datosCambiaron();
  return { ok: "Guardado." };
}

export async function borrarCategoria(_previo: EstadoCategoria, formData: FormData): Promise<EstadoCategoria> {
  await requerirAdmin();
  if (MODO_DEMO) return { error: "En el modo demo no se borra nada." };
  const { prefijo } = leer(formData);
  if (!RE_PREFIJO.test(prefijo)) return { error: "Categoría no válida." };

  const supabase = await crearClienteServidor();
  const { error } = await supabase.from("categorias").delete().eq("prefijo", prefijo);
  if (error) {
    return { error: error.code === "23503" ? "No se puede borrar: hay equipos de esta categoría." : "No se pudo borrar." };
  }
  datosCambiaron();
  return { ok: `Se borró ${prefijo}.` };
}
