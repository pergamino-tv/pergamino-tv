import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buscarEmpleado,
  buscarMovil,
  buscarMovilSeguro,
  filtrarEmpleados,
  calcularKm,
  fechaDePlanilla,
  minutosEntre,
  normalizarHora,
  normalizarKm,
  normalizarMochila,
  revisarPlanilla,
  type BloqueEntrada,
  type PlanillaEntrada,
} from "./planillas";

const bloque = (tipo: BloqueEntrada["tipo"], km_inicio: number | null, km_fin: number | null, extra: Partial<BloqueEntrada> = {}): BloqueEntrada => ({
  tipo,
  hora_entrada: "06:00",
  hora_salida: "21:00",
  km_inicio,
  km_fin,
  destinos: [],
  camarografo: null,
  empleado_id: null,
  ...extra,
});

test("calcularKm: el ejemplo de la planilla (123 km → excede 63)", () => {
  const r = calcularKm([bloque("camara1", 139497, 139620)], 60);
  assert.deepEqual(r, { bloques: [{ tipo: "camara1", total: 123, exceso: 63 }], total: 123, exceso: 63 });
});

test("calcularKm: Cámara 1 y Cámara 2 comparten los 60 km; LAPEGUE no suma km adicionales", () => {
  // LAPEGUE 140, Cámara 1 90, Cámara 2 50 → recorridos 280; adicionales 90 + 50 − 60 = 80 (30 + 50)
  const b = [bloque("lapegue", 1000, 1140), bloque("camara1", 1140, 1230), bloque("camara2", 1230, 1280)];
  assert.deepEqual(calcularKm(b, 60), {
    bloques: [
      { tipo: "lapegue", total: 140, exceso: 0 },
      { tipo: "camara1", total: 90, exceso: 30 },
      { tipo: "camara2", total: 50, exceso: 50 },
    ],
    total: 280,
    exceso: 80,
  });
  // Cámara 1 36 + Cámara 2 13 = 49 → nada; Cámara 1 50 + Cámara 2 50 = 100 → 40, todo en Cámara 2
  assert.equal(calcularKm([bloque("camara1", 0, 36), bloque("camara2", 36, 49)], 60).exceso, 0);
  assert.deepEqual(calcularKm([bloque("camara1", 0, 50), bloque("camara2", 50, 100)], 60).bloques.map((x) => x.exceso), [0, 40]);
  // Solo Cámara 2, o Cámara 1 sin km: Cámara 2 tiene los 60 enteros
  assert.equal(calcularKm([bloque("camara2", 0, 70)], 60).exceso, 10);
  assert.equal(calcularKm([bloque("camara1", null, 50), bloque("camara2", 0, 75)], 60).exceso, 15);
  assert.equal(calcularKm([bloque("camara1", null, 50)], 60).total, 0);
});

test("fechaDePlanilla: sin año toma el de hoy, salvo que quede en el futuro", () => {
  assert.equal(fechaDePlanilla(2, 12, null, "2026-12-14"), "2026-12-02");
  assert.equal(fechaDePlanilla(28, 12, null, "2027-01-03"), "2026-12-28");
  assert.equal(fechaDePlanilla(31, 2, null, "2026-12-14"), null);
  assert.equal(fechaDePlanilla(2, 12, 26, "2026-12-14"), "2026-12-02");
  assert.equal(fechaDePlanilla(20, 12, 2026, "2026-12-14"), null);
  assert.equal(fechaDePlanilla(null, 12, null, "2026-12-14"), null);
});

test("normalizarHora y normalizarKm", () => {
  assert.equal(normalizarHora("6"), "06:00");
  assert.equal(normalizarHora("6:00"), "06:00");
  assert.equal(normalizarHora("21hs"), "21:00");
  assert.equal(normalizarHora("06.30"), "06:30");
  assert.equal(normalizarHora("24"), "00:00");
  assert.equal(normalizarHora("25:00"), null);
  assert.equal(normalizarHora("mañana"), null);
  assert.equal(normalizarKm("139.497"), 139497);
  assert.equal(normalizarKm("139 620 km"), 139620);
  assert.equal(normalizarKm(123), 123);
  assert.equal(normalizarKm("12a"), null);
  assert.equal(minutosEntre("06:00", "21:00"), 900);
  assert.equal(minutosEntre("22:00", "01:30"), 210);
});

