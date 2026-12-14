import type { FilaEquipo } from "@/components/tabla-equipos";
import { nombreEquipo } from "@/lib/formato";
import type { ProductoLista } from "@/lib/tipos";

/** Arma la fila de la tabla de equipos a partir de un producto. */
export function filaEquipo(p: ProductoLista, categoria: string | undefined, extra: string): FilaEquipo {
  const conMarca = Boolean(p.marca || p.modelo);
  return {
    id: p.id,
    sku: p.sku,
    prefijo: p.prefijo,
    nombre: nombreEquipo(categoria ?? p.prefijo, p.marca, p.modelo),
    detalle: conMarca ? (categoria ?? null) : null,
    serie: p.numero_serie,
    estado: p.estado,
    extra,
  };
}
