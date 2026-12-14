"use server";

import { redirect } from "next/navigation";
import { requerirAdmin } from "@/lib/auth";
import { datosCambiaron } from "@/lib/cache";
import { MODO_DEMO } from "@/lib/demo/modo";
import { hoyISO } from "@/lib/formato";
import { validarMantenimiento } from "@/lib/mantenimiento";
import { crearClienteServidor } from "@/lib/supabase/server";
import { validarVehiculo } from "@/lib/vehiculos";

export type EstadoVehiculo = { ok?: string; error?: string };

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Guarda los datos de un vehículo (patente, seguro, VTV, vencimientos…). */
export async function guardarVehiculo(_previo: EstadoVehiculo, formData: FormData): Promise<EstadoVehiculo> {
  await requerirAdmin();
  if (MODO_DEMO) return { error: "En el modo demo no se guarda nada." };
  const id = String(formData.get("id") ?? "");
  if (!RE_UUID.test(id)) return { error: "Móvil no válido." };
  const validacion = validarVehiculo(formData, new Date().getFullYear());
  if ("error" in validacion) return validacion;
  const { datos, km } = validacion;

  const supabase = await crearClienteServidor();
  const { data: actual } = await supabase.from("ubicaciones").select("codigo, tipo").eq("id", id).maybeSingle();
  if (!actual || actual.tipo === "deposito") return { error: "Móvil no válido." };

  // Un km cargado a mano vale desde hoy, hasta que llegue una planilla posterior.
  const kmManual = km != null ? { km_actual: km, km_actual_fecha: hoyISO(Date.now()), km_actual_origen: "manual" } : {};
  const { error } = await supabase
    .from("ubicaciones")
    .update({ ...datos, ...kmManual, nombre: datos.patente ? `${actual.codigo} - ${datos.patente}` : actual.codigo })
    .eq("id", id);
  if (error) {
    if (error.code === "PGRST204" || error.code === "42703") {
      return { error: "Falta preparar la base para estos datos: corré en Supabase las migraciones pendientes (están en el README)." };
    }
    return { error: "No se pudo guardar. Probá de nuevo." };
  }
  datosCambiaron();
  return { ok: "Datos guardados." };
}

export type EstadoMantenimiento = { error?: string };

const MENSAJE_SIN_TABLA = "Falta preparar la base para el mantenimiento: corré la migración de mantenimiento en Supabase.";

/**
 * Guarda un service, un cambio de cubiertas o una reparación (nuevo o editado).
 * Si es un service con el próximo cargado, actualiza también el próximo service del móvil.
 */
export async function guardarMantenimiento(_previo: EstadoMantenimiento, formData: FormData): Promise<EstadoMantenimiento> {
  const usuario = await requerirAdmin();
  if (MODO_DEMO) return { error: "En el modo demo no se guarda nada." };
  const movil = String(formData.get("ubicacion_id") ?? "");
  const id = String(formData.get("id") ?? "");
  if (!RE_UUID.test(movil) || (id && !RE_UUID.test(id))) return { error: "Móvil no válido." };
  const validacion = validarMantenimiento(formData, hoyISO(Date.now()));
  if ("error" in validacion) return validacion;
  const { datos, proximo } = validacion;

  const supabase = await crearClienteServidor();
  const { data: ubicacion } = await supabase.from("ubicaciones").select("tipo").eq("id", movil).maybeSingle();
  if (!ubicacion || ubicacion.tipo === "deposito") return { error: "Móvil no válido." };

  const { data, error } = id
    ? await supabase.from("mantenimientos").update({ ...datos, updated_by: usuario.id }).eq("id", id).eq("ubicacion_id", movil).select("id").maybeSingle()
    : await supabase.from("mantenimientos").insert({ ...datos, ubicacion_id: movil }).select("id").single();
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return { error: MENSAJE_SIN_TABLA };
    console.error("guardarMantenimiento:", error);
    return { error: "No se pudo guardar. Probá de nuevo." };
  }
  if (!data) return { error: "Ese registro ya no existe." };

  if (proximo) {
    const { error: e2 } = await supabase.from("ubicaciones").update(proximo).eq("id", movil);
    if (e2) {
      console.error("guardarMantenimiento (próximo service):", e2);
      datosCambiaron();
      return { error: "Se guardó el service, pero no el próximo. Cargalo en los datos del móvil." };
    }
  }
  datosCambiaron();
  redirect(`/ubicaciones/${movil}#mantenimiento`);
}

/** Borra un registro de mantenimiento. */
export async function borrarMantenimiento(_previo: EstadoMantenimiento, formData: FormData): Promise<EstadoMantenimiento> {
  await requerirAdmin();
  if (MODO_DEMO) return { error: "En el modo demo no se borra nada." };
  const movil = String(formData.get("ubicacion_id") ?? "");
  const id = String(formData.get("id") ?? "");
  if (!RE_UUID.test(movil) || !RE_UUID.test(id)) return { error: "Registro no válido." };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.from("mantenimientos").delete().eq("id", id).eq("ubicacion_id", movil);
  if (error) {
    console.error("borrarMantenimiento:", error);
    return { error: "No se pudo borrar. Probá de nuevo." };
  }
  datosCambiaron();
  redirect(`/ubicaciones/${movil}#mantenimiento`);
}
