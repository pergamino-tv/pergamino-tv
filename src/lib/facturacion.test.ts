import assert from "node:assert/strict";
import { test } from "node:test";
import { armarNomina, enHoras, leerConsultaFacturacion, mesesDe, moverFecha, parametrosFacturacion, rangoDeVista, tituloVista } from "./facturacion";
import type { BloquePlanilla, Planilla } from "./tipos";

const bloque = (b: Partial<BloquePlanilla> & Pick<BloquePlanilla, "tipo">): BloquePlanilla => ({
  hora_entrada: null,
  hora_salida: null,
  km_inicio: null,
  km_fin: null,
  km_total: null,
  km_exceso: null,
  destinos: [],
  camarografo: null,
  empleado_id: null,
  ...b,
});

const planilla = (p: Partial<Planilla> & Pick<Planilla, "id" | "fecha" | "bloques">): Planilla => ({
  ubicacion: { id: "a1", codigo: "Auto 01", patente: "419" },
  cliente: null,
  patente_planilla: null,
  movil_planilla: null,
  chofer_id: null,
  modo: "por_turno",
  km_cubiertos: 60,
  tarifa_km: null,
  km_total: 0,
  km_exceso: 0,
  observaciones: null,
  fotos: [],
  created_at: "2026-12-01T12:00:00Z",
  ...p,
});

const ANA = "11111111-1111-4111-8111-111111111111";
const BETO = "22222222-2222-4222-8222-222222222222";
const empleados = [
  { id: ANA, nombre: "Ana Pérez" },
  { id: BETO, nombre: "Beto Gómez" },
];

test("rangoDeVista: día, semana (lunes a domingo), mes y año", () => {
  assert.deepEqual(rangoDeVista("dia", "2026-12-18"), { desde: "2026-12-18", hasta: "2026-12-18" });
  assert.deepEqual(rangoDeVista("semana", "2026-12-18"), { desde: "2026-12-14", hasta: "2026-12-20" });
  assert.deepEqual(rangoDeVista("semana", "2026-12-20"), { desde: "2026-12-14", hasta: "2026-12-20" });
  assert.deepEqual(rangoDeVista("mes", "2026-02-10"), { desde: "2026-02-01", hasta: "2026-02-28" });
  assert.deepEqual(rangoDeVista("anio", "2026-07-04"), { desde: "2026-01-01", hasta: "2026-12-31" });
});

test("moverFecha: anterior y siguiente, también entre meses y años", () => {
  assert.equal(moverFecha("dia", "2026-12-31", 1), "2027-01-01");
  assert.equal(moverFecha("semana", "2026-12-18", -1), "2026-12-07");
  assert.equal(moverFecha("mes", "2026-01-31", 1), "2026-02-01");
  assert.equal(moverFecha("mes", "2026-01-15", -1), "2025-12-01");
  assert.equal(moverFecha("anio", "2026-06-15", 1), "2027-01-01");
});

test("tituloVista", () => {
  assert.equal(tituloVista("dia", rangoDeVista("dia", "2026-12-18")), "Viernes 18/12/2026");
  assert.equal(tituloVista("semana", rangoDeVista("semana", "2026-12-18")), "Semana del 14/12 al 20/12/2026");
  assert.equal(tituloVista("mes", rangoDeVista("mes", "2026-12-18")), "Diciembre 2026");
  assert.equal(tituloVista("anio", rangoDeVista("anio", "2026-12-18")), "Año 2026");
});

test("leerConsultaFacturacion: valores por defecto y limpieza", () => {
  const c = leerConsultaFacturacion({}, "2026-12-18");
  assert.equal(c.vista, "mes");
  assert.deepEqual(c.rango, { desde: "2026-12-01", hasta: "2026-12-31" });
  assert.equal(c.empleado, null);
  const d = leerConsultaFacturacion({ vista: "semana", fecha: "2026-02-30", empleado: "<script>" }, "2026-12-18");
  assert.equal(d.fecha, "2026-12-18");
  assert.equal(d.empleado, null);
  const e = leerConsultaFacturacion(new URLSearchParams({ vista: "anio", fecha: "2025-03-03", empleado: ANA.toUpperCase() }), "2026-12-18");
  assert.equal(e.empleado, ANA);
  assert.equal(parametrosFacturacion(e, { vista: "mes" }), `vista=mes&fecha=2025-03-03&empleado=${ANA}`);
  assert.equal(leerConsultaFacturacion({ empleado: "n:juan lopez" }, "2026-12-18").empleado, "n:juan lopez");
});

