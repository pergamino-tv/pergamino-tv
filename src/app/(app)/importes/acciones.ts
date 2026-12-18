"use server";

import { cookies } from "next/headers";
import { obtenerUsuario } from "@/lib/auth";
import { MAX_CLAVE } from "@/lib/borrar";
import { MODO_DEMO } from "@/lib/demo/modo";
import { COOKIE_IMPORTES, DURACION_IMPORTES } from "@/lib/importes";
import { crearClienteServidor } from "@/lib/supabase/server";

/** Con la contraseña de administrador, muestra los importes del km adicional por 12 horas. */
export async function desbloquearImportes(clave: string): Promise<{ ok: true } | { error: string }> {
  await obtenerUsuario();
  if (typeof clave !== "string" || !clave.trim() || clave.length > MAX_CLAVE) return { error: "Escribí la contraseña." };
  if (MODO_DEMO) return { error: "En el modo demo no hay importes." };
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("desbloquear_importes", { p_clave: clave });
  if (error || typeof data !== "string") {
    if (error?.code === "PTV03") {
      await new Promise((r) => setTimeout(r, 800));
      return { error: "La contraseña no es correcta." };
    }
    if (error?.code === "PTV02") return { error: "Todavía no se fijó la contraseña (falta un paso en Supabase)." };
    if (error?.code === "PGRST202" || error?.code === "42883") return { error: "Falta preparar los importes en Supabase (la migración tarifa_km)." };
    console.error("desbloquearImportes:", error);
    return { error: "No se pudo comprobar la contraseña. Probá de nuevo." };
  }
  (await cookies()).set(COOKIE_IMPORTES, data, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: DURACION_IMPORTES });
  return { ok: true };
}

/** Vuelve a ocultar los importes en este dispositivo. */
export async function ocultarImportes(): Promise<void> {
  await obtenerUsuario();
  const almacen = await cookies();
  const token = almacen.get(COOKIE_IMPORTES)?.value;
  if (token && !MODO_DEMO) {
    const supabase = await crearClienteServidor();
    await supabase.rpc("bloquear_importes", { p_token: token });
  }
  almacen.delete(COOKIE_IMPORTES);
}
