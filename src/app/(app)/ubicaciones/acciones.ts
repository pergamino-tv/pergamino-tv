"use server";

import { requerirAdmin } from "@/lib/auth";
import { datosCambiaron } from "@/lib/cache";
import { MODO_DEMO } from "@/lib/demo/modo";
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
  const { datos } = validacion;

  const supabase = await crearClienteServidor();
  const { data: actual } = await supabase.from("ubicaciones").select("codigo, tipo").eq("id", id).maybeSingle();
  if (!actual || actual.tipo === "deposito") return { error: "Móvil no válido." };

  const { error } = await supabase
    .from("ubicaciones")
    .update({ ...datos, nombre: datos.patente ? `${actual.codigo} - ${datos.patente}` : actual.codigo })
    .eq("id", id);
  if (error) {
    if (error.code === "PGRST204" || error.code === "42703") {
      return { error: "Falta preparar la base para estos datos: corré la migración de móviles en Supabase." };
    }
    return { error: "No se pudo guardar. Probá de nuevo." };
  }
  datosCambiaron();
  return { ok: "Datos guardados." };
}
