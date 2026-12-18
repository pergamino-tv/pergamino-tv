/**
 * Borrar multas y planillas con la contraseña de administrador.
 * La contraseña se comprueba en la base (cifrada), nunca en el código.
 */
export type ResultadoBorrar = { borradas: number } | { error: string };

export const MAX_CLAVE = 200;

/** Errores de borrar_multas() y borrar_planillas(), en palabras. */
export function mensajeErrorBorrar(error: { code?: string; message?: string }, que: "multas" | "planillas"): string {
  switch (error.code) {
    case "PTV03":
      return "La contraseña no es correcta.";
    case "PTV02":
      return "Todavía no se fijó la contraseña para borrar (falta un paso en Supabase).";
    case "42501":
      return `No tenés permiso para borrar ${que}.`;
    case "P0002":
      return `Las ${que} elegidas ya no existen. Actualizá la página.`;
    case "PGRST202":
    case "42883":
      return "Falta preparar el borrado en Supabase (la migración multas_responsables_y_borrar).";
    default:
      return `No se pudieron borrar las ${que}. Probá de nuevo.`;
  }
}
