import "server-only";
import { updateTag } from "next/cache";

/** Etiqueta de todas las lecturas de la base (src/lib/datos.ts). */
export const TAG_DATOS = "datos";

/**
 * Llamar desde cada acción que modifica la base: borra las páginas
 * precargadas en el navegador para que se vea el cambio enseguida.
 */
export function datosCambiaron() {
  updateTag(TAG_DATOS);
}
