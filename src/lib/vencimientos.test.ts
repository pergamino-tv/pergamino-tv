import assert from "node:assert/strict";
import { test } from "node:test";
import { alertaVehiculo, armarVencimientos, diasHasta, nivel, ordenarVencimientos, textoAlerta, textoDias, vencimientosDeMultas } from "./vencimientos";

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

test("alertaVehiculo: lo peor primero, y qué venció", () => {
  const v = { id: "a", codigo: "Auto 01", patente: null, seguro_vencimiento: "2027-01-05", vtv_vencimiento: "2027-06-01" };
  assert.deepEqual(alertaVehiculo(v, "2026-12-14"), { nivel: "pronto", que: ["Seguro"] });
  assert.deepEqual(alertaVehiculo({ ...v, vtv_vencimiento: "2026-12-13" }, "2026-12-14"), { nivel: "vencido", que: ["VTV"] });
  assert.deepEqual(alertaVehiculo({ ...v, vtv_vencimiento: "2026-12-01" }, "2026-12-14", undefined, "vencido"), { nivel: "vencido", que: ["VTV", "Service"] });
  assert.equal(alertaVehiculo({ ...v, seguro_vencimiento: null }, "2026-12-14"), null);
  assert.equal(alertaVehiculo({ ...v, seguro_vencimiento: null }, "2026-12-14", undefined, "ok"), null);
});

test("textoAlerta", () => {
  assert.equal(textoAlerta({ nivel: "vencido", que: ["VTV"] }), "VTV vencida");
  assert.equal(textoAlerta({ nivel: "vencido", que: ["Service"] }), "Service pasado");
  assert.equal(textoAlerta({ nivel: "vencido", que: ["VTV", "Service"] }), "VTV y Service vencidos");
  assert.equal(textoAlerta({ nivel: "pronto", que: ["Seguro"] }), "Seguro vence pronto");
  assert.equal(textoAlerta({ nivel: "pronto", que: ["VTV", "Seguro", "Service"] }), "VTV, Seguro y Service vencen pronto");
});

test("multas: solo las que falta pagar y tienen fecha; avisan una semana antes", () => {
  const multas = [
    { id: "m1", estado: "pendiente", vencimiento: "2026-12-19", quien: "Auto 02 · $86.400" },
    { id: "m2", estado: "en_descargo", vencimiento: "2026-12-30", quien: "Auto 05" },
    { id: "m3", estado: "pagada", vencimiento: "2026-12-15", quien: "Auto 07" },
    { id: "m4", estado: "pendiente", vencimiento: null, quien: "Auto 03" },
    { id: "m5", estado: "pendiente", vencimiento: "2026-12-10", quien: "Mov 01" },
  ];
  const v = vencimientosDeMultas(multas, "2026-12-14");
  assert.deepEqual(
    v.map((x) => [x.clave, x.nivel, x.href]),
    [
      ["m1-multa", "pronto", "/multas/m1"],
      ["m2-multa", "ok", "/multas/m2"],
      ["m5-multa", "vencido", "/multas/m5"],
    ],
  );
  const juntos = ordenarVencimientos([...v, ...armarVencimientos([], [{ id: "e1", nombre: "Ana", activo: true, licencia_vencimiento: "2026-12-16" }], "2026-12-14")]);
  assert.deepEqual(juntos.map((x) => x.clave), ["m5-multa", "e1-licencia", "m1-multa", "m2-multa"]);
});
