import { test } from "node:test";
import assert from "node:assert/strict";
import { SIN_RESPONSABLE } from "./multas";
import ExcelJS from "exceljs";
import { armarPlanillaResponsablesExcel, armarReporteMultas, armarReporteMultasExcel, movilConPatente, nombreArchivoMultas } from "./multas-reporte";
import { armarReporteMultasPdf } from "./pdf/multas";
import type { Multa } from "./tipos";

const ana = { id: "a", nombre: "Ana Gómez" };
const beto = { id: "b", nombre: "Beto Ruiz" };
const multa = (id: string, fecha: string, estado: Multa["estado"], monto: number | null, responsables: Multa["responsables"], extra: Partial<Multa> = {}): Multa => ({
  id, ubicacion: { id: "u", codigo: "Auto 02", patente: "078" }, dominio: "AB078CD", fecha, hora: "10:42", numero_acta: `PER-${id}`, jurisdiccion: "caba", organismo: "Municipalidad",
  lugar: "Merced 800", infraccion: "Exceso de velocidad", monto, vencimiento: null, planilla_id: null, empleado_id: responsables[0]?.id ?? null,
  responsables, estado, notas: null, archivos: [], created_at: "", ...extra,
});
const multas = [
  multa("3", "2026-12-10", "pendiente", 1000, [ana]),
  multa("1", "2026-11-02", "pagada", 500, [ana, beto], { notas: " Pagó la empresa " }),
  multa("2", "2026-11-20", "anulada", 800, [ana]),
  multa("4", "2026-12-01", "descontada", 300, [beto]),
  multa("5", "2026-12-03", "en_descargo", 200, []),
];

test("reporte de multas: las del responsable, de la más vieja a la más nueva, con los totales", () => {
  const r = armarReporteMultas(multas, { responsable: "a" });
  assert.equal(r.nombre, "Ana Gómez");
  assert.deepEqual(r.filas.map((f) => f.id), ["1", "2", "3"]);
  assert.equal(r.total, 1500); // la anulada no suma
  assert.equal(r.aPagar, 1000);
  assert.equal(r.pagado, 500);
  assert.equal(r.anuladas, 1);
  assert.equal(r.filas[0].compartidaCon, "Beto Ruiz");
  assert.equal(r.filas[0].notas, "Pagó la empresa");
  assert.equal(r.filtros, "");
});

test("reporte de multas: con filtros y sin responsable", () => {
  const solo = armarReporteMultas(multas, { responsable: "a", estado: "pendiente", fecha: "2026-12-10" });
  assert.deepEqual(solo.filas.map((f) => f.id), ["3"]);
  assert.equal(solo.filtros, "Solo: pendiente · Fecha: 10/12/2026");
  const nadie = armarReporteMultas(multas, { responsable: SIN_RESPONSABLE });
  assert.equal(nadie.nombre, "Sin responsable asignado");
  assert.deepEqual(nadie.filas.map((f) => f.id), ["5"]);
  assert.equal(nadie.aPagar, 200);
});

test("reporte de multas: solo las de CABA o las de Provincia", async () => {
  const mezcla = [...multas, multa("7", "2026-12-12", "pendiente", 900, [ana], { jurisdiccion: "provincia" }), multa("8", "2026-12-13", "pendiente", 50, [], { jurisdiccion: "provincia" })];
  const prov = armarReporteMultas(mezcla, { responsable: "a", jurisdiccion: "provincia" });
  assert.deepEqual(prov.filas.map((f) => f.id), ["7"]);
  assert.equal(prov.filtros, "De: Provincia");
  assert.equal(armarReporteMultas(mezcla, { responsable: "a", jurisdiccion: "caba" }).cantidad, 3);
  assert.equal(armarReporteMultas(mezcla, { responsable: "a" }).cantidad, 4);
  // En la planilla para completar se aclara de dónde es cada una solo si hay de las dos.
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load((await armarPlanillaResponsablesExcel(armarReporteMultas(mezcla, { responsable: SIN_RESPONSABLE }))).buffer as ArrayBuffer);
  assert.match(JSON.stringify(libro.worksheets[0].getRow(2).getCell(1).value), /13\/12\/2026 10:42 · Provincia/);
  assert.match(JSON.stringify(libro.worksheets[0].getRow(3).getCell(1).value), /03\/12\/2026 10:42 · CABA/);
});

test("reporte de multas: arma el PDF y el Excel, y el nombre del archivo", async () => {
  const r = armarReporteMultas(multas, { responsable: "a" });
  const pdf = await armarReporteMultasPdf(r, "21/12/2026 10:00");
  assert.equal(new TextDecoder().decode(pdf.slice(0, 5)), "%PDF-");
  const vacio = await armarReporteMultasPdf(armarReporteMultas(multas, { responsable: "a", acta: "nada" }), "21/12/2026 10:00");
  assert.ok(vacio.length > 0);
  assert.ok(armarReporteMultasExcel(r, "21/12/2026 10:00").length > 0);
  assert.equal(nombreArchivoMultas("José Peña"), "multas-jose-pena");
});

test("planilla para completar: MULTA con móvil, patente, fecha y hora; RESPONSABLE vacía", async () => {
  assert.equal(movilConPatente({ movil: "Auto 01", patente: "AB419CD" }), "Auto 01 - 419");
  assert.equal(movilConPatente({ movil: "Auto 344", patente: null }), "Auto 344");
  const r = armarReporteMultas([...multas, multa("6", "2026-12-04", "pendiente", 100, [], { hora: null })], { responsable: SIN_RESPONSABLE });
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load((await armarPlanillaResponsablesExcel(r)).buffer as ArrayBuffer);
  const hoja = libro.worksheets[0];
  const texto = (v: ExcelJS.CellValue) => (v && typeof v === "object" && "richText" in v ? v.richText.map((t) => t.text).join("") : String(v ?? ""));
  const filas = [1, 2, 3].map((n) => [texto(hoja.getRow(n).getCell(1).value), texto(hoja.getRow(n).getCell(2).value)]);
  assert.deepEqual(filas, [
    ["MULTA", "RESPONSABLE"],
    ["Auto 02 - 078\n04/12/2026", ""],
    ["Auto 02 - 078\n03/12/2026 10:42", ""],
  ]);
  assert.equal(hoja.rowCount, 3);
  assert.equal(hoja.getRow(1).getCell(1).font?.bold, true);
});
