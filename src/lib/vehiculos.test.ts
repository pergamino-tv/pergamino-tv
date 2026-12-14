import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizarDominio, validarVehiculo } from "./vehiculos";

const form = (datos: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(datos)) f.set(k, v);
  return f;
};

test("normalizarDominio ordena las patentes nuevas y viejas", () => {
  assert.equal(normalizarDominio("ab123cd"), "AB 123 CD");
  assert.equal(normalizarDominio("AB-123-CD"), "AB 123 CD");
  assert.equal(normalizarDominio("abc 123"), "ABC 123");
});

test("validarVehiculo limpia datos y rechaza fechas o años imposibles", () => {
  const ok = validarVehiculo(form({ patente: "pe", dominio: "ae 419 xx", anio: "2020", vtv_vencimiento: "2027-03-31", seguro_vencimiento: "" }), 2026);
  assert.ok("datos" in ok);
  assert.equal(ok.datos.patente, "PE");
  assert.equal(ok.datos.dominio, "AE 419 XX");
  assert.equal(ok.datos.anio, 2020);
  assert.equal(ok.datos.vtv_vencimiento, "2027-03-31");
  assert.equal(ok.datos.seguro_vencimiento, null);
  assert.ok("error" in validarVehiculo(form({ vtv_vencimiento: "2027-02-30" }), 2026));
  assert.ok("error" in validarVehiculo(form({ anio: "2035" }), 2026));
});
