/**
 * Facturación: horas de cada empleado según los turnos de las planillas, para
 * sacar la nómina. La jornada es de 8 h por día (sumando los turnos de ese
 * día); lo que pasa de eso es hora extra. Lo usan la página y la exportación.
 */
import { JORNADA_MINUTOS, minutosEntre, normalizarNombre, type TipoBloque } from "@/lib/planillas";
import { sumarDias } from "@/lib/reportes";
import type { Planilla } from "@/lib/tipos";

export type Vista = "dia" | "semana" | "mes" | "anio";

export const VISTAS: { valor: Vista; nombre: string }[] = [
  { valor: "dia", nombre: "Día" },
  { valor: "semana", nombre: "Semana" },
  { valor: "mes", nombre: "Mes" },
  { valor: "anio", nombre: "Año" },
];

// ---------------------------------------------------------------------------
// Fechas
// ---------------------------------------------------------------------------

const comoFecha = (dia: string) => new Date(`${dia}T12:00:00Z`);
const comoDia = (d: Date) => d.toISOString().slice(0, 10);
const RE_DIA = /^\d{4}-\d{2}-\d{2}$/;
const diaValido = (v: string) => (RE_DIA.test(v) && !Number.isNaN(comoFecha(v).getTime()) && comoDia(comoFecha(v)) === v ? v : "");

function finDeMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  return comoDia(new Date(Date.UTC(a, m, 0, 12)));
}

/** Desde y hasta (inclusive) del período que contiene `fecha`. Las semanas van de lunes a domingo. */
export function rangoDeVista(vista: Vista, fecha: string): { desde: string; hasta: string } {
  switch (vista) {
    case "dia":
      return { desde: fecha, hasta: fecha };
    case "semana": {
      const lunes = sumarDias(fecha, -((comoFecha(fecha).getUTCDay() + 6) % 7));
      return { desde: lunes, hasta: sumarDias(lunes, 6) };
    }
    case "mes":
      return { desde: `${fecha.slice(0, 7)}-01`, hasta: finDeMes(fecha.slice(0, 7)) };
    case "anio":
      return { desde: `${fecha.slice(0, 4)}-01-01`, hasta: `${fecha.slice(0, 4)}-12-31` };
  }
}

