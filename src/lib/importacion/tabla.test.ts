import assert from "node:assert/strict";
import { test } from "node:test";
import * as XLSX from "xlsx";
import { leerArchivo, planificarCarga, resolverUbicacion, type ContextoImportacion } from "./tabla";

const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const ctx: ContextoImportacion = {
  ubicaciones: [
    { id: U(1), tipo: "deposito", codigo: "Oficina", nombre: "Oficina", patente: null },
    { id: U(2), tipo: "auto", codigo: "Auto 01", nombre: "Auto 01 - 419", patente: "419" },
    { id: U(3), tipo: "movil", codigo: "Mov 01", nombre: "Mov 01 - 839", patente: "839" },
  ],
  categorias: [
    { prefijo: "CAM", nombre: "Cámara" },
    { prefijo: "BAT", nombre: "Batería" },
  ],
  productos: [
    { id: U(100), sku: "CAM-01", sku_original: null, prefijo: "CAM", marca: "Sony", modelo: null, descripcion: null, numero_serie: "S1", estado: "operativo", notas: null, ubicacion_id: U(2) },
    { id: U(101), sku: "CAM-02", sku_original: "CAM-01", prefijo: "CAM", marca: null, modelo: null, descripcion: null, numero_serie: null, estado: "operativo", notas: null, ubicacion_id: U(3) },
    { id: U(102), sku: "BAT-07", sku_original: null, prefijo: "BAT", marca: null, modelo: null, descripcion: null, numero_serie: "B7", estado: "operativo", notas: null, ubicacion_id: U(1) },
  ],
};

function libro(hojas: Record<string, unknown[][]>): Uint8Array {
  const wb = XLSX.utils.book_new();
  for (const [nombre, filas] of Object.entries(hojas)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(filas), nombre);
  return new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" }));
}

test("resolverUbicacion entiende códigos, nombres, patentes y la oficina", () => {
  assert.equal(resolverUbicacion("Auto 1", ctx.ubicaciones), U(2));
  assert.equal(resolverUbicacion("auto01", ctx.ubicaciones), U(2));
  assert.equal(resolverUbicacion("Auto 01 - 419", ctx.ubicaciones), U(2));
  assert.equal(resolverUbicacion("839", ctx.ubicaciones), U(3));
  assert.equal(resolverUbicacion("Depósito", ctx.ubicaciones), U(1));
  assert.equal(resolverUbicacion("Auto 9", ctx.ubicaciones), null);
});

test("lee una tabla con encabezados en castellano (con o sin tildes)", () => {
  const l = leerArchivo(
    libro({ Hoja1: [["Inventario"], ["SKU", "Categoría", "Marca", "N° de serie", "Ubicación"], ["CAM-05", "Cámara", "Sony", "X9", "Auto 01"], [], ["", "BAT", "", "", "oficina"]] }),
    "equipos.xlsx",
  );
  assert.ok(l.ok);
  assert.equal(l.formato, "tabla");
  assert.equal(l.entradas.length, 2);
  assert.deepEqual([l.entradas[0].sku, l.entradas[0].categoria, l.entradas[0].numero_serie, l.entradas[0].fila], ["CAM-05", "Cámara", "X9", 3]);
  assert.deepEqual(l.columnas, ["sku", "categoria", "marca", "numero_serie", "ubicacion"]);
});

test("lee CSV con punto y coma y en Windows-1252", () => {
  const texto = "Código;Categoría;Ubicación\nCAM-09;Cámara;Mov 1\n";
  const bytes = new Uint8Array([...texto].map((c) => c.charCodeAt(0))); // Latin-1: la "ó" es 0xF3
  const l = leerArchivo(bytes, "inventario.csv");
  assert.ok(l.ok);
  assert.equal(l.entradas[0].sku, "CAM-09");
  assert.equal(l.entradas[0].categoria, "Cámara");
});

test("sin columnas conocidas da un error claro", () => {
  const l = leerArchivo(libro({ A: [["foo", "bar"], [1, 2]] }), "x.xlsx");
  assert.equal(l.ok, false);
});

