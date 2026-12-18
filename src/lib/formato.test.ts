import assert from "node:assert/strict";
import { test } from "node:test";
import { fechaDeHoy, formatearCuando, formatearDia, formatearDni, formatearFechaSola, formatearPesos, hoyISO, nombreEquipo, saludo } from "./formato";

test("el saludo sigue la hora de Argentina", () => {
  assert.equal(saludo(new Date("2026-12-14T11:00:00Z")), "Buenos días"); // 08:00 en Argentina
  assert.equal(saludo(new Date("2026-12-14T18:00:00Z")), "Buenas tardes"); // 15:00
  assert.equal(saludo(new Date("2026-12-15T01:30:00Z")), "Buenas noches"); // 22:30
  assert.equal(saludo(new Date("2026-12-14T06:00:00Z")), "Buenas noches"); // 03:00
});

test("fechas sin hora y DNI", () => {
  assert.equal(formatearFechaSola("2027-01-05"), "05/01/2027");
  assert.equal(formatearDni("30123456"), "30.123.456");
  assert.equal(formatearDni("7123456"), "7.123.456");
});

test("el nombre del equipo no repite la marca cuando es igual a la categoría", () => {
  assert.equal(nombreEquipo("Cámara", "Sony", "PXW-Z190"), "Cámara Sony PXW-Z190");
  assert.equal(nombreEquipo("Starlink", "Starlink", "Standard"), "Starlink Standard");
  assert.equal(nombreEquipo("Memoria"), "Memoria");
});

test("los días se cuentan en el calendario de Argentina", () => {
  const ahora = Date.parse("2026-12-15T02:00:00Z"); // 14/12 23:00 en Argentina
  assert.equal(formatearDia("2026-12-14T12:00:00Z", ahora), "Hoy");
  assert.equal(formatearDia("2026-12-13T23:30:00Z", ahora), "Ayer"); // 13/12 20:30
  assert.equal(formatearDia("2026-12-01T12:00:00Z", ahora), "01/12");
  assert.equal(formatearDia("2025-12-01T12:00:00Z", ahora), "01/12/2025");
  assert.equal(formatearCuando("2026-12-14T21:40:00Z", ahora, " · "), "Hoy · 18:40");
  assert.equal(hoyISO(ahora), "2026-12-14");
  assert.equal(fechaDeHoy(ahora), "Lunes 14 de diciembre");
});

test("formatearPesos: miles con punto y, si hay centavos, siempre dos dígitos", () => {
  assert.equal(formatearPesos(527886), "$527.886");
  assert.equal(formatearPesos(1234.5), "$1.234,50");
  assert.equal(formatearPesos(966711.2), "$966.711,20");
  assert.equal(formatearPesos(0), "$0");
  assert.equal(formatearPesos(null), "—");
});