test("buscarEmpleado y buscarMovil", () => {
  const empleados = [
    { id: "1", nombre: "Valentín Correa" },
    { id: "2", nombre: "Juan Pérez" },
    { id: "3", nombre: "María Florencia Gómez" },
    { id: "4", nombre: "Juan Gómez" },
  ];
  assert.equal(buscarEmpleado("valentin correa", empleados)?.id, "1");
  assert.equal(buscarEmpleado("CORREA Valentín", empleados)?.id, "1");
  assert.equal(buscarEmpleado("María Gómez", empleados)?.id, "3");
  assert.equal(buscarEmpleado("Juan", empleados), null); // dos Juan
  assert.equal(buscarEmpleado("Pedro", empleados), null);

  const moviles = [
    { id: "a", patente: "009", dominio: null },
    { id: "b", patente: "078", dominio: "AB 078 CD" },
    { id: "c", patente: "PG", dominio: null },
  ];
  assert.equal(buscarMovil("009", moviles)?.id, "a");
  assert.equal(buscarMovil("9", moviles)?.id, "a");
  assert.equal(buscarMovil("AB078CD", moviles)?.id, "b");
  assert.equal(buscarMovil("pg", moviles)?.id, "c");
  assert.equal(buscarMovil("008", moviles), null);
  assert.equal(buscarMovil("AC 009 XY", moviles)?.id, "a"); // dominio de una multa
  assert.equal(buscarMovil("AA123BB", moviles), null);
});

test("filtrarEmpleados: buscador rápido sin tildes ni mayúsculas", () => {
  const empleados = [
    { id: "0", nombre: "Omar López" },
    { id: "1", nombre: "Alejandro Pablo Romero" },
    { id: "2", nombre: "Guillermo Rolando Gómez" },
    { id: "3", nombre: "Valentin Ignacio Correa" },
    { id: "4", nombre: "Mario Ceferino Polese" },
    { id: "5", nombre: "Mario Fernando Vidal" },
  ];
  const ids = (b: string) => filtrarEmpleados(b, empleados).map((e) => e.id);
  assert.deepEqual(ids(""), ["0", "1", "2", "3", "4", "5"]);
  assert.deepEqual(ids("gomez"), ["2"]);
  assert.deepEqual(ids("GÓMEZ guille"), ["2"]);
  assert.deepEqual(ids("vale co"), ["3"]);
  assert.deepEqual(ids("mario"), ["4", "5"]);
  assert.deepEqual(ids("mar"), ["4", "5", "0"]); // primero los que empiezan con "mar", después "Omar"
  assert.deepEqual(ids("ezequiel"), []);
});