test("planifica nuevos, actualizaciones, errores y SKU automáticos", () => {
  const l = leerArchivo(
    libro({
      Hoja1: [
        ["SKU", "Categoría", "Marca", "N° de serie", "Estado", "Ubicación"],
        ["CAM-01", "", "Sony", "S1", "", "Auto 01"], // existe, sin cambios
        ["BAT-07", "", "Sony", "", "En reparación", "Auto 01"], // existe: marca y estado; aviso de ubicación
        ["", "Cámara", "Canon", "", "", "Oficina"], // nuevo con SKU automático
        ["", "Cámara", "Canon", "", "", ""], // nuevo sin ubicación → usa la elegida
        ["DRON-01", "DRON", "DJI", "D1", "", "Mov 1"], // categoría nueva
        ["CAM-20", "Cámara", "", "S1", "", "Auto 01"], // N° de serie de otro equipo
        ["CAM-21", "Heladera", "", "", "", "Auto 01"], // categoría inexistente
        ["CAM-22", "", "", "", "", "Auto 99"], // ubicación inexistente
        ["DRON-01", "", "", "", "", "Oficina"], // repetido en el archivo
      ],
    }),
    "x.xlsx",
  );
  assert.ok(l.ok);
  const plan = planificarCarga(l.entradas, ctx, { actualizarExistentes: true, ubicacionPorDefecto: U(1) });
  const [cam01, bat07, nuevo1, nuevo2, dron, serie, heladera, auto99, repetido] = plan.filas;
  assert.equal(cam01.accion, "sin_cambios");
  assert.equal(bat07.accion, "actualizar");
  assert.deepEqual(bat07.cambios, ["marca", "estado"]);
  assert.ok(bat07.avisos.some((a) => a.includes("no se mueve")));
  assert.equal(nuevo1.accion, "nuevo");
  assert.equal(nuevo1.sku, "CAM-03");
  assert.equal(nuevo2.sku, "CAM-04");
  assert.equal(nuevo2.ubicacion, "Oficina");
  assert.equal(dron.accion, "nuevo");
  assert.deepEqual(plan.categoriasNuevas, ["DRON"]);
  assert.match(serie.errores.join(), /ya está cargado en CAM-01/);
  assert.match(heladera.errores.join(), /No existe la categoría/);
  assert.match(auto99.errores.join(), /No se reconoce la ubicación/);
  assert.match(repetido.errores.join(), /repetido en el archivo/);
  assert.deepEqual(plan.resumen, { nuevo: 3, actualizar: 1, sin_cambios: 1, error: 4 });
});

test("sin 'actualizar existentes', los que ya están quedan sin cambios", () => {
  const plan = planificarCarga(
    [{ hoja: "H", fila: 2, sku: "BAT-07", categoria: "", marca: "Sony", modelo: "", descripcion: "", numero_serie: "", estado: "", ubicacion: "", notas: "" }],
    ctx,
    { actualizarExistentes: false },
  );
  assert.equal(plan.filas[0].accion, "sin_cambios");
});

test("Excel por móvil: el código repetido en otra hoja apunta al equipo renumerado", () => {
  const encabezado = [[], [], [], ["", "Elemento", "Nombre", "", "Estado"]];
  const l = leerArchivo(
    libro({ "Auto 01 - 419": [...encabezado, ["", "CAM-01", "Auto 01 - 419", "", "Operativo"]], "Mov 01 - 839": [...encabezado, ["", "CAM-01", "Mov 01 - 839", "", "Operativo"]] }),
    "Inventario.xlsx",
  );
  assert.ok(l.ok);
  assert.equal(l.formato, "moviles");
  const plan = planificarCarga(l.entradas, ctx, { actualizarExistentes: true });
  assert.deepEqual(
    plan.filas.map((f) => [f.accion, f.sku]),
    [
      ["sin_cambios", "CAM-01"],
      ["sin_cambios", "CAM-02"],
    ],
  );
});
