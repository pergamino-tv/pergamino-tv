/** Reglas de los datos de productos (las usa el formulario y el servidor). */

import { ESTADOS, type EstadoProducto } from "@/lib/tipos";

export const RE_SKU = /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/;
const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type DatosProducto = {
  prefijo: string;
  /** null: se asigna el siguiente de la categoría. */
  sku: string | null;
  marca: string | null;
  modelo: string | null;
  descripcion: string | null;
  numero_serie: string | null;
  estado: EstadoProducto;
  notas: string | null;
  /** Solo al crear (después cambia con traslados). */
  ubicacion_id: string | null;
};

function texto(formData: FormData, campo: string, max: number): string | null {
  const valor = String(formData.get(campo) ?? "").trim().replace(/\s+/g, " ");
  return valor ? valor.slice(0, max) : null;
}

/** Valida y limpia lo que llega del formulario de producto. */
export function validarProducto(formData: FormData, { alta }: { alta: boolean }): { datos: DatosProducto } | { error: string } {
  const prefijo = texto(formData, "prefijo", 20)?.toUpperCase() ?? "";
  if (!/^[A-Z0-9]+$/.test(prefijo)) return { error: "Elegí la categoría." };

  const sku = texto(formData, "sku", 30)?.toUpperCase().replace(/\s+/g, "") ?? null;
  if (sku && !RE_SKU.test(sku)) return { error: "El SKU solo puede tener letras, números y guiones (ej. CAM-11)." };

  const estado = String(formData.get("estado") ?? "operativo") as EstadoProducto;
  if (!(estado in ESTADOS)) return { error: "Elegí un estado válido." };

  const ubicacion = String(formData.get("ubicacion_id") ?? "");
  if (alta && !RE_UUID.test(ubicacion)) return { error: "Elegí dónde está el equipo." };

  return {
    datos: {
      prefijo,
      sku,
      marca: texto(formData, "marca", 80),
      modelo: texto(formData, "modelo", 80),
      descripcion: String(formData.get("descripcion") ?? "").trim().slice(0, 1000) || null,
      numero_serie: texto(formData, "numero_serie", 80),
      estado,
      notas: String(formData.get("notas") ?? "").trim().slice(0, 2000) || null,
      ubicacion_id: alta ? ubicacion : null,
    },
  };
}

/** Siguiente SKU libre de una categoría: CAM-01…CAM-10 → CAM-11 (con al menos 2 dígitos). */
export function siguienteSku(prefijo: string, existentes: string[]): string {
  const re = new RegExp(`^${prefijo}-(\\d+)$`);
  let mayor = 0;
  for (const sku of existentes) {
    const m = re.exec(sku);
    if (m) mayor = Math.max(mayor, Number(m[1]));
  }
  return `${prefijo}-${String(mayor + 1).padStart(2, "0")}`;
}
