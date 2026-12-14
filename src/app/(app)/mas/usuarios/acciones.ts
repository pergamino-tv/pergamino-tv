"use server";

import { datosCambiaron } from "@/lib/cache";
import { z } from "zod";
import { requerirAdmin } from "@/lib/auth";
import { MODO_DEMO } from "@/lib/demo/modo";
import { crearClienteAdmin } from "@/lib/supabase/admin";

export type EstadoFormulario = { ok?: string; error?: string };

const rol = z.enum(["admin", "operador"]);
const nombre = z.string().trim().min(2, "Poné el nombre y apellido.");

const esquemaNuevo = z.object({
  email: z.email("El email no es válido.").transform((s) => s.trim().toLowerCase()),
  nombre,
  password: z.string().min(8, "La contraseña tiene que tener al menos 8 caracteres."),
  rol,
});

export async function crearUsuario(_previo: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await requerirAdmin();
  if (MODO_DEMO) return { error: "Modo demo: los cambios no se guardan." };
  const datos = esquemaNuevo.safeParse(Object.fromEntries(formData));
  if (!datos.success) return { error: datos.error.issues[0].message };
  const { email, password } = datos.data;

  const admin = crearClienteAdmin();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { nombre: datos.data.nombre },
  });
  if (error) {
    return {
      error: error.code === "email_exists" ? "Ya existe un usuario con ese email." : `No se pudo crear: ${error.message}`,
    };
  }

  const { error: errorPerfil } = await admin
    .from("perfiles")
    .update({ rol: datos.data.rol, nombre: datos.data.nombre })
    .eq("id", data.user.id);
  if (errorPerfil) return { error: `El usuario se creó, pero no se pudo asignar el rol: ${errorPerfil.message}` };

  datosCambiaron();
  return { ok: `Listo: ${email} ya puede ingresar.` };
}

const esquemaEdicion = z.object({
  id: z.uuid(),
  nombre,
  rol,
  activo: z.literal("on").optional(),
  password: z
    .string()
    .optional()
    .transform((s) => s?.trim() || undefined)
    .refine((s) => !s || s.length >= 8, "La contraseña nueva tiene que tener al menos 8 caracteres."),
});

export async function guardarUsuario(_previo: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const yo = await requerirAdmin();
  if (MODO_DEMO) return { error: "Modo demo: los cambios no se guardan." };
  const datos = esquemaEdicion.safeParse(Object.fromEntries(formData));
  if (!datos.success) return { error: datos.error.issues[0].message };
  const { id, password } = datos.data;
  const activo = datos.data.activo === "on";

  if (id === yo.id && (datos.data.rol !== "admin" || !activo)) {
    return { error: "No podés quitarte el rol de admin ni desactivar tu propio usuario." };
  }

  const admin = crearClienteAdmin();
  const { error: errorPerfil } = await admin
    .from("perfiles")
    .update({ nombre: datos.data.nombre, rol: datos.data.rol, activo })
    .eq("id", id);
  if (errorPerfil) return { error: `No se pudo guardar: ${errorPerfil.message}` };

  // Un usuario desactivado queda bloqueado también en el inicio de sesión.
  const { error: errorAuth } = await admin.auth.admin.updateUserById(id, {
    ban_duration: activo ? "none" : "876000h",
    user_metadata: { nombre: datos.data.nombre },
    ...(password ? { password } : {}),
  });
  if (errorAuth) return { error: `Se guardó el perfil, pero falló el acceso: ${errorAuth.message}` };

  datosCambiaron();
  return { ok: password ? "Cambios y contraseña nueva guardados." : "Cambios guardados." };
}
