import assert from "node:assert/strict";
import { test } from "node:test";
import {
  armarReporte,
  describirFiltros,
  leerConsultaReporte,
  parametrosDeConsulta,
  rangoDePeriodo,
  serieDiaria,
  serieParaGrafico,
  techoEje,
  textoParaIA,
  tituloPeriodo,
} from "./reportes";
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

test("períodos: semanas de lunes a domingo y meses enteros", () => {
  // 14/12/2026 es lunes; 20/12 domingo.
  assert.deepEqual(rangoDePeriodo("semana", "2026-12-14"), { desde: "2026-12-14", hasta: "2026-12-20" });
  assert.deepEqual(rangoDePeriodo("semana", "2026-12-20"), { desde: "2026-12-14", hasta: "2026-12-20" });
  assert.deepEqual(rangoDePeriodo("semana_anterior", "2026-12-16"), { desde: "2026-12-07", hasta: "2026-12-13" });
  assert.deepEqual(rangoDePeriodo("mes", "2026-12-14"), { desde: "2026-12-01", hasta: "2026-12-31" });
  assert.deepEqual(rangoDePeriodo("mes_anterior", "2027-03-05"), { desde: "2027-02-01", hasta: "2027-02-28" });
  assert.deepEqual(rangoDePeriodo("mes_anterior", "2027-01-10"), { desde: "2026-12-01", hasta: "2026-12-31" });
  // Rango a mano: se dan vuelta si vienen al revés, fechas inválidas se ignoran.
  assert.deepEqual(rangoDePeriodo("rango", "2026-12-14", "2026-12-10", "2026-11-20"), { desde: "2026-11-20", hasta: "2026-12-10" });
  assert.deepEqual(rangoDePeriodo("rango", "2026-12-14", "2026-02-30", ""), { desde: "2026-12-01", hasta: "2026-12-14" });
  assert.equal(rangoDePeriodo("rango", "2026-12-14", "2010-01-01", "2026-12-14").desde, "2024-12-14");

  assert.equal(tituloPeriodo("semana", { desde: "2026-12-07", hasta: "2026-12-13" }), "Semana del 07/12 al 13/12/2026");
  assert.equal(tituloPeriodo("mes", { desde: "2026-12-01", hasta: "2026-12-31" }), "Diciembre 2026");
  assert.equal(tituloPeriodo("rango", { desde: "2026-11-20", hasta: "2026-12-10" }), "Del 20/11/2026 al 10/12/2026");
});

test("consulta desde la URL: período por defecto, filtros limpios e ida y vuelta", () => {
  const c = leerConsultaReporte({ periodo: "nada", ubicacion: "no-es-uuid", camarografo: " Ana  (Pérez) ", cliente: "" }, "2026-12-14");
  assert.equal(c.periodo, "semana");
  assert.equal(c.filtros.ubicacion, undefined);
  assert.equal(c.filtros.camarografo, "Ana Pérez");
  assert.equal(c.filtros.cliente, undefined);

  const id = "0b9a3c1e-1111-4222-8333-944445555666";
  const r = leerConsultaReporte(new URLSearchParams({ periodo: "rango", desde: "2026-11-01", hasta: "2026-11-30", ubicacion: id }), "2026-12-14");
  assert.deepEqual(r.rango, { desde: "2026-11-01", hasta: "2026-11-30" });
  assert.equal(parametrosDeConsulta(r).toString(), `periodo=rango&desde=2026-11-01&hasta=2026-11-30&ubicacion=${id}`);
  assert.equal(parametrosDeConsulta(c).toString(), "periodo=semana&camarografo=Ana+P%C3%A9rez");
  assert.equal(describirFiltros(r.filtros, "Auto 02"), "Auto 02");
});

test("leerConsultaReporte: la mochila queda como número y vuelve a la URL", () => {
  const c = leerConsultaReporte({ periodo: "mes", mochila: "04" }, "2026-12-14");
  assert.equal(c.filtros.mochila, "4");
  assert.equal(parametrosDeConsulta(c).get("mochila"), "4");
  assert.equal(describirFiltros(c.filtros), "mochila 4");
  assert.equal(leerConsultaReporte({ mochila: "abc" }, "2026-12-14").filtros.mochila, undefined);
});

