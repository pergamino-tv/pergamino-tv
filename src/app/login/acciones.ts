"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { conexionSegura, COOKIE_MODO, crearModo, opcionesCookieModo, serializarModo } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";

export type EstadoIngreso = { error: string | null; email?: string; recordar?: boolean };

export async function ingresar(_previo: EstadoIngreso, formData: FormData): Promise<EstadoIngreso> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const recordar = formData.get("recordar") === "on";
  if (!email || !password) return { error: "Completá el email y la contraseña.", email, recordar };

  const modo = crearModo(recordar);
  const supabase = await crearClienteServidor(modo);
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    const mensaje =
      error.code === "invalid_credentials"
        ? "Email o contraseña incorrectos."
        : error.code === "user_banned"
          ? "Tu usuario está desactivado. Hablá con un administrador."
          : "No se pudo ingresar. Probá de nuevo en un momento.";
    return { error: mensaje, email, recordar };
  }
  const seguro = conexionSegura((await headers()).get("x-forwarded-proto"));
  (await cookies()).set(COOKIE_MODO, serializarModo(modo), opcionesCookieModo(modo, seguro));
  redirect("/");
}