test("buscarMovilSeguro: por la patente, aunque esté escrita a medias o con letras que parecen números", () => {
  const moviles = [
    { id: "auto01", patente: "419", dominio: null },
    { id: "auto02", patente: "078", dominio: "AB 078 CD" },
    { id: "auto08", patente: "PG", dominio: null },
    { id: "auto07", patente: "PE", dominio: null },
  ];
  assert.deepEqual(buscarMovilSeguro("419", moviles), { movil: moviles[0], seguro: true });
  assert.deepEqual(buscarMovilSeguro("AG 419", moviles), { movil: moviles[0], seguro: false });
  assert.deepEqual(buscarMovilSeguro("A6 419", moviles), { movil: moviles[0], seguro: false }); // la planilla real
  assert.deepEqual(buscarMovilSeguro("AB 078", moviles), { movil: moviles[1], seguro: true }); // comienzo del dominio
  assert.deepEqual(buscarMovilSeguro("A8078CD", moviles), { movil: moviles[1], seguro: false });
  assert.deepEqual(buscarMovilSeguro("P6", moviles), { movil: moviles[2], seguro: false });
  assert.deepEqual(buscarMovilSeguro("pe", moviles), { movil: moviles[3], seguro: true });
  assert.deepEqual(buscarMovilSeguro("2", moviles), { movil: null, seguro: false }); // el número de móvil no sirve
  // Con el dominio completo cargado, "AG 419" es seguro; "A6 419" sigue para confirmar.
  const conDominio = [{ id: "auto01", patente: "419", dominio: "AG 419 XY" }, ...moviles.slice(1)];
  assert.deepEqual(buscarMovilSeguro("AG 419", conDominio), { movil: conDominio[0], seguro: true });
  assert.deepEqual(buscarMovilSeguro("A6 419", conDominio), { movil: conDominio[0], seguro: false });
  assert.deepEqual(buscarMovilSeguro("", moviles), { movil: null, seguro: false });
  // Las planillas reales de los autos con patente corta de letras: "350 PE", "350-PG".
  assert.deepEqual(buscarMovilSeguro("350 PE", moviles), { movil: moviles[3], seguro: false });
  assert.deepEqual(buscarMovilSeguro("350-PG", moviles), { movil: moviles[2], seguro: false });
  assert.deepEqual(buscarMovilSeguro("350 P6", moviles), { movil: moviles[2], seguro: false });
  assert.deepEqual(buscarMovilSeguro("350", moviles), { movil: null, seguro: false });
  // Con el dominio completo, el final del dominio también es seguro.
  const conDominioPE = [...moviles.slice(0, 3), { id: "auto07", patente: "PE", dominio: "AF 350 PE" }];
  assert.deepEqual(buscarMovilSeguro("350 PE", conDominioPE), { movil: conDominioPE[3], seguro: true });
});

test("revisarPlanilla: errores, diferencias con lo escrito y continuidad", () => {
  const base: PlanillaEntrada = {
    ubicacion_id: "m",
    fecha: "2026-12-02",
    cliente: null,
    patente_planilla: null,
    movil_planilla: null,
    chofer_id: null,
    modo: "por_turno",
    tarifa_km: null,
    observaciones: null,
    bloques: [bloque("camara1", 139497, 139620), bloque("camara2", 139600, 139650)],
  };
  const ctx = { hoy: "2026-12-14", cubiertos: 60 };
  const sinNada = revisarPlanilla({ ...base, ubicacion_id: null, fecha: null, bloques: [] }, ctx);
  assert.equal(sinNada.filter((a) => a.nivel === "error").length, 3);

  const r = revisarPlanilla(base, {
    ...ctx,
    anterior: { fecha: "2026-12-01", km: 139400 },
    existente: true,
    escritos: { camara1: { total: 125, exceso: 63 } },
  });
  assert.equal(r.filter((a) => a.nivel === "error").length, 0);
  assert.ok(r.some((a) => a.campo === "camara1.km_fin" && /KM TOT 125/.test(a.texto)));
  assert.ok(r.some((a) => a.campo === "camara2.km_inicio" && /antes de donde terminó/.test(a.texto)));
  assert.ok(r.some((a) => /97 km sin planilla/.test(a.texto)));
  assert.ok(r.some((a) => /Ya hay una planilla/.test(a.texto)));

  const alReves = revisarPlanilla({ ...base, bloques: [bloque("camara1", 500, 400)] }, ctx);
  assert.ok(alReves.some((a) => a.nivel === "error" && a.campo === "camara1.km_fin"));
  const futura = revisarPlanilla({ ...base, fecha: "2026-12-15" }, ctx);
  assert.ok(futura.some((a) => a.nivel === "error" && a.campo === "fecha"));
});