test("reporte: totales, por móvil, por día, camarógrafos, clientes y viajes ordenados", () => {
  const planillas: Planilla[] = [
    planilla({
      id: "p1",
      fecha: "2026-12-02",
      cliente: "Noticiero",
      km_total: 150,
      km_exceso: 30,
      tarifa_km: 100,
      bloques: [
        bloque({ tipo: "camara1", km_inicio: 1000, km_fin: 1090, km_total: 90, km_exceso: 30, camarografo: "Ana Pérez", destinos: ["Rosario"] }),
        bloque({ tipo: "lapegue", km_inicio: 940, km_fin: 1000, km_total: 60, km_exceso: 0, camarografo: "Juan", hora_entrada: "06:00", hora_salida: "08:00" }),
        bloque({ tipo: "camara2" }), // vacío: no cuenta
      ],
    }),
    planilla({
      id: "p2",
      fecha: "2026-12-01",
      ubicacion: { id: "a2", codigo: "Auto 02", patente: "078" },
      cliente: "noticiero",
      modo: "todo_junto",
      km_total: 200,
      km_exceso: 140,
      bloques: [
        bloque({ tipo: "camara1", km_total: 150, camarografo: "ana perez" }),
        bloque({ tipo: "camara2", km_total: 50, camarografo: "Luis" }),
      ],
    }),
    planilla({ id: "p3", fecha: "2026-12-02", ubicacion: { id: "a2", codigo: "Auto 02", patente: "078" }, km_total: 40, bloques: [bloque({ tipo: "camara1", km_total: 40 })] }),
  ];

  const r = armarReporte(planillas);
  assert.equal(r.planillas, 3);
  assert.equal(r.km, 390);
  assert.equal(r.exceso, 170);
  assert.equal(r.importe, 3000);
  assert.equal(r.dias, 2);
  assert.equal(r.promedioDiario, 195);
  assert.deepEqual(
    r.porMovil.map((m) => [m.codigo, m.planillas, m.dias, m.km, m.exceso, m.importe]),
    [
      ["Auto 02", 2, 2, 240, 140, null],
      ["Auto 01", 1, 1, 150, 30, 3000],
    ],
  );
  assert.deepEqual(
    r.porDia.map((d) => [d.fecha, d.moviles, d.km]),
    [
      ["2026-12-01", 1, 200],
      ["2026-12-02", 2, 190],
    ],
  );
  assert.deepEqual(
    r.porCamarografo.map((c) => [c.nombre, c.turnos, c.km]),
    [
      ["Ana Pérez", 2, 240],
      ["Juan", 1, 60],
      ["Luis", 1, 50],
    ],
  );
  assert.deepEqual(
    r.porCliente.map((c) => [c.cliente, c.planillas, c.km]),
    [
      ["Noticiero", 2, 350],
      ["Sin cliente", 1, 40],
    ],
  );
  // Viajes: por fecha, móvil y orden de turno (LAPEGUE antes que CÁMARA 1); el turno vacío no aparece.
  assert.deepEqual(
    r.viajes.map((v) => `${v.fecha} ${v.movil} ${v.tipo}`),
    ["2026-12-01 Auto 02 camara1", "2026-12-01 Auto 02 camara2", "2026-12-02 Auto 01 lapegue", "2026-12-02 Auto 01 camara1", "2026-12-02 Auto 02 camara1"],
  );
  assert.equal(r.viajes[0].km_exceso, null, "en 'todo junto' el exceso no es por turno");

  // Serie diaria con huecos en cero.
  assert.deepEqual(
    serieDiaria(r, "2026-11-30", "2026-12-03").map((d) => d.km),
    [0, 200, 190, 0],
  );

  const texto = textoParaIA(r, "Semana", "", 60);
  assert.match(texto, /km totales: 390 \| km excedidos: 170/);
  assert.match(texto, /2026-12-02 \| Auto 01 \| LAPEGUE \| 06:00 a 08:00 \| 940 \| 1000 \| 60 \| 0 \| Juan/);
});

