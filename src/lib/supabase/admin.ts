import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "@/lib/env";

/**
 * Cliente con la clave secreta: se saltea RLS. Usar solo en el servidor y
 * después de verificar que quien llama es admin.
 */
export function crearClienteAdmin() {
  const clave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!clave) throw new Error("Falta SUPABASE_SERVICE_ROLE_KEY en las variables de entorno.");
  return createClient(supabaseUrl(), clave, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