/** Una fecha del período anterior (−1) o siguiente (+1). */
export function moverFecha(vista: Vista, fecha: string, paso: 1 | -1): string {
  const { desde } = rangoDeVista(vista, fecha);
  switch (vista) {
    case "dia":
      return sumarDias(fecha, paso);
    case "semana":
      return sumarDias(desde, 7 * paso);
    case "mes": {
      const [a, m] = desde.split("-").map(Number);
      return comoDia(new Date(Date.UTC(a, m - 1 + paso, 1, 12)));
    }
    case "anio":
      return `${Number(desde.slice(0, 4)) + paso}-01-01`;
  }
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const mayuscula = (t: string) => `${t[0].toUpperCase()}${t.slice(1)}`;
const ddmm = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
const ddmmaaaa = (dia: string) => `${ddmm(dia)}/${dia.slice(0, 4)}`;

/** "Diciembre 2026" */
export function nombreMes(mes: string): string {
  return `${mayuscula(MESES[Number(mes.slice(5, 7)) - 1])} ${mes.slice(0, 4)}`;
}

/** "Jueves 18/12/2026", "Semana del 14/12 al 20/12/2026", "Diciembre 2026", "Año 2026". */
export function tituloVista(vista: Vista, rango: { desde: string; hasta: string }): string {
  switch (vista) {
    case "dia":
      return `${mayuscula(DIAS[comoFecha(rango.desde).getUTCDay()])} ${ddmmaaaa(rango.desde)}`;
    case "semana":
      return `Semana del ${ddmm(rango.desde)} al ${ddmmaaaa(rango.hasta)}`;
    case "mes":
      return nombreMes(rango.desde);
    case "anio":
      return `Año ${rango.desde.slice(0, 4)}`;
  }
}

// ---------------------------------------------------------------------------
// Consulta desde la URL
// ---------------------------------------------------------------------------

export type ConsultaFacturacion = {
  vista: Vista;
  /** Una fecha cualquiera del período. */
  fecha: string;
  rango: { desde: string; hasta: string };
  /** Clave de un empleado (su id, o "n:" + el nombre escrito en la planilla). */
  empleado: string | null;
};

type Parametros = Record<string, string | string[] | undefined> | URLSearchParams;

const uno = (sp: Parametros, clave: string): string => {
  const v = sp instanceof URLSearchParams ? sp.get(clave) : sp[clave];
  return String(Array.isArray(v) ? v[0] : (v ?? ""));
};
const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RE_CLAVE_NOMBRE = /^n:[a-z0-9ñ ]{1,80}$/;

export function leerConsultaFacturacion(sp: Parametros, hoy: string): ConsultaFacturacion {
  const valor = uno(sp, "vista");
  const vista = VISTAS.some((v) => v.valor === valor) ? (valor as Vista) : "mes";
  const fecha = diaValido(uno(sp, "fecha")) || hoy;
  const empleado = uno(sp, "empleado");
  return {
    vista,
    fecha,
    rango: rangoDeVista(vista, fecha),
    empleado: RE_UUID.test(empleado) ? empleado.toLowerCase() : RE_CLAVE_NOMBRE.test(empleado) ? empleado : null,
  };
}

/** La consulta como parámetros de URL, con algún cambio. */
export function parametrosFacturacion(c: ConsultaFacturacion, cambios: Partial<Pick<ConsultaFacturacion, "vista" | "fecha" | "empleado">> = {}): string {
  const { vista, fecha, empleado } = { vista: c.vista, fecha: c.fecha, empleado: c.empleado, ...cambios };
  const p = new URLSearchParams({ vista, fecha });
  if (empleado) p.set("empleado", empleado);
  return p.toString();
}

// ---------------------------------------------------------------------------
// Cuentas
// ---------------------------------------------------------------------------

export type TurnoNomina = {
  planilla_id: string;
  fecha: string;
  movil: string;
  tipo: TipoBloque;
  entrada: string | null;
  salida: string | null;
  /** null si al turno le falta la hora de entrada o de salida. */
  minutos: number | null;
  /** Como está escrito en la planilla. */
  camarografo: string | null;
  /** La clave del empleado (null si el turno no tiene camarógrafo). */
  clave: string | null;
};

export type DiaNomina = {
  fecha: string;
  minutos: number;
  /** Hasta 8 h. */
  normales: number;
  /** Lo que pasa de 8 h ese día. */
  extra: number;
  turnos: TurnoNomina[];
};

export type EmpleadoNomina = {
  /** El id del empleado, o "n:" + el nombre escrito si no está vinculado a ninguno. */
  clave: string;
  nombre: string;
  empleado_id: string | null;
  dias: DiaNomina[];
  turnos: number;
  minutos: number;
  normales: number;
  extra: number;
  diasConExtra: number;
};

export type Nomina = {
  /** Por nombre. */
  empleados: EmpleadoNomina[];
  turnos: number;
  /** Días trabajados sumando a todos (un empleado que trabajó 3 días cuenta 3). */
  jornadas: number;
  minutos: number;
  normales: number;
  extra: number;
  /** Turnos con camarógrafo pero sin horario completo: no se pueden contar. */
  sinHorario: TurnoNomina[];
  /** Turnos con horario pero sin camarógrafo: no se sabe de quién son las horas. */
  sinCamarografo: TurnoNomina[];
};

export type MesNomina = { mes: string; dias: number; turnos: number; minutos: number; normales: number; extra: number };

/**
 * Horas por empleado. Un turno es del empleado vinculado en la planilla; si
 * no está vinculado pero el nombre escrito es igual al de un empleado, se le
 * suma a ese empleado. Las horas de cada día se cuentan en la fecha de la
 * planilla (aunque el turno termine pasada la medianoche).
 */
export function armarNomina(planillas: Planilla[], empleados: { id: string; nombre: string }[]): Nomina {
  const porId = new Map(empleados.map((e) => [e.id, e]));
  const porNombre = new Map(empleados.map((e) => [normalizarNombre(e.nombre), e]));
  const personas = new Map<string, { clave: string; nombre: string; empleado_id: string | null; porDia: Map<string, TurnoNomina[]> }>();
  const sinHorario: TurnoNomina[] = [];
  const sinCamarografo: TurnoNomina[] = [];

  for (const p of planillas) {
    for (const b of p.bloques) {
      const escrito = b.camarografo?.trim() || null;
      const turno: TurnoNomina = {
        planilla_id: p.id,
        fecha: p.fecha,
        movil: p.ubicacion.codigo,
        tipo: b.tipo,
        entrada: b.hora_entrada,
        salida: b.hora_salida,
        minutos: minutosEntre(b.hora_entrada, b.hora_salida),
        camarografo: escrito,
        clave: null,
      };
      const empleado = (b.empleado_id ? porId.get(b.empleado_id) : undefined) ?? (escrito ? porNombre.get(normalizarNombre(escrito)) : undefined);
      const empleado_id = b.empleado_id ?? empleado?.id ?? null;
      const nombre = empleado?.nombre ?? escrito;
      if (!empleado_id && !nombre) {
        if (turno.minutos != null) sinCamarografo.push(turno);
        continue;
      }
      const clave = empleado_id ?? `n:${normalizarNombre(nombre!)}`;
      turno.clave = clave;
      if (turno.minutos == null) {
        sinHorario.push(turno);
        continue;
      }
      const persona = personas.get(clave) ?? { clave, nombre: nombre ?? "Empleado sin nombre", empleado_id, porDia: new Map<string, TurnoNomina[]>() };
      persona.porDia.set(p.fecha, [...(persona.porDia.get(p.fecha) ?? []), turno]);
      personas.set(clave, persona);
    }
  }

  const filas: EmpleadoNomina[] = [...personas.values()].map(({ porDia, ...persona }) => {
    const dias: DiaNomina[] = [...porDia.entries()]
      .map(([fecha, turnos]) => {
        const minutos = turnos.reduce((s, t) => s + (t.minutos ?? 0), 0);
        return {
          fecha,
          minutos,
          normales: Math.min(minutos, JORNADA_MINUTOS),
          extra: Math.max(0, minutos - JORNADA_MINUTOS),
          turnos: turnos.sort((a, b) => (a.entrada ?? "").localeCompare(b.entrada ?? "")),
        };
      })
      .sort((a, b) => a.fecha.localeCompare(b.fecha));
    return {
      ...persona,
      dias,
      turnos: dias.reduce((s, d) => s + d.turnos.length, 0),
      minutos: dias.reduce((s, d) => s + d.minutos, 0),
      normales: dias.reduce((s, d) => s + d.normales, 0),
      extra: dias.reduce((s, d) => s + d.extra, 0),
      diasConExtra: dias.filter((d) => d.extra > 0).length,
    };
  });
  filas.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

  const ordenTurno = (a: TurnoNomina, b: TurnoNomina) => a.fecha.localeCompare(b.fecha) || a.movil.localeCompare(b.movil, "es", { numeric: true });
  return {
    empleados: filas,
    turnos: filas.reduce((s, e) => s + e.turnos, 0),
    jornadas: filas.reduce((s, e) => s + e.dias.length, 0),
    minutos: filas.reduce((s, e) => s + e.minutos, 0),
    normales: filas.reduce((s, e) => s + e.normales, 0),
    extra: filas.reduce((s, e) => s + e.extra, 0),
    sinHorario: sinHorario.sort(ordenTurno),
    sinCamarografo: sinCamarografo.sort(ordenTurno),
  };
}

/** Los días de un empleado agrupados por mes (para la vista del año). */
export function mesesDe(e: EmpleadoNomina): MesNomina[] {
  const meses = new Map<string, MesNomina>();
  for (const d of e.dias) {
    const mes = d.fecha.slice(0, 7);
    const m = meses.get(mes) ?? { mes, dias: 0, turnos: 0, minutos: 0, normales: 0, extra: 0 };
    m.dias++;
    m.turnos += d.turnos.length;
    m.minutos += d.minutos;
    m.normales += d.normales;
    m.extra += d.extra;
    meses.set(mes, m);
  }
  return [...meses.values()].sort((a, b) => a.mes.localeCompare(b.mes));
}

/** Minutos en horas con dos decimales (para multiplicar por el valor de la hora en Excel). */
export function enHoras(minutos: number): number {
  return Math.round((minutos / 60) * 100) / 100;
}
