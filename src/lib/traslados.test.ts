import assert from "node:assert/strict";
import { test } from "node:test";
import { diaValido, fechaDeTraslado } from "./traslados";

const AHORA = Date.parse("2026-12-14T15:00:00-03:00");

test("fechaDeTraslado: vacío es ahora y la hora se toma como de Argentina", () => {
  assert.deepEqual(fechaDeTraslado("", AHORA), { iso: null });
  assert.deepEqual(fechaDeTraslado("2026-12-14T09:30", AHORA), { iso: "2026-12-14T12:30:00.000Z" });
});

test("fechaDeTraslado: rechaza futuras, muy viejas y mal escritas", () => {
  assert.ok("error" in fechaDeTraslado("2026-12-15T09:30", AHORA));
  assert.ok("error" in fechaDeTraslado("2025-11-01T09:30", AHORA));
  assert.ok("error" in fechaDeTraslado("14/12/2026", AHORA));
});

test("diaValido acepta solo días que existen", () => {
  assert.equal(diaValido("2026-02-28"), "2026-02-28");
  assert.equal(diaValido("2026-02-30"), undefined);
  assert.equal(diaValido("ayer"), undefined);
});
