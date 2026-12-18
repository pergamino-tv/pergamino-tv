import "server-only";
import { cookies } from "next/headers";
import { MODO_DEMO } from "@/lib/demo/modo";
import { obtenerUsuario } from "@/lib/auth";
import type { TarifaKm } from "@/lib/planillas";
import { crearClienteServidor } from "@/lib/supabase/server";

/** Cookie con el permiso de 12 horas para ver los importes (la base guarda solo su hash). */
export const COOKIE_IMPORTES = "ptv_importes";
export const DURACION_IMPORTES = 12 * 60 * 60;

export type Importes = {
  /** Las tarifas del km adicional, o null si este usuario no puede verlas. */
  tarifas: TarifaKm[] | null;
  /** Mostrar el botón "Ver / Ocultar importes": no para los administradores, que los ven siempre. */
  boton: boolean;
};

/**
 * Las tarifas del km adicional: los administradores las ven siempre; los demás,
 * después de poner la contraseña (permiso de 12 horas en una cookie). Sin
 * caché: depende del usuario y del permiso.
 */
export async function importesVisibles(): Promise<Importes> {
  if (MODO_DEMO) return { tarifas: null, boton: true };
  const [usuario, guardado] = await Promise.all([obtenerUsuario(), cookies()]);
  const admin = usuario.rol === "admin";
  const cookie = guardado.get(COOKIE_IMPORTES)?.value;
  const token = cookie && /^[0-9a-f]{64}$/.test(cookie) ? cookie : null;
  // Sin permiso, solo vale la pena preguntar si es administrador.
  if (!token && !admin) return { tarifas: null, boton: true };
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("tarifas_km", { p_token: token });
  if (error) {
    if (error.code !== "PGRST202") console.error("importesVisibles:", error);
    return { tarifas: null, boton: true };
  }
  const tarifas = Array.isArray(data) ? (data as { desde: string; valor: number | string }[]).map((t) => ({ desde: String(t.desde).slice(0, 10), valor: Number(t.valor) })) : null;
  // Si el administrador no las recibe (falta la migración), le queda el botón.
  return { tarifas, boton: !(admin && tarifas) };
}