test("con filtro de camarógrafo cuentan solo sus turnos y el exceso de esos turnos", () => {
  const planillas: Planilla[] = [
    planilla({
      id: "p1",
      fecha: "2026-12-02",
      km_total: 150,
      km_exceso: 30,
      bloques: [
        bloque({ tipo: "camara1", km_total: 90, km_exceso: 30, camarografo: "Ana Pérez" }),
        bloque({ tipo: "lapegue", km_total: 60, km_exceso: 0, camarografo: "Juan" }),
      ],
    }),
    planilla({
      id: "p2",
      fecha: "2026-12-01",
      km_total: 200,
      km_exceso: 140,
      // Cámara 1 y 2 comparten los 60: Cámara 1 excede 90 y Cámara 2 los 50 enteros.
      bloques: [bloque({ tipo: "camara1", km_total: 150, km_exceso: 90, camarografo: "ana perez" }), bloque({ tipo: "camara2", km_total: 50, km_exceso: 50, camarografo: "Luis" })],
    }),
    planilla({ id: "p3", fecha: "2026-12-03", km_total: 40, bloques: [bloque({ tipo: "camara1", km_total: 40, camarografo: "Luis" })] }),
  ];
  const r = armarReporte(planillas, "Ana Perez");
  assert.equal(r.soloCamarografo, "Ana Perez");
  assert.equal(r.planillas, 2);
  assert.equal(r.km, 240);
  assert.equal(r.exceso, 120); // 30 + 90
  assert.equal(r.dias, 2);
  assert.deepEqual(
    r.viajes.map((v) => v.camarografo),
    ["ana perez", "Ana Pérez"],
  );
});

test("gráfico: por día en rangos cortos, por semana en los largos; tope redondo del eje", () => {
  const r = armarReporte([
    planilla({ id: "p1", fecha: "2026-12-02", km_total: 150, km_exceso: 30, bloques: [bloque({ tipo: "camara1", km_total: 150 })] }),
    planilla({ id: "p2", fecha: "2026-12-04", km_total: 50, bloques: [bloque({ tipo: "camara1", km_total: 50 })] }),
  ]);
  const semana = serieParaGrafico(r, "2026-11-30", "2026-12-06");
  assert.equal(semana.porSemana, false);
  assert.deepEqual(
    semana.puntos.map((p) => [p.etiqueta, p.km]),
    [["lun 30", 0], ["mar 01", 0], ["mié 02", 150], ["jue 03", 0], ["vie 04", 50], ["sáb 05", 0], ["dom 06", 0]],
  );
  assert.equal(serieParaGrafico(r, "2026-12-01", "2026-12-31").puntos[1].etiqueta, "2");

  const largo = serieParaGrafico(r, "2026-10-01", "2026-12-31");
  assert.equal(largo.porSemana, true);
  const semanaConDatos = largo.puntos.find((p) => p.km > 0)!;
  assert.deepEqual([semanaConDatos.clave, semanaConDatos.km, semanaConDatos.exceso, semanaConDatos.planillas], ["2026-11-30", 200, 30, 2]);
  assert.equal(largo.puntos[0].clave, "2026-09-28", "la primera semana arranca el lunes anterior");

  assert.deepEqual([0, 7, 10, 120, 199, 201, 380, 4100].map(techoEje), [100, 10, 10, 200, 200, 250, 500, 5000]);
});

test("horas extra por camarógrafo: más de 8 h por día, sumando las planillas de ese día", () => {
  const r = armarReporte([
    planilla({ id: "p1", fecha: "2026-12-01", bloques: [bloque({ tipo: "camara1", hora_entrada: "06:00", hora_salida: "11:00", camarografo: "Ana" })] }),
    planilla({ id: "p2", fecha: "2026-12-01", bloques: [bloque({ tipo: "camara1", hora_entrada: "14:00", hora_salida: "19:00", camarografo: "ana" })] }),
    planilla({ id: "p3", fecha: "2026-12-02", bloques: [bloque({ tipo: "camara1", hora_entrada: "08:00", hora_salida: "21:00", camarografo: "Ana" })] }),
    planilla({ id: "p4", fecha: "2026-12-02", bloques: [bloque({ tipo: "camara2", hora_entrada: "08:00", hora_salida: "15:00", camarografo: "Beto" })] }),
  ]);
  const ana = r.porCamarografo.find((c) => c.nombre === "Ana")!;
  const beto = r.porCamarografo.find((c) => c.nombre === "Beto")!;
  // Día 1: 5 h + 5 h = 10 h → 2 h extra. Día 2: 13 h → 5 h extra.
  assert.deepEqual([ana.minutos, ana.extra], [23 * 60, 7 * 60]);
  assert.deepEqual([beto.minutos, beto.extra], [7 * 60, 0]);
  assert.equal(r.horasExtra, 7 * 60);
});
