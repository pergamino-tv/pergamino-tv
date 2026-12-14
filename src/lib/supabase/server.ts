import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabaseClavePublica, supabaseUrl } from "@/lib/env";
import { ajustarOpcionesSupabase, COOKIE_MODO, leerModo, type ModoSesion } from "@/lib/sesion";

/**
 * Cliente de Supabase con la sesión del usuario (respeta RLS).
 * `modo` se pasa solo al ingresar; si no, se lee de la cookie.
 */
export async function crearClienteServidor(modoAlIngresar?: ModoSesion) {
  const cookieStore = await cookies();
  const modo = modoAlIngresar ?? leerModo(cookieStore.get(COOKIE_MODO)?.value);
  return createServerClient(supabaseUrl(), supabaseClavePublica(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, ajustarOpcionesSupabase(options, modo)),
          );
        } catch {
          // Llamado desde un Server Component: no puede escribir cookies.
          // No pasa nada, el proxy ya renueva la sesión en cada pedido.
        }
      },
    },
  });
}