test("diferencias: lista legible de lo que cambió", async () => {
  const { diferencias } = await import("./planillas");
  const b = (km_fin: number) => ({ tipo: "camara1" as const, hora_entrada: "06:00", hora_salida: "21:00", km_inicio: 100, km_fin, destinos: ["A"], camarografo: "Valentín Correa" });
  const antes = { ubicacion_id: "u1", fecha: "2026-12-02", cliente: "Canal 4", patente_planilla: "008", movil_planilla: "2", chofer_id: null, modo: "por_turno" as const, tarifa_km: null, observaciones: null, km_exceso: 140, bloques: [b(300)] };
  const despues = { ...antes, cliente: "Noticiero", km_exceso: 40, bloques: [b(200), { ...b(250), tipo: "camara2" as const }] };
  const r = diferencias(antes, despues, { ubicaciones: { u1: "Auto 02" } });
  assert.deepEqual(r, [
    "Servicio para: «Canal 4» → «Noticiero»",
    "CÁMARA 1 · KM fin: 300 → 200",
    "Se agregó el turno CÁMARA 2",
    "Km excedidos: 140 → 40",
  ]);
  assert.deepEqual(diferencias(antes, antes), []);
});

test("normalizarMochila: solo el número del redondel, sin ceros adelante", () => {
  assert.equal(normalizarMochila("4"), "4");
  assert.equal(normalizarMochila("04"), "4");
  assert.equal(normalizarMochila(" N° 12 "), "12");
  assert.equal(normalizarMochila("(7)"), "7");
  assert.equal(normalizarMochila(3), "3");
  assert.equal(normalizarMochila("0"), "0");
  assert.equal(normalizarMochila(""), null);
  assert.equal(normalizarMochila("—"), null);
  assert.equal(normalizarMochila(null), null);
  assert.equal(normalizarMochila("123456"), null);
});

test("tarifa del km adicional: la de cada fecha, y sin contraseña ninguna", async () => {
  const { aplicarTarifas, tarifaEn } = await import("./planillas");
  const tarifas = [
    { desde: "2027-03-01", valor: 800 },
    { desde: "2000-01-01", valor: 512.3 },
  ];
  assert.equal(tarifaEn("2026-12-05", tarifas), 512.3);
  assert.equal(tarifaEn("2027-03-01", tarifas), 800);
  assert.equal(tarifaEn("1999-12-31", tarifas), null);
  const planillas = [
    { fecha: "2026-12-05", tarifa_km: 999 },
    { fecha: "2027-04-01", tarifa_km: null },
  ];
  assert.deepEqual(aplicarTarifas(planillas, tarifas).map((p) => p.tarifa_km), [512.3, 800]);
  assert.deepEqual(aplicarTarifas(planillas, null).map((p) => p.tarifa_km), [null, null]);
});

test("horas extra: la jornada es de 8 h; 13 h = 8 h + 5 h extras; dos turnos de la misma persona se suman", async () => {
  const { horasPorPersona, textoHoras, textoExtra } = await import("./planillas");
  const b = (tipo: "lapegue" | "camara1" | "camara2", hora_entrada: string | null, hora_salida: string | null, camarografo: string | null, empleado_id: string | null = null) => ({ tipo, hora_entrada, hora_salida, camarografo, empleado_id });
  const h = horasPorPersona([
    b("camara1", "06:00", "19:00", "Ana"),
    b("camara2", "08:00", "12:00", "Beto"),
    b("lapegue", "14:00", "20:30", "beto"),
    b("lapegue", null, "10:00", "Caro"),
  ]);
  assert.deepEqual(h.map((p) => [p.nombre, p.minutos, p.extra, p.turnos]), [
    ["Ana", 780, 300, ["camara1"]],
    ["Beto", 630, 150, ["camara2", "lapegue"]],
  ]);
  // Un turno que pasa la medianoche.
  assert.equal(horasPorPersona([b("camara1", "16:00", "02:00", null, "e1")], (id) => (id === "e1" ? "Dani" : undefined))[0].extra, 120);
  assert.equal(textoHoras(780), "8 h + 5 h extras");
  assert.equal(textoHoras(510), "8 h + 30 min extras");
  assert.equal(textoHoras(540), "8 h + 1 h extra");
  assert.equal(textoHoras(990), "8 h + 8 h 30 min extras");
  assert.equal(textoHoras(480), "8 h");
  assert.equal(textoHoras(450), "7 h 30 min");
  assert.equal(textoExtra(45), "45 min");
  assert.equal(textoExtra(150), "2 h 30 min");
});
