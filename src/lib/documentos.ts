/** Fotos de documentos de empleados (las usa el navegador y el servidor). */

export type TipoDocumento = "dni" | "licencia";
export type LadoDocumento = "frente" | "dorso";

export const CAMPOS_FOTO = ["dni_frente", "dni_dorso", "licencia_frente", "licencia_dorso"] as const;
export type CampoFoto = (typeof CAMPOS_FOTO)[number];
export type FotosEmpleado = Record<CampoFoto, string | null>;

export const BUCKET_EMPLEADOS = "empleados";

/** Mismo formato que exige la base: <carpeta>/<tipo>-<lado>-<ms>.jpg */
const RE_RUTA = /^[0-9a-f-]{36}\/(dni|licencia)-(frente|dorso)-\d{13}\.jpg$/;
export const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function campoFoto(tipo: TipoDocumento, lado: LadoDocumento): CampoFoto {
  return `${tipo}_${lado}`;
}

export function rutaDocumento(carpeta: string, tipo: TipoDocumento, lado: LadoDocumento, ms: number): string {
  return `${carpeta.toLowerCase()}/${tipo}-${lado}-${ms}.jpg`;
}

/** ¿La ruta es una foto de ese tipo y lado? */
export function rutaValida(ruta: string, tipo?: TipoDocumento, lado?: LadoDocumento): boolean {
  const m = RE_RUTA.exec(ruta);
  if (!m) return false;
  return (!tipo || m[1] === tipo) && (!lado || m[2] === lado);
}

export const NOMBRE_DOCUMENTO: Record<TipoDocumento, string> = { dni: "DNI", licencia: "licencia de conducir" };
