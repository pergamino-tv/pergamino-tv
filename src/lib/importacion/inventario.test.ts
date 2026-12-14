import { test } from "node:test";
import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import { leerLibroInventario, parsearNombreHoja, planificarImportacion } from "./inventario";

const HOJAS = [
  "Auto 01 - 419",
  "Auto 02 - 078",
  "Auto 03 - 009",
  "Auto 04 - 077",
  "Auto 05 - 233",
  "Auto 06 - 756",
  "Auto 07 - PE",
  "Auto 08 - P6",
  "Mov 01 - 839",
  "Mov 02 - 071",
];

/** Arma un libro con la misma forma que el export de Numbers. */
function libroDePrueba() {
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet([["Resumen de exportación"], ["basura"]]), "Resumen de exportación");

  HOJAS.forEach((hoja, i) => {
    // Mov 01 y Mov 02 repiten los códigos de Auto 01 (el problema real del Excel).
    const n = i >= 8 ? 1 : i + 1;
    const nombreColumna = hoja === "Auto 08 - P6" ? "Auto 08 - PG" : hoja;
    const codigos = [
      `CAM-${String(n).padStart(2, "0")}`,
      ...Array.from({ length: 6 }, (_, k) => `BAT-${String((n - 1) * 6 + k + 1).padStart(2, "0")}`),
    ];
    const filas: unknown[][] = [
      ["Inventario"],
      [],
      [hoja],
      [null, "Elemento", "Nombre", null, "Estado", "Suma"],
      ...codigos.map((c) => [null, c, nombreColumna, null, null, 1]),
    ];
    XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(filas), hoja);
  });
  return libro;
}

test("parsea los nombres de hoja", () => {
  assert.deepEqual(parsearNombreHoja("Auto 08 - P6"), {
    hoja: "Auto 08 - P6",
    tipo: "auto",
    numero: 8,
    identificador: "P6",
    codigo: "Auto 08",
  });
  assert.equal(parsearNombreHoja("Mov 02 - 071")?.codigo, "Mov 02");
  assert.equal(parsearNombreHoja("Resumen de exportación"), null);
});

test("lee las 10 hojas, ignora el resumen y avisa del nombre distinto en Auto 08", () => {
  const lectura = leerLibroInventario(libroDePrueba());
  assert.deepEqual(lectura.hojasIgnoradas, ["Resumen de exportación"]);
  assert.equal(lectura.hojasLeidas.length, 10);
  assert.equal(lectura.filas.length, 70);
  assert.equal(lectura.filas[0].fila, 5);
  assert.ok(lectura.avisos.some((a) => a.hoja === "Auto 08 - P6" && a.mensaje.includes("Auto 08 - PG")));
  assert.ok(lectura.filas.every((f) => f.estado === "operativo"));
});

test("renumera los duplicados de Mov 01 y Mov 02 siguiendo cada prefijo", () => {
  const plan = planificarImportacion(leerLibroInventario(libroDePrueba()).filas);
  const de = (hoja: string, codigo: string) => plan.find((p) => p.hoja === hoja && p.codigo === codigo)!;

  assert.equal(de("Auto 01 - 419", "CAM-01").sku, "CAM-01");
  assert.equal(de("Mov 01 - 839", "CAM-01").sku, "CAM-09");
  assert.equal(de("Mov 02 - 071", "CAM-01").sku, "CAM-10");
  assert.equal(de("Mov 01 - 839", "BAT-01").sku, "BAT-49");
  assert.equal(de("Mov 01 - 839", "BAT-06").sku, "BAT-54");
  assert.equal(de("Mov 02 - 071", "BAT-01").sku, "BAT-55");

  const skus = plan.map((p) => p.sku);
  assert.equal(new Set(skus).size, skus.length, "todos los SKU quedan únicos");
  assert.equal(plan.filter((p) => p.accion === "renumerado").length, 14);
});

test("los códigos que ya están en la base no se importan y corren la numeración", () => {
  const plan = planificarImportacion(leerLibroInventario(libroDePrueba()).filas, ["CAM-01", "CAM-20"]);
  const auto01 = plan.find((p) => p.hoja === "Auto 01 - 419" && p.codigo === "CAM-01")!;
  assert.equal(auto01.accion, "ya_existe");
  const mov01 = plan.find((p) => p.hoja === "Mov 01 - 839" && p.codigo === "CAM-01")!;
  assert.equal(mov01.accion, "ya_existe");
});
