import assert from "node:assert/strict";
import { test } from "node:test";
import {
  estadoService,
  estadosService,
  kmActual,
  kmDeLecturas,
  leerKm,
  ordenarMantenimientos,
  sumarDias,
  textoFechaMantenimiento,
  ultimoDe,
  validarMantenimiento,
  type Mantenimiento,
} from "./mantenimiento";
import { armarVencimientos } from "./vencimientos";

const form = (datos: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(datos)) f.set(k, v);
  return f;
};

const HOY = "2026-12-14";

test("leerKm acepta puntos, espacios y 'km'", () => {
  assert.equal(leerKm("120.000"), 120000);
  assert.equal(leerKm("120000 km"), 120000);
  assert.equal(leerKm(" 98 500 "), 98500);
  assert.equal(leerKm(""), null);
  assert.equal(leerKm("mucho"), undefined);
  assert.equal(leerKm("9.999.999"), undefined);
});

test("sumarDias cruza meses y años", () => {
  assert.equal(sumarDias("2026-12-25", 10), "2027-01-04");
  assert.equal(sumarDias("2026-03-01", -1), "2026-02-28");
});

test("kmDeLecturas toma el último km y el ritmo de los últimos 90 días", () => {
  const km = kmDeLecturas([
    { fecha: "2026-11-01", km: 100000 },
    { fecha: "2026-12-01", km: 103000 },
    { fecha: "2026-11-15", km: 101500 },
  ]);
  assert.deepEqual(km, { km: 103000, fecha: "2026-12-01", kmPorDia: 100, retrocede: null });
  // Con menos de una semana de datos no hay ritmo.
  assert.equal(kmDeLecturas([{ fecha: "2026-12-01", km: 1 }, { fecha: "2026-12-03", km: 500 }])?.kmPorDia, null);
  // Un km mal leído (ritmo imposible) no da ritmo.
  assert.equal(kmDeLecturas([{ fecha: "2026-11-01", km: 1000 }, { fecha: "2026-11-11", km: 900000 }])?.kmPorDia, null);
  assert.equal(kmDeLecturas([]), null);
});

test("kmDeLecturas avisa si la última planilla tiene menos km que una anterior", () => {
  const km = kmDeLecturas([
    { fecha: "2026-12-01", km: 139466 },
    { fecha: "2026-12-02", km: 193620 },
    { fecha: "2026-12-03", km: 139780 },
  ]);
  assert.deepEqual(km?.retrocede, { fecha: "2026-12-02", km: 193620 });
  assert.equal(kmDeLecturas([{ fecha: "2026-12-01", km: 1 }, { fecha: "2026-12-02", km: 2 }])?.retrocede, null);
});

test("kmActual: el guardado manda, con el ritmo de las planillas", () => {
  const planillas = { km: 106193, fecha: "2026-12-07", kmPorDia: 80, retrocede: null };
  // Sin la migración de km: las planillas recientes.
  assert.deepEqual(kmActual({}, planillas), { ...planillas, origen: "planilla" });
  assert.equal(kmActual({}, undefined), null);
  // Guardado de una planilla vieja (más de 6 meses): igual se muestra.
  assert.deepEqual(kmActual({ km_actual: 90000, km_actual_fecha: "2026-03-01", km_actual_origen: "planilla" }, undefined), {
    km: 90000,
    fecha: "2026-03-01",
    kmPorDia: null,
    origen: "planilla",
    retrocede: null,
  });
  // A mano, más nuevo que la planilla: el de mano, con el ritmo de las planillas.
  const manual = kmActual({ km_actual: 106500, km_actual_fecha: "2026-12-10", km_actual_origen: "manual" }, planillas);
  assert.equal(manual?.km, 106500);
  assert.equal(manual?.origen, "manual");
  assert.equal(manual?.kmPorDia, 80);
  // Una planilla posterior al guardado gana (por si el guardado quedó atrasado).
  assert.equal(kmActual({ km_actual: 100000, km_actual_fecha: "2026-12-01", km_actual_origen: "manual" }, planillas)?.km, 106193);
});

