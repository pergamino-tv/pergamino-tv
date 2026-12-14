import assert from "node:assert/strict";
import { test } from "node:test";
import { diaMes, enmascararFecha, enmascararHora, isoATexto, mesVecino, nombreDelMes, semanasDelMes, textoAIso } from "./fechas";

test("isoATexto y diaMes: DÍA/MES/AÑO con ceros", () => {
  assert.equal(isoATexto("2026-12-01"), "01/12/2026");
  assert.equal(isoATexto(""), "");
  assert.equal(isoATexto(null), "");
  assert.equal(diaMes("2026-03-07"), "07/03");
});

test("textoAIso lee día/mes/año y rechaza fechas que no existen", () => {
  assert.equal(textoAIso("01/12/2026"), "2026-12-01");
  assert.equal(textoAIso("1/12/26"), "2026-12-01");
  assert.equal(textoAIso("1-12-2026"), "2026-12-01");
  assert.equal(textoAIso("01122026"), "2026-12-01");
  assert.equal(textoAIso("12/01/2026"), "2026-01-12"); // siempre día primero
  assert.equal(textoAIso("31/02/2026"), null);
  assert.equal(textoAIso("29/02/2028"), "2028-02-29");
  assert.equal(textoAIso("01/13/2026"), null);
  assert.equal(textoAIso("01/12"), null);
  assert.equal(textoAIso(""), null);
});

test("enmascararFecha pone las barras mientras se escribe", () => {
  const escribir = (teclas: string) => [...teclas].reduce((t, c) => enmascararFecha(t + c, t), "");
  assert.equal(escribir("01122026"), "01/12/2026");
  assert.equal(escribir("4"), "04/");
  assert.equal(escribir("1/2/2026"), "01/02/2026");
  assert.equal(escribir("0112202699"), "01/12/2026");
  assert.equal(enmascararFecha("01/12", "01/12/"), "01/12"); // borrando la barra
  assert.equal(enmascararFecha("01-12-2026", ""), "01/12/2026"); // pegado
});

test("enmascararHora pone los dos puntos", () => {
  const escribir = (teclas: string) => [...teclas].reduce((t, c) => enmascararHora(t + c, t), "");
  assert.equal(escribir("0630"), "06:30");
  assert.equal(escribir("7"), "07:");
  assert.equal(escribir("1930"), "19:30");
  assert.equal(escribir("6:5"), "06:5");
  assert.equal(enmascararHora("06", "06:"), "06");
});

test("calendario: nombre del mes, meses vecinos y semanas de lunes a domingo", () => {
  assert.equal(nombreDelMes("2026-12"), "Diciembre 2026");
  assert.equal(mesVecino("2026-12", 1), "2027-01");
  assert.equal(mesVecino("2026-01", -1), "2025-12");
  const semanas = semanasDelMes("2026-12"); // el 1/12/2026 es martes
  assert.deepEqual(semanas[0].slice(0, 3), [null, "2026-12-01", "2026-12-02"]);
  assert.ok(semanas.every((s) => s.length === 7));
  assert.equal(semanas.flat().filter(Boolean).length, 31);
});
