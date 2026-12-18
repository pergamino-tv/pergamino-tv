/**
 * Reportes de kilómetros: períodos, filtros y cuentas sobre las planillas.
 * Lo usan la página, las exportaciones y el resumen con IA (navegador y servidor).
 */
import { importeExceso, JORNADA_MINUTOS, minutosEntre, NOMBRE_BLOQUE, normalizarMochila, normalizarNombre, TIPOS_BLOQUE, type TipoBloque } from "@/lib/planillas";
import type { FiltrosPlanillas, Planilla } from "@/lib/tipos";

export type Periodo = "semana" | "semana_anterior" | "mes" | "mes_anterior" | "rango";

export const PERIODOS: { valor: Periodo; nombre: string }[] = [
  { valor: "semana", nombre: "Esta semana" },
  { valor: "semana_anterior", nombre: "Semana anterior" },
  { valor: "mes", nombre: "Este mes" },
  { valor: "mes_anterior", nombre: "Mes anterior" },
  { valor: "rango", nombre: "Elegir fechas" },
];

/** Un rango elegido a mano no puede pasar de 2 años (para no traer la base entera). */
export const DIAS_MAXIMOS_RANGO = 731;

// ---------------------------------------------------------------------------
// Fechas
// ---------------------------------------------------------------------------

const comoFecha = (dia: string) => new Date(`${dia}T12:00:00Z`);
const comoDia = (d: Date) => d.toISOString().slice(0, 10);

export function sumarDias(dia: string, n: number): string {
  const d = comoFecha(dia);
  d.setUTCDate(d.getUTCDate() + n);
  return comoDia(d);
}

/** "2026-12" → "2026-12-31" */
function finDeMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  return comoDia(new Date(Date.UTC(a, m, 0, 12)));
}

/** Todos los días entre `desde` y `hasta` (inclusive). */
export function diasEntre(desde: string, hasta: string): string[] {
  const dias: string[] = [];
  for (let d = desde; d <= hasta && dias.length <= DIAS_MAXIMOS_RANGO; d = sumarDias(d, 1)) dias.push(d);
  return dias;
}

const RE_DIA = /^\d{4}-\d{2}-\d{2}$/;
const diaValido = (v: string | undefined) => (v && RE_DIA.test(v) && !Number.isNaN(comoFecha(v).getTime()) && comoDia(comoFecha(v)) === v ? v : "");

