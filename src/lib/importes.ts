import "server-only";
import { cookies } from "next/headers";
import { MODO_DEMO } from "@/lib/demo/modo";
import type { TarifaKm } from "@/lib/planillas";
import { crearClienteServidor } from "@/lib/supabase/server";

/** Cookie con el permiso de 12 horas para ver los importes (la base guarda solo su hash). */
export const COOKIE_IMPORTES = "ptv_importes";
export const DURACION_IMPORTES = 12 * 60 * 60;

/**
 * Las tarifas del km adicional si este usuario desbloqueó los importes con la
 * contraseña; null si no (o si vencieron). Sin caché: depende del permiso.
 */
export async function tarifasDesbloqueadas(): Promise<TarifaKm[] | null> {
  if (MODO_DEMO) return null;
  const token = (await cookies()).get(COOKIE_IMPORTES)?.value;
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("tarifas_km", { p_token: token });
  if (error) {
    if (error.code !== "PGRST202") console.error("tarifasDesbloqueadas:", error);
    return null;
  }
  if (!Array.isArray(data)) return null;
  return (data as { desde: string; valor: number | string }[]).map((t) => ({ desde: String(t.desde).slice(0, 10), valor: Number(t.valor) }));
}
