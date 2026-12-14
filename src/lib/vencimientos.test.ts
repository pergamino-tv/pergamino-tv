import assert from "node:assert/strict";
import { test } from "node:test";
import { armarVencimientos, diasHasta, nivel, peorNivel, textoDias } from "./vencimientos";

test("diasHasta y nivel", () => {
  assert.equal(diasHasta("2026-12-20", "2026-12-14"), 6);
  assert.equal(diasHasta("2026-12-10", "2026-12-14"), -4);
  assert.equal(diasHasta("2027-03-01", "2027-02-28"), 1);
  assert.equal(nivel(-1), "vencido");
  assert.equal(nivel(0), "pronto");
  assert.equal(nivel(28), "pronto");
  assert.equal(nivel(29), "ok");
});

test("textoDias", () => {
  assert.equal(textoDias(-3), "Venció hace 3 días");
  assert.equal(textoDias(-1), "Venció ayer");
  assert.equal(textoDias(0), "Vence hoy");
  assert.equal(textoDias(1), "Vence mañana");
  assert.equal(textoDias(15), "Vence en 15 días");
});

test("armarVencimientos ordena por urgencia y deja sin fecha al final; ignora empleados inactivos", () => {
  const v = armarVencimientos(
    [{ id: "a", codigo: "Auto 01", patente: "419", seguro_vencimiento: "2027-06-01", vtv_vencimiento: "2026-12-01", patente_vencimiento: null }],
    [
      { id: "e1", nombre: "Ana", activo: true, licencia_vencimiento: "2026-12-30" },
      { id: "e2", nombre: "Beto", activo: false, licencia_vencimiento: "2026-12-01" },
    ],
    "2026-12-14",
  );
  assert.deepEqual(
    v.map((x) => [x.tipo, x.quien, x.nivel]),
    [
      ["vtv", "Auto 01 · 419", "vencido"],
      ["licencia", "Ana", "pronto"],
      ["seguro", "Auto 01 · 419", "ok"],
      ["patente", "Auto 01 · 419", null],
    ],
  );
  assert.equal(v[1].href, "/empleados/e1");
});

test("peorNivel de un vehículo", () => {
  const v = { id: "a", codigo: "Auto 01", patente: null, seguro_vencimiento: "2027-01-05", vtv_vencimiento: "2027-06-01" };
  assert.equal(peorNivel(v, "2026-12-14"), "pronto");
  assert.equal(peorNivel({ ...v, vtv_vencimiento: "2026-12-13" }, "2026-12-14"), "vencido");
  assert.equal(peorNivel({ ...v, seguro_vencimiento: null }, "2026-12-14"), null);
});