test("armarNomina: 8 h por día; lo que pasa es extra (sumando los turnos del día)", () => {
  const n = armarNomina(
    [
      // Ana hace dos turnos el mismo día: 8 + 8 = 16 h → 8 normales + 8 extra
      planilla({
        id: "p1",
        fecha: "2026-12-01",
        bloques: [
          bloque({ tipo: "camara1", hora_entrada: "04:30", hora_salida: "12:30", empleado_id: ANA, camarografo: "Ana" }),
          bloque({ tipo: "camara2", hora_entrada: "14:00", hora_salida: "22:00", empleado_id: ANA, camarografo: "Ana" }),
        ],
      }),
      // Ana, otro día, pasa la medianoche: 20:00 → 02:30 = 6 h 30
      planilla({ id: "p2", fecha: "2026-12-02", bloques: [bloque({ tipo: "camara1", hora_entrada: "20:00", hora_salida: "02:30", empleado_id: ANA })] }),
      // Beto sin vincular, pero el nombre coincide con un empleado: 9 h → 1 h extra
      planilla({ id: "p3", fecha: "2026-12-02", bloques: [bloque({ tipo: "lapegue", hora_entrada: "08:00", hora_salida: "17:00", camarografo: "beto gomez" })] }),
      // Alguien que no está en la lista de empleados
      planilla({ id: "p4", fecha: "2026-12-03", bloques: [bloque({ tipo: "camara1", hora_entrada: "10:00", hora_salida: "13:00", camarografo: "Juan López" })] }),
      // Sin horario y sin camarógrafo: no se cuentan, pero se avisan
      planilla({
        id: "p5",
        fecha: "2026-12-04",
        bloques: [
          bloque({ tipo: "camara1", hora_entrada: "08:00", empleado_id: ANA }),
          bloque({ tipo: "camara2", hora_entrada: "08:00", hora_salida: "12:00" }),
          bloque({ tipo: "lapegue" }),
        ],
      }),
    ],
    empleados,
  );

  assert.deepEqual(
    n.empleados.map((e) => [e.nombre, e.clave, e.dias.length, e.turnos, e.minutos, e.normales, e.extra, e.diasConExtra]),
    [
      ["Ana Pérez", ANA, 2, 3, 16 * 60 + 390, 8 * 60 + 390, 8 * 60, 1],
      ["Beto Gómez", BETO, 1, 1, 9 * 60, 8 * 60, 60, 1],
      ["Juan López", "n:juan lopez", 1, 1, 180, 180, 0, 0],
    ],
  );
  assert.deepEqual(n.empleados[0].dias[0].turnos.map((t) => t.tipo), ["camara1", "camara2"]);
  assert.equal(n.turnos, 5);
  assert.equal(n.jornadas, 4);
  assert.equal(n.minutos, 16 * 60 + 390 + 9 * 60 + 180);
  assert.equal(n.extra, 9 * 60);
  assert.equal(n.normales + n.extra, n.minutos);
  assert.deepEqual(n.sinHorario.map((t) => [t.planilla_id, t.tipo, t.clave]), [["p5", "camara1", ANA]]);
  assert.deepEqual(n.sinCamarografo.map((t) => [t.planilla_id, t.tipo]), [["p5", "camara2"]]);
});

test("mesesDe y enHoras", () => {
  const n = armarNomina(
    [
      planilla({ id: "a", fecha: "2026-11-30", bloques: [bloque({ tipo: "camara1", hora_entrada: "08:00", hora_salida: "18:30", empleado_id: ANA })] }),
      planilla({ id: "b", fecha: "2026-12-01", bloques: [bloque({ tipo: "camara1", hora_entrada: "08:00", hora_salida: "12:00", empleado_id: ANA })] }),
      planilla({ id: "c", fecha: "2026-12-02", bloques: [bloque({ tipo: "camara1", hora_entrada: "08:00", hora_salida: "16:00", empleado_id: ANA })] }),
    ],
    empleados,
  );
  assert.deepEqual(mesesDe(n.empleados[0]), [
    { mes: "2026-11", dias: 1, turnos: 1, minutos: 630, normales: 480, extra: 150 },
    { mes: "2026-12", dias: 2, turnos: 2, minutos: 720, normales: 720, extra: 0 },
  ]);
  assert.equal(enHoras(630), 10.5);
  assert.equal(enHoras(20), 0.33);
});
