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

test("validarVehiculo: km actual a mano solo si cambió, y no menor que la última planilla", () => {
  const sinCambio = validarVehiculo(form({ km_actual: "106.193", km_actual_previo: "106193", km_actual_origen_previo: "planilla" }), 2026);
  assert.ok("datos" in sinCambio);
  assert.equal(sinCambio.km, undefined);
  const nuevo = validarVehiculo(form({ km_actual: "50.000 km", km_actual_previo: "" }), 2026);
  assert.ok("datos" in nuevo);
  assert.equal(nuevo.km, 50000);
  const mayor = validarVehiculo(form({ km_actual: "107.000", km_actual_previo: "106193", km_actual_origen_previo: "planilla" }), 2026);
  assert.ok("datos" in mayor && mayor.km === 107000);
  assert.ok("error" in validarVehiculo(form({ km_actual: "100.000", km_actual_previo: "106193", km_actual_origen_previo: "planilla" }), 2026));
  // Corregir a mano un km que también se cargó a mano sí se puede.
  const corregido = validarVehiculo(form({ km_actual: "100.000", km_actual_previo: "106193", km_actual_origen_previo: "manual" }), 2026);
  assert.ok("datos" in corregido && corregido.km === 100000);
  assert.ok("error" in validarVehiculo(form({ km_actual: "mucho" }), 2026));
  // Borrar el campo no borra el km.
  const vacio = validarVehiculo(form({ km_actual: "", km_actual_previo: "106193" }), 2026);
  assert.ok("datos" in vacio && vacio.km === undefined);
});
