import "server-only";
import { cache } from "react";
import { cacheLife } from "next/cache";
import { redirect } from "next/navigation";
import { PERFILES_DEMO } from "@/lib/demo/datos";
import { MODO_DEMO } from "@/lib/demo/modo";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { Rol } from "@/lib/tipos";

export type Usuario = { id: string; email: string; nombre: string; rol: Rol };

/**
 * Verifica la sesión (la firma del token se controla acá mismo, sin ir a
 * Supabase) y trae el perfil. Va en una caché privada de la sesión para que
 * las páginas puedan precargarse con su contenido: el proxy igual revisa y
 * renueva la sesión en cada pedido antes de llegar acá.
 */
async function leerSesion(): Promise<(Usuario & { activo: boolean }) | null> {
  "use cache: private";
  cacheLife("app");
  const supabase = await crearClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  if (!id) return null;

  const { data: perfil } = await supabase
    .from("perfiles")
    .select("id, email, nombre, rol, activo")
    .eq("id", id)
    .maybeSingle();
  if (!perfil) return { id, email: "", nombre: "", rol: "operador", activo: false };
  return { id: perfil.id, email: perfil.email, nombre: perfil.nombre, rol: perfil.rol, activo: perfil.activo };
}

/** Usuario identificado y activo. Si no hay sesión, manda al login. */
export const obtenerUsuario = cache(async (): Promise<Usuario> => {
  if (MODO_DEMO) {
    const { id, email, nombre, rol } = PERFILES_DEMO[0];
    return { id, email, nombre, rol };
  }
  const sesion = await leerSesion();
  if (!sesion) redirect("/login");
  if (!sesion.activo) redirect("/auth/salir?motivo=inactivo");
  const { id, email, nombre, rol } = sesion;
  return { id, email, nombre, rol };
});

export async function requerirAdmin(): Promise<Usuario> {
  const usuario = await obtenerUsuario();
  if (usuario.rol !== "admin") redirect("/");
  return usuario;
}
