import "server-only";
import { cacheLife } from "next/cache";

/**
 * La hora del pedido (ms), tomada dentro de una caché privada de la sesión.
 * Leer la hora suelta en una página la saca de la precarga (y cada clic
 * esperaría al servidor); así, en cambio, la página se precarga entera.
 * Puede quedar unos minutos atrasada en el navegador: alcanza para
 * "Hoy/Ayer", el saludo o el aviso de vencimientos.
 */
export async function ahora(): Promise<number> {
  "use cache: private";
  cacheLife("app");
  return Date.now();
}
