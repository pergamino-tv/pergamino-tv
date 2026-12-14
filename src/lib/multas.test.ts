import { test } from "node:test";
import assert from "node:assert/strict";
import { proponerResponsable } from "./multas";
import type { BloquePlanilla, Planilla } from "./tipos";

const bloque = (tipo: BloquePlanilla["tipo"], entrada: string, salida: string, camarografo: string, empleado_id: string | null = null): BloquePlanilla => ({
  tipo, hora_entrada: entrada, hora_salida: salida, km_inicio: 0, km_fin: 10, km_total: 10, km_exceso: 0, destinos: [], camarografo, empleado_id,
});
const planilla = (id: string, fecha: string, bloques: BloquePlanilla[], chofer_id: string | null = null): Planilla => ({
  id, fecha, ubicacion: { id: "u", codigo: "Auto 02", patente: "078" }, cliente: null, patente_planilla: null, movil_planilla: null, chofer_id,
  modo: "por_turno", km_cubiertos: 60, tarifa_km: null, km_total: 0, km_exceso: 0, observaciones: null, fotos: [], created_at: "", bloques,
});
const empleados = [{ id: "e1", nombre: "Valentín Correa" }, { id: "e2", nombre: "Juan Pérez" }];

test("proponerResponsable: el turno que cubre la hora, con el chofer primero", () => {
  const ps = [planilla("p1", "2026-12-02", [bloque("camara1", "06:00", "14:00", "Valentín Correa", "e1"), bloque("camara2", "14:00", "22:00", "Martín Sosa")], "e2")];
  const r = proponerResponsable({ fecha: "2026-12-02", hora: "10:42", movil: "Auto 02" }, ps, empleados);
  assert.equal(r.enHorario, true);
  assert.equal(r.bloque, "camara1");
  assert.deepEqual(r.candidatos.map((c) => c.nombre), ["Juan Pérez", "Valentín Correa"]);
  const tarde = proponerResponsable({ fecha: "2026-12-02", hora: "18:10" }, ps, empleados);
  assert.equal(tarde.bloque, "camara2");
  assert.equal(tarde.candidatos[1].empleado_id, null); // Martín Sosa no es empleado cargado
});

test("proponerResponsable: fuera de horario, sin hora, sin planilla y pasada la medianoche", () => {
  const ps = [planilla("p1", "2026-12-02", [bloque("camara1", "06:00", "14:00", "Valentín Correa", "e1")])];
  const fuera = proponerResponsable({ fecha: "2026-12-02", hora: "15:30" }, ps, empleados);
  assert.equal(fuera.enHorario, false);
  assert.equal(fuera.bloque, "camara1");
  assert.match(fuera.explicacion, /1 h 30 min/);
  const sinHora = proponerResponsable({ fecha: "2026-12-02", hora: null }, ps, empleados);
  assert.equal(sinHora.candidatos.length, 1);
  const nada = proponerResponsable({ fecha: "2026-12-05", hora: "10:00", movil: "Auto 02" }, ps, empleados);
  assert.equal(nada.planilla, null);
  assert.match(nada.explicacion, /No hay planilla de Auto 02 para el 05\/12/);
  const noche = [planilla("p0", "2026-12-01", [bloque("camara2", "20:00", "02:00", "Valentín Correa", "e1")])];
  const madrugada = proponerResponsable({ fecha: "2026-12-02", hora: "01:15" }, noche, empleados);
  assert.equal(madrugada.enHorario, true);
  assert.equal(madrugada.planilla?.id, "p0");
});
