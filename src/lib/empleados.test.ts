import assert from "node:assert/strict";
import { test } from "node:test";
import { estadoLicencia, validarEmpleado } from "./empleados";

const formulario = (datos: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(datos)) f.set(k, v);
  return f;
};

test("limpia los datos: DNI solo números, email en minúsculas, vacíos como null", () => {
  const r = validarEmpleado(
    formulario({ nombre: "  Juana   Prueba ", email: "Juana@Ejemplo.com", dni: "30.123.456", telefono: "", licencia_categoria: "d.1", activo: "on" }),
  );
  assert.ok("datos" in r);
  assert.equal(r.datos.nombre, "Juana Prueba");
  assert.equal(r.datos.email, "juana@ejemplo.com");
  assert.equal(r.datos.dni, "30123456");
  assert.equal(r.datos.telefono, null);
  assert.equal(r.datos.licencia_categoria, "D.1");
  assert.equal(r.datos.activo, true);
});

test("rechaza lo que la base no aceptaría", () => {
  assert.ok("error" in validarEmpleado(formulario({ nombre: "  " })));
  assert.ok("error" in validarEmpleado(formulario({ nombre: "A", email: "sin-arroba" })));
  assert.ok("error" in validarEmpleado(formulario({ nombre: "A", dni: "12" })));
  assert.ok("error" in validarEmpleado(formulario({ nombre: "A", licencia_vencimiento: "2027-13-45" })));
});

test("avisa de la licencia vencida o que vence dentro de 4 semanas", () => {
  assert.equal(estadoLicencia("2026-12-01", "2026-12-14")?.texto, "Licencia vencida");
  assert.equal(estadoLicencia("2026-12-14", "2026-12-14")?.texto, "La licencia vence hoy");
  assert.equal(estadoLicencia("2027-01-05", "2026-12-14")?.texto, "Licencia: vence en 22 días");
  assert.equal(estadoLicencia("2027-06-01", "2026-12-14"), null);
  assert.equal(estadoLicencia(null, "2026-12-14"), null);
});