test("estadosService usa el km guardado del móvil", () => {
  const v = { id: "a", service_proximo_km: 110000, km_actual: 109000, km_actual_fecha: "2026-12-10", km_actual_origen: "manual" as const };
  assert.equal(estadosService([v], {}, HOY).a.faltanKm, 1000);
});

test("estadoService sin próximo cargado no avisa", () => {
  const e = estadoService({ service_proximo_km: null, service_proxima_fecha: null }, null, HOY);
  assert.equal(e.nivel, null);
  assert.equal(e.detalle, "Próximo service sin cargar");
});

test("estadoService por km calcula la fecha con el ritmo y avisa 4 semanas antes", () => {
  const km = { km: 110000, fecha: "2026-12-10", kmPorDia: 100 };
  // Faltan 10.000 km a 100 por día: 100 días → lejos.
  const lejos = estadoService({ service_proximo_km: 120000 }, km, HOY);
  assert.equal(lejos.nivel, "ok");
  assert.equal(lejos.faltanKm, 10000);
  assert.equal(lejos.fecha, sumarDias("2026-12-10", 100));
  assert.equal(lejos.estimada, true);
  // Faltan 2.000 km: 20 días → pronto.
  const pronto = estadoService({ service_proximo_km: 112000 }, km, HOY);
  assert.equal(pronto.nivel, "pronto");
  // Ya se pasó.
  const pasado = estadoService({ service_proximo_km: 109000 }, km, HOY);
  assert.equal(pasado.nivel, "vencido");
  assert.match(pasado.detalle, /pasado por 1\.000 km/);
});

test("estadoService sin ritmo avisa cuando faltan 1.500 km o menos", () => {
  const km = { km: 110000, fecha: "2026-12-10", kmPorDia: null };
  assert.equal(estadoService({ service_proximo_km: 111000 }, km, HOY).nivel, "pronto");
  assert.equal(estadoService({ service_proximo_km: 115000 }, km, HOY).nivel, "ok");
  // Sin planillas con km no hay con qué comparar.
  assert.equal(estadoService({ service_proximo_km: 115000 }, null, HOY).nivel, null);
});

test("estadoService por fecha: manda la que llegue antes", () => {
  const km = { km: 110000, fecha: "2026-12-10", kmPorDia: 100 };
  const porFecha = estadoService({ service_proximo_km: 120000, service_proxima_fecha: "2027-01-05" }, km, HOY);
  assert.equal(porFecha.fecha, "2027-01-05");
  assert.equal(porFecha.estimada, false);
  assert.equal(porFecha.nivel, "pronto");
  const soloFecha = estadoService({ service_proxima_fecha: "2026-12-01" }, null, HOY);
  assert.equal(soloFecha.nivel, "vencido");
});

test("estadosService no avisa nada antes de la migración (sin el campo)", () => {
  const r = estadosService([{ id: "a" }, { id: "b", service_proximo_km: 50000 }], { b: { km: 49500, fecha: HOY, kmPorDia: null } }, HOY);
  assert.deepEqual(Object.keys(r), ["b"]);
  assert.equal(r.b.nivel, "pronto");
});

test("armarVencimientos suma el service con link a la ficha", () => {
  const vehiculo = {
    id: "v1",
    codigo: "Auto 01",
    patente: null,
    seguro_vencimiento: null,
    vtv_vencimiento: null,
    patente_vencimiento: null,
    service_proximo_km: 112000,
  };
  const servicios = estadosService([vehiculo], { v1: { km: 110000, fecha: "2026-12-10", kmPorDia: 100 } }, HOY);
  const lista = armarVencimientos([vehiculo] as never, [], HOY, undefined, servicios);
  const s = lista.find((x) => x.tipo === "service");
  assert.ok(s);
  assert.equal(s.href, "/ubicaciones/v1#mantenimiento");
  assert.equal(s.aproximada, true);
});

