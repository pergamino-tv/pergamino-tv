import assert from "node:assert/strict";
import { test } from "node:test";
import { datosPlaca, dominioEspaciado, nombresPlacas } from "@/lib/multas-placas";

const auto = { id: "a", codigo: "Auto 03", patente: "009" };

test("cada archivo se llama como el acta, sin repetirse", () => {
  const n = nombresPlacas([
    { id: "1", numero_acta: "Q39261767", fecha: "2026-09-10", ubicacion: auto },
    { id: "2", numero_acta: "02-150-02584155-7", fecha: "2025-10-23", ubicacion: auto },
    { id: "3", numero_acta: "q39261767", fecha: "2026-09-10", ubicacion: auto },
    { id: "4", numero_acta: "../A/12:3", fecha: "2026-09-10", ubicacion: auto },
    { id: "5", numero_acta: null, fecha: "2026-09-10", ubicacion: auto },
  ]);
  assert.deepEqual([...n.values()], ["Q39261767", "02-150-02584155-7", "q39261767 (2)", "A-12-3", "sin acta Auto 03 2026-09-10"]);
});

test("la patente es la del móvil, no la que se leyó en la multa", () => {
  const m = { ubicacion: { ...auto, dominio: "AG 009 BE" }, fecha: "2026-09-10", hora: null, monto: null, vencimiento: null };
  assert.equal(datosPlaca({ ...m, dominio: "AG009BF" })[0][1], "Auto 03 · AG 009 BE");
  assert.equal(datosPlaca({ ...m, dominio: null })[0][1], "Auto 03 · AG 009 BE");
});

test("datos de la placa, también cuando faltan", () => {
  assert.equal(dominioEspaciado("AF071YF"), "AF 071 YF");
  assert.deepEqual(
    datosPlaca({ ubicacion: auto, dominio: "AG009BE", fecha: "2026-09-10", hora: "06:01", monto: 263943, vencimiento: "2026-12-30" }).map(([, v]) => v),
    ["Auto 03 · AG 009 BE", "10/09/2026 · 06:01", "$263.943", "30/12/2026"],
  );
  assert.deepEqual(
    datosPlaca({ ubicacion: null, dominio: null, fecha: "2026-09-10", hora: null, monto: null, vencimiento: null }).map(([, v]) => v),
    ["Sin móvil", "10/09/2026", "Sin importe", "Sin fecha"],
  );
});
