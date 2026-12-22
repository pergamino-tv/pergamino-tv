import { test } from "node:test";
import assert from "node:assert/strict";
import { mensajeErrorBorrar } from "./borrar";
import { filtrarPorBusqueda, filtrarPorResponsable, nombresResponsables, normalizarActa, proponerResponsable, responsablesConMultas, SIN_RESPONSABLE } from "./multas";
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

test("nombresResponsables: uno, dos o más", () => {
  assert.equal(nombresResponsables([]), "");
  assert.equal(nombresResponsables([{ nombre: "Ana" }]), "Ana");
  assert.equal(nombresResponsables([{ nombre: "Ana" }, { nombre: "Beto" }]), "Ana y Beto");
  assert.equal(nombresResponsables([{ nombre: "Ana" }, { nombre: "Beto" }, { nombre: "Caro" }]), "Ana, Beto y Caro");
});

test("filtrar multas por responsable: una con dos responsables aparece en los dos; sin asignar", () => {
  const ana = { id: "a", nombre: "Ana" }, beto = { id: "b", nombre: "Beto" };
  const multas = [
    { id: "1", responsables: [ana, beto] },
    { id: "2", responsables: [beto] },
    { id: "3", responsables: [] },
  ];
  assert.deepEqual(filtrarPorResponsable(multas, "a").map((m) => m.id), ["1"]);
  assert.deepEqual(filtrarPorResponsable(multas, "b").map((m) => m.id), ["1", "2"]);
  assert.deepEqual(filtrarPorResponsable(multas, SIN_RESPONSABLE).map((m) => m.id), ["3"]);
  assert.equal(filtrarPorResponsable(multas, undefined).length, 3);
  assert.deepEqual(responsablesConMultas(multas), [
    { id: "b", nombre: "Beto", cantidad: 2 },
    { id: "a", nombre: "Ana", cantidad: 1 },
  ]);
});

test("normalizarActa: el número de causa de Provincia es el mismo acta con -00", () => {
  assert.equal(normalizarActa("02-003-02189434-8-00"), "02-003-02189434-8");
  assert.equal(normalizarActa(" 02-003-02189434-8 "), "02-003-02189434-8");
  assert.equal(normalizarActa("Q40469849"), "Q40469849");
  assert.equal(normalizarActa("  "), null);
});

test("buscar multas por número de acta y por fecha", () => {
  const multas = [
    { id: "1", numero_acta: "AB-0012345", fecha: "2026-12-02" },
    { id: "2", numero_acta: "77.889", fecha: "2026-12-02" },
    { id: "3", numero_acta: null, fecha: "2026-12-05" },
  ];
  const ids = (b: { acta?: string; fecha?: string }) => filtrarPorBusqueda(multas, b).map((m) => m.id);
  assert.deepEqual(ids({ acta: "12345" }), ["1"]);
  assert.deepEqual(ids({ acta: "ab 0012" }), ["1"]);
  assert.deepEqual(ids({ acta: "77889" }), ["2"]);
  assert.deepEqual(ids({ fecha: "2026-12-02" }), ["1", "2"]);
  assert.deepEqual(ids({ acta: "889", fecha: "2026-12-05" }), []);
  assert.deepEqual(ids({ acta: "  " }), ["1", "2", "3"]);
  assert.deepEqual(ids({}), ["1", "2", "3"]);
});

test("borrar: los errores de la base en palabras", () => {
  assert.equal(mensajeErrorBorrar({ code: "PTV03" }, "multas"), "La contraseña no es correcta.");
  assert.match(mensajeErrorBorrar({ code: "PTV02" }, "multas"), /no se fijó la contraseña/);
  assert.match(mensajeErrorBorrar({ code: "PGRST202" }, "planillas"), /migración/);
  assert.equal(mensajeErrorBorrar({ code: "42501" }, "multas"), "No tenés permiso para borrar multas.");
});