const registro = (r: Partial<Mantenimiento>): Mantenimiento => ({
  id: crypto.randomUUID(),
  ubicacion_id: "v1",
  tipo: "service",
  fecha: null,
  solo_mes: false,
  km: null,
  descripcion: "x",
  ...r,
});

test("textos, último service y orden del historial", () => {
  assert.equal(textoFechaMantenimiento({ fecha: "2025-05-01", solo_mes: true }), "mayo 2025");
  assert.equal(textoFechaMantenimiento({ fecha: "2025-05-12", solo_mes: false }), "12/05/2025");
  assert.equal(textoFechaMantenimiento({ fecha: null, solo_mes: false }), "Pendiente");

  const viejo = registro({ fecha: "2025-01-10" });
  const nuevo = registro({ fecha: "2026-06-10" });
  const reparacion = registro({ tipo: "reparacion", fecha: "2026-11-01" });
  const pendiente = registro({ tipo: "reparacion" });
  assert.equal(ultimoDe([viejo, reparacion, nuevo, pendiente], "service"), nuevo);
  assert.deepEqual(ordenarMantenimientos([viejo, reparacion, pendiente, nuevo]), [pendiente, reparacion, nuevo, viejo]);
});

test("validarMantenimiento: service con próximo", () => {
  const ok = validarMantenimiento(
    form({ tipo: "service", fecha: "2026-12-01", km: "110.000", descripcion: "  Aceite y   filtros ", proximo_km: "120.000", proxima_fecha: "" }),
    HOY,
  );
  assert.ok("datos" in ok);
  assert.deepEqual(ok.datos, { tipo: "service", fecha: "2026-12-01", solo_mes: false, km: 110000, descripcion: "Aceite y filtros" });
  assert.deepEqual(ok.proximo, { service_proximo_km: 120000, service_proxima_fecha: null });
});

test("validarMantenimiento: pendiente, solo el mes y errores", () => {
  const pendiente = validarMantenimiento(form({ tipo: "reparacion", pendiente: "on", descripcion: "Cambiar pastillas" }), HOY);
  assert.ok("datos" in pendiente);
  assert.equal(pendiente.datos.fecha, null);
  assert.equal(pendiente.proximo, null);

  const mes = validarMantenimiento(form({ tipo: "neumaticos", fecha: "2025-05-17", solo_mes: "on", descripcion: "Rotación" }), HOY);
  assert.ok("datos" in mes);
  assert.equal(mes.datos.fecha, "2025-05-01");
  assert.equal(mes.datos.solo_mes, true);

  assert.ok("error" in validarMantenimiento(form({ tipo: "otro", fecha: "2026-12-01", descripcion: "x" }), HOY));
  assert.ok("error" in validarMantenimiento(form({ tipo: "service", fecha: "2026-12-01", descripcion: " " }), HOY));
  assert.ok("error" in validarMantenimiento(form({ tipo: "service", descripcion: "x" }), HOY));
  assert.ok("error" in validarMantenimiento(form({ tipo: "service", fecha: "2026-12-20", descripcion: "x" }), HOY));
  assert.ok("error" in validarMantenimiento(form({ tipo: "service", fecha: "2026-02-30", descripcion: "x" }), HOY));
  assert.ok("error" in validarMantenimiento(form({ tipo: "service", fecha: "2026-12-01", km: "abc", descripcion: "x" }), HOY));
  assert.ok("error" in validarMantenimiento(form({ tipo: "service", fecha: "2026-12-01", km: "110000", proximo_km: "100000", descripcion: "x" }), HOY));
  assert.ok("error" in validarMantenimiento(form({ tipo: "service", fecha: "2026-12-01", proxima_fecha: "2026-11-01", descripcion: "x" }), HOY));
});
