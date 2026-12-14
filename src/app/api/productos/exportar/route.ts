import * as XLSX from "xlsx";
import { requerirAdmin } from "@/lib/auth";
import { productosParaExportar } from "@/lib/datos";
import { compararSku, fechaYHora } from "@/lib/formato";
import { ESTADOS } from "@/lib/tipos";

const COLUMNAS = ["SKU", "Categoría", "Marca", "Modelo", "Descripción", "N° de serie", "Estado", "Ubicación", "Notas"];

/** Inventario completo en Excel (con ?modelo=1, la planilla vacía para importar). */
export async function GET(request: Request) {
  await requerirAdmin();
  const modelo = new URL(request.url).searchParams.get("modelo") === "1";

  const filas = modelo
    ? [
        ["", "Cámara", "Sony", "PXW-Z190", "Con parasol", "S01-123456", "Operativo", "Oficina", ""],
        ["", "BAT", "Sony", "NP-F970", "", "", "Operativo", "Auto 03", "SKU vacío: se asigna solo"],
      ]
    : (await productosParaExportar())
        .sort((a, b) => compararSku(a.sku, b.sku))
        .map((p) => [p.sku, p.categoria, p.marca, p.modelo, p.descripcion, p.numero_serie, ESTADOS[p.estado], p.ubicacion, p.notas]);

  const hoja = XLSX.utils.aoa_to_sheet([COLUMNAS, ...filas]);
  hoja["!cols"] = [12, 16, 14, 16, 30, 18, 14, 10, 30].map((wch) => ({ wch }));
  hoja["!autofilter"] = { ref: `A1:I${filas.length + 1}` };
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hoja, modelo ? "Equipos" : "Inventario");
  const bytes: Uint8Array = XLSX.write(libro, { type: "array", bookType: "xlsx" });

  const dia = fechaYHora(Date.now()).split(" ")[0].split("/").reverse().map((x) => x.padStart(2, "0")).join("-");
  const nombre = modelo ? "planilla-modelo-equipos.xlsx" : `inventario-pergamino-tv-${dia}.xlsx`;
  return new Response(bytes as BodyInit, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nombre}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