/** Desde y hasta (inclusive) de un período. Las semanas van de lunes a domingo. */
export function rangoDePeriodo(periodo: Periodo, hoy: string, desde = "", hasta = ""): { desde: string; hasta: string } {
  switch (periodo) {
    case "semana":
    case "semana_anterior": {
      const lunes = sumarDias(hoy, -((comoFecha(hoy).getUTCDay() + 6) % 7));
      const inicio = periodo === "semana" ? lunes : sumarDias(lunes, -7);
      return { desde: inicio, hasta: sumarDias(inicio, 6) };
    }
    case "mes":
      return { desde: `${hoy.slice(0, 7)}-01`, hasta: finDeMes(hoy.slice(0, 7)) };
    case "mes_anterior": {
      const anterior = sumarDias(`${hoy.slice(0, 7)}-01`, -1).slice(0, 7);
      return { desde: `${anterior}-01`, hasta: finDeMes(anterior) };
    }
    case "rango": {
      let d = diaValido(desde) || `${hoy.slice(0, 7)}-01`;
      let h = diaValido(hasta) || (d > hoy ? d : hoy);
      if (d > h) [d, h] = [h, d];
      if (diasEntre(d, h).length > DIAS_MAXIMOS_RANGO) d = sumarDias(h, -(DIAS_MAXIMOS_RANGO - 1));
      return { desde: d, hasta: h };
    }
  }
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const ddmm = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
const ddmmaaaa = (dia: string) => `${ddmm(dia)}/${dia.slice(0, 4)}`;

const DIAS_SEMANA = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

/** "2026-12-07" → "lun 07/12" */
export function fechaConDia(dia: string): string {
  return `${DIAS_SEMANA[comoFecha(dia).getUTCDay()]} ${ddmm(dia)}`;
}

/** "Semana del 07/12 al 13/12/2026", "Diciembre 2026", "Del 01/11/2026 al 15/12/2026". */
export function tituloPeriodo(periodo: Periodo, rango: { desde: string; hasta: string }): string {
  if (periodo === "semana" || periodo === "semana_anterior") return `Semana del ${ddmm(rango.desde)} al ${ddmmaaaa(rango.hasta)}`;
  if (periodo === "mes" || periodo === "mes_anterior") {
    const mes = MESES[Number(rango.desde.slice(5, 7)) - 1];
    return `${mes[0].toUpperCase()}${mes.slice(1)} ${rango.desde.slice(0, 4)}`;
  }
  return rango.desde === rango.hasta ? `El ${ddmmaaaa(rango.desde)}` : `Del ${ddmmaaaa(rango.desde)} al ${ddmmaaaa(rango.hasta)}`;
}

// ---------------------------------------------------------------------------
// Filtros desde la URL
// ---------------------------------------------------------------------------

export type ConsultaReporte = {
  periodo: Periodo;
  rango: { desde: string; hasta: string };
  /** Para `buscarPlanillas` (incluye desde y hasta). */
  filtros: FiltrosPlanillas & { desde: string; hasta: string };
};

type Parametros = Record<string, string | string[] | undefined> | URLSearchParams;

const uno = (sp: Parametros, clave: string): string => {
  const v = sp instanceof URLSearchParams ? sp.get(clave) : sp[clave];
  return String(Array.isArray(v) ? v[0] : (v ?? ""));
};
const limpiarTexto = (v: string, max = 60) => v.replace(/[,()"\\%*]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Lee período y filtros de la URL (página, exportaciones y resumen usan la misma). */
export function leerConsultaReporte(sp: Parametros, hoy: string): ConsultaReporte {
  const valor = uno(sp, "periodo");
  const periodo = PERIODOS.some((p) => p.valor === valor) ? (valor as Periodo) : "semana";
  const rango = rangoDePeriodo(periodo, hoy, uno(sp, "desde"), uno(sp, "hasta"));
  const filtros: ConsultaReporte["filtros"] = { ...rango };
  const ubicacion = uno(sp, "ubicacion");
  if (RE_UUID.test(ubicacion)) filtros.ubicacion = ubicacion.toLowerCase();
  for (const campo of ["patente", "camarografo", "cliente"] as const) {
    const v = limpiarTexto(uno(sp, campo));
    if (v) filtros[campo] = v;
  }
  const mochila = normalizarMochila(uno(sp, "mochila"));
  if (mochila) filtros.mochila = mochila;
  return { periodo, rango, filtros };
}

/** La consulta como parámetros de URL (para enlaces y exportaciones). */
export function parametrosDeConsulta(c: ConsultaReporte): URLSearchParams {
  const p = new URLSearchParams({ periodo: c.periodo });
  if (c.periodo === "rango") {
    p.set("desde", c.rango.desde);
    p.set("hasta", c.rango.hasta);
  }
  for (const campo of ["ubicacion", "patente", "camarografo", "cliente", "mochila"] as const) {
    const v = c.filtros[campo];
    if (v) p.set(campo, v);
  }
  return p;
}

// ---------------------------------------------------------------------------
// Cuentas
// ---------------------------------------------------------------------------

export type ViajeReporte = {
  planilla_id: string;
  fecha: string;
  movil: string;
  patente: string | null;
  /** Número de mochila de la planilla (el del redondel, al lado de la patente). */
  mochila: string | null;
  cliente: string | null;
  tipo: TipoBloque;
  hora_entrada: string | null;
  hora_salida: string | null;
  km_inicio: number | null;
  km_fin: number | null;
  km_total: number | null;
  /** Solo por turno; en "todo junto" el exceso es de la planilla entera. */
  km_exceso: number | null;
  /** Minutos del turno por encima de la jornada de 8 h (null sin horario). */
  extra: number | null;
  camarografo: string | null;
  destinos: string[];
};

export type FilaMovil = {
  id: string;
  codigo: string;
  patente: string | null;
  planillas: number;
  dias: number;
  km: number;
  exceso: number;
  importe: number | null;
};

export type FilaDia = { fecha: string; planillas: number; moviles: number; km: number; exceso: number };
export type FilaCamarografo = {
  nombre: string;
  turnos: number;
  km: number;
  /** Minutos trabajados (turnos con horario). */
  minutos: number;
  /** Minutos por encima de 8 h en cada día (sumando sus turnos de ese día). */
  extra: number;
};
export type FilaCliente = { cliente: string; planillas: number; km: number; exceso: number };

export type Reporte = {
  planillas: number;
  km: number;
  exceso: number;
  /** Importe del exceso de las planillas con tarifa; null si ninguna tiene. */
  importe: number | null;
  /** Días con al menos una planilla. */
  dias: number;
  /** Km por día trabajado. */
  promedioDiario: number;
  porMovil: FilaMovil[];
  porDia: FilaDia[];
  porCamarografo: FilaCamarografo[];
  /** Minutos de horas extra de todos (jornada de 8 h por persona y por día). */
  horasExtra: number;
  porCliente: FilaCliente[];
  viajes: ViajeReporte[];
  /** Con filtro de camarógrafo se cuentan solo sus turnos. */
  soloCamarografo: string | null;
};

const redondear = (n: number) => Math.round(n * 10) / 10;
const compararMovil = (a: string, b: string) => a.localeCompare(b, "es", { numeric: true });

/** Horas adicionales de un turno: lo que pasa de la jornada de 8 h. */
function extraTurno(entrada: string | null, salida: string | null): number | null {
  const minutos = minutosEntre(entrada, salida);
  return minutos == null ? null : Math.max(0, minutos - JORNADA_MINUTOS);
}

const bloqueVacio = (b: Planilla["bloques"][number]) =>
  b.km_inicio == null && b.km_fin == null && b.km_total == null && !b.hora_entrada && !b.hora_salida && !b.camarografo?.trim() && b.destinos.length === 0;

/**
 * Lo que aporta cada planilla al reporte. Con filtro de camarógrafo, solo sus
 * turnos; si la planilla es "todo junto", su exceso se reparte entre los
 * turnos según los km de cada uno.
 */
function aporte(p: Planilla, camarografo: string | null) {
  const bloques = p.bloques.filter((b) => !bloqueVacio(b));
  if (!camarografo) return { bloques, km: p.km_total, exceso: p.km_exceso };
  const propios = bloques.filter((b) => b.camarografo && normalizarNombre(b.camarografo).includes(camarografo));
  const km = propios.reduce((s, b) => s + (b.km_total ?? 0), 0);
  // Cada turno tiene su parte del exceso (Cámara 1 y 2 comparten los km cubiertos; LAPEGUE no suma).
  const exceso = propios.reduce((s, b) => s + (b.km_exceso ?? 0), 0);
  return { bloques: propios, km, exceso };
}

export function armarReporte(planillas: Planilla[], filtroCamarografo?: string | null): Reporte {
  const camarografo = filtroCamarografo ? normalizarNombre(filtroCamarografo) : null;
  const moviles = new Map<string, FilaMovil & { fechas: Set<string> }>();
  const dias = new Map<string, FilaDia & { ids: Set<string> }>();
  const camarografos = new Map<string, FilaCamarografo & { porDia: Map<string, number> }>();
  const clientes = new Map<string, FilaCliente>();
  const viajes: ViajeReporte[] = [];
  let km = 0;
  let exceso = 0;
  let importe: number | null = null;
  let cuenta = 0;

  for (const p of planillas) {
    const a = aporte(p, camarografo);
    if (camarografo && a.bloques.length === 0) continue;
    cuenta++;
    km += a.km;
    exceso += a.exceso;
    const plata = importeExceso(a.exceso, p.tarifa_km);
    if (plata != null) importe = (importe ?? 0) + plata;

    const m =
      moviles.get(p.ubicacion.id) ??
      { id: p.ubicacion.id, codigo: p.ubicacion.codigo, patente: p.ubicacion.patente, planillas: 0, dias: 0, km: 0, exceso: 0, importe: null, fechas: new Set<string>() };
    m.planillas++;
    m.km += a.km;
    m.exceso += a.exceso;
    if (plata != null) m.importe = (m.importe ?? 0) + plata;
    m.fechas.add(p.fecha);
    moviles.set(p.ubicacion.id, m);

    const d = dias.get(p.fecha) ?? { fecha: p.fecha, planillas: 0, moviles: 0, km: 0, exceso: 0, ids: new Set<string>() };
    d.planillas++;
    d.km += a.km;
    d.exceso += a.exceso;
    d.ids.add(p.ubicacion.id);
    dias.set(p.fecha, d);

    const nombreCliente = p.cliente?.trim() || "Sin cliente";
    const c = clientes.get(normalizarNombre(nombreCliente)) ?? { cliente: nombreCliente, planillas: 0, km: 0, exceso: 0 };
    c.planillas++;
    c.km += a.km;
    c.exceso += a.exceso;
    clientes.set(normalizarNombre(nombreCliente), c);

    for (const b of a.bloques) {
      viajes.push({
        planilla_id: p.id,
        fecha: p.fecha,
        movil: p.ubicacion.codigo,
        patente: p.ubicacion.patente,
        mochila: normalizarMochila(p.movil_planilla),
        cliente: p.cliente,
        tipo: b.tipo,
        hora_entrada: b.hora_entrada,
        hora_salida: b.hora_salida,
        km_inicio: b.km_inicio,
        km_fin: b.km_fin,
        km_total: b.km_total,
        km_exceso: b.km_exceso,
        extra: extraTurno(b.hora_entrada, b.hora_salida),
        camarografo: b.camarografo?.trim() || null,
        destinos: b.destinos,
      });
      const nombre = b.camarografo?.trim();
      if (nombre) {
        const clave = normalizarNombre(nombre);
        const f = camarografos.get(clave) ?? { nombre, turnos: 0, km: 0, minutos: 0, extra: 0, porDia: new Map<string, number>() };
        f.turnos++;
        f.km += b.km_total ?? 0;
        const minutos = minutosEntre(b.hora_entrada, b.hora_salida);
        if (minutos != null) {
          f.minutos += minutos;
          f.porDia.set(p.fecha, (f.porDia.get(p.fecha) ?? 0) + minutos);
        }
        camarografos.set(clave, f);
      }
    }
  }

  const orden = (t: TipoBloque) => TIPOS_BLOQUE.indexOf(t);
  // Cada día, por número de mochila (de la 1 a la más alta); las planillas sin mochila, al final.
  const numeroMochila = (v: ViajeReporte) => (v.mochila == null ? Number.POSITIVE_INFINITY : Number(v.mochila));
  viajes.sort(
    (a, b) =>
      a.fecha.localeCompare(b.fecha) ||
      numeroMochila(a) - numeroMochila(b) ||
      compararMovil(a.movil, b.movil) ||
      orden(a.tipo) - orden(b.tipo),
  );
  const diasTrabajados = dias.size;

  // Horas extra: por persona y por día, lo que pasa de la jornada de 8 h.
  const filasCamarografo: FilaCamarografo[] = [...camarografos.values()]
    .map(({ porDia, ...f }) => ({
      ...f,
      km: redondear(f.km),
      extra: [...porDia.values()].reduce((s, m) => s + Math.max(0, m - JORNADA_MINUTOS), 0),
    }))
    .sort((a, b) => b.turnos - a.turnos || b.km - a.km || a.nombre.localeCompare(b.nombre));

  return {
    planillas: cuenta,
    km: redondear(km),
    exceso: redondear(exceso),
    importe: importe == null ? null : Math.round(importe * 100) / 100,
    dias: diasTrabajados,
    promedioDiario: diasTrabajados ? redondear(km / diasTrabajados) : 0,
    porMovil: [...moviles.values()]
      .map(({ fechas, ...f }) => ({ ...f, dias: fechas.size, km: redondear(f.km), exceso: redondear(f.exceso) }))
      .sort((a, b) => b.km - a.km || compararMovil(a.codigo, b.codigo)),
    porDia: [...dias.values()]
      .map(({ ids, ...f }) => ({ ...f, moviles: ids.size, km: redondear(f.km), exceso: redondear(f.exceso) }))
      .sort((a, b) => a.fecha.localeCompare(b.fecha)),
    porCamarografo: filasCamarografo,
    horasExtra: filasCamarografo.reduce((s, f) => s + f.extra, 0),
    porCliente: [...clientes.values()]
      .map((f) => ({ ...f, km: redondear(f.km), exceso: redondear(f.exceso) }))
      .sort((a, b) => b.km - a.km || a.cliente.localeCompare(b.cliente)),
    viajes,
    soloCamarografo: filtroCamarografo?.trim() || null,
  };
}

/** Un valor por día del rango (0 los días sin planillas), para el gráfico. */
export function serieDiaria(reporte: Reporte, desde: string, hasta: string): FilaDia[] {
  const porFecha = new Map(reporte.porDia.map((d) => [d.fecha, d]));
  return diasEntre(desde, hasta).map((fecha) => porFecha.get(fecha) ?? { fecha, planillas: 0, moviles: 0, km: 0, exceso: 0 });
}

export type PuntoGrafico = { clave: string; etiqueta: string; detalle: string; km: number; exceso: number; planillas: number };

/** Más de esta cantidad de días, el gráfico va por semana. */
export const DIAS_GRAFICO_DIARIO = 62;

/** Puntos del gráfico: uno por día, o por semana (de lunes a domingo) si el rango es largo. */
export function serieParaGrafico(reporte: Reporte, desde: string, hasta: string): { porSemana: boolean; puntos: PuntoGrafico[] } {
  const dias = serieDiaria(reporte, desde, hasta);
  const corto = dias.length <= 7;
  if (dias.length <= DIAS_GRAFICO_DIARIO) {
    return {
      porSemana: false,
      puntos: dias.map((d) => ({
        clave: d.fecha,
        etiqueta: corto ? fechaConDia(d.fecha).slice(0, -3) : String(Number(d.fecha.slice(8, 10))),
        detalle: fechaConDia(d.fecha),
        km: d.km,
        exceso: d.exceso,
        planillas: d.planillas,
      })),
    };
  }
  const semanas = new Map<string, PuntoGrafico>();
  for (const d of dias) {
    const lunes = sumarDias(d.fecha, -((comoFecha(d.fecha).getUTCDay() + 6) % 7));
    const p = semanas.get(lunes) ?? {
      clave: lunes,
      etiqueta: ddmm(lunes),
      detalle: `Semana del ${ddmm(lunes)} al ${ddmm(sumarDias(lunes, 6))}`,
      km: 0,
      exceso: 0,
      planillas: 0,
    };
    p.km = redondear(p.km + d.km);
    p.exceso = redondear(p.exceso + d.exceso);
    p.planillas += d.planillas;
    semanas.set(lunes, p);
  }
  return { porSemana: true, puntos: [...semanas.values()] };
}

/** Tope redondo del eje: 1, 2, 2,5 o 5 × 10ⁿ, el primero que llega a `n`. */
export function techoEje(n: number): number {
  if (!(n > 0)) return 100;
  const base = 10 ** Math.floor(Math.log10(n));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * base >= n) return m * base;
  return 10 * base;
}

// ---------------------------------------------------------------------------
// Texto
// ---------------------------------------------------------------------------

export const miles = (n: number) => n.toLocaleString("es-AR", { maximumFractionDigits: 1 });

/** "08:00 a 14:30", "desde 08:00", "" */
export function horario(entrada: string | null, salida: string | null): string {
  if (entrada && salida) return `${entrada} a ${salida}`;
  if (entrada) return `desde ${entrada}`;
  if (salida) return `hasta ${salida}`;
  return "";
}

/** Los filtros puestos, en palabras: "Auto 02 · camarógrafo: Ana". */
export function describirFiltros(f: FiltrosPlanillas, nombreMovil?: string | null): string {
  return [
    f.ubicacion && (nombreMovil ?? "un móvil"),
    f.patente && `patente: ${f.patente}`,
    f.camarografo && `camarógrafo: ${f.camarografo}`,
    f.cliente && `cliente: ${f.cliente}`,
    f.mochila && `mochila ${f.mochila}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Cuántos viajes se mandan a la IA como máximo (el resto va resumido). */
export const VIAJES_PARA_IA = 1500;

/** Los datos del reporte en texto compacto, para que la IA los lea. */
export function textoParaIA(r: Reporte, titulo: string, filtros: string, kmCubiertos: number): string {
  const l: string[] = [];
  l.push(`REPORTE DE KILÓMETROS · ${titulo}`);
  l.push(`Filtros: ${filtros || "ninguno (todos los móviles)"}`);
  if (r.soloCamarografo) l.push(`Con filtro de camarógrafo: se cuentan solo los turnos de "${r.soloCamarografo}".`);
  l.push(`Regla: cada turno (o el día entero, según la planilla) cubre ${kmCubiertos} km; lo que pasa de eso es exceso.`);
  l.push("");
  l.push("TOTALES");
  l.push(`planillas: ${r.planillas} | días trabajados: ${r.dias} | km totales: ${r.km} | km excedidos: ${r.exceso} | promedio por día trabajado: ${r.promedioDiario} km`);
  if (r.importe != null) l.push(`importe del exceso (planillas con tarifa): $${r.importe}`);
  l.push("");
  l.push("POR MÓVIL (móvil | patente | planillas | días | km | km exceso)");
  for (const m of r.porMovil) l.push(`${m.codigo} | ${m.patente ?? "-"} | ${m.planillas} | ${m.dias} | ${m.km} | ${m.exceso}`);
  l.push("");
  l.push("POR DÍA (fecha | móviles | planillas | km | km exceso)");
  for (const d of r.porDia) l.push(`${d.fecha} | ${d.moviles} | ${d.planillas} | ${d.km} | ${d.exceso}`);
  l.push("");
  l.push("POR CAMARÓGRAFO (nombre | turnos | km | horas | horas extra: lo que pasa de 8 h por día)");
  for (const c of r.porCamarografo) l.push(`${c.nombre} | ${c.turnos} | ${c.km} | ${Math.round(c.minutos / 6) / 10} | ${Math.round(c.extra / 6) / 10}`);
  l.push("");
  l.push("POR CLIENTE (cliente | planillas | km | km exceso)");
  for (const c of r.porCliente) l.push(`${c.cliente} | ${c.planillas} | ${c.km} | ${c.exceso}`);
  l.push("");
  const viajes = r.viajes.slice(0, VIAJES_PARA_IA);
  l.push(`VIAJES / TURNOS (${r.viajes.length}${r.viajes.length > viajes.length ? `, se listan los primeros ${viajes.length}` : ""})`);
  l.push("fecha | móvil | turno | horario | km inicio | km fin | km | km exceso | camarógrafo | cliente | destinos");
  for (const v of viajes) {
    l.push(
      [
        v.fecha,
        v.movil,
        NOMBRE_BLOQUE[v.tipo],
        horario(v.hora_entrada, v.hora_salida) || "-",
        v.km_inicio ?? "-",
        v.km_fin ?? "-",
        v.km_total ?? "-",
        v.km_exceso ?? "-",
        v.camarografo ?? "-",
        v.cliente ?? "-",
        v.destinos.join(" / ") || "-",
      ].join(" | "),
    );
  }
  return l.join("\n");
}
