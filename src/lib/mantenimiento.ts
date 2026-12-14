/**
 * Mantenimiento de los móviles: services, cubiertas y reparaciones, y cuándo
 * toca el próximo service (por kilómetros y/o por fecha).
 *
 * Los km de cada móvil salen de sus planillas: el último km leído y el ritmo
 * (km por día) de los últimos 90 días. Con eso se calcula cuándo se va a
 * llegar al kilometraje del próximo service, y se avisa 4 semanas antes,
 * igual que la VTV o el seguro.
 */

import { MESES } from "@/lib/fechas";
import { DIAS_AVISO, diasHasta, type Nivel } from "@/lib/vencimientos";
// (vencimientos.ts solo importa el tipo EstadoService de acá: no hay ciclo al ejecutar)

/** Estado del próximo service de cada móvil, por id (para el panel, los vencimientos y las tarjetas). */
export function estadosService(
  vehiculos: ({ id: string } & ProximoService & KmGuardado)[],
  kms: Record<string, KmVehiculo>,
  hoy: string,
): Record<string, EstadoService> {
  const r: Record<string, EstadoService> = {};
  // Antes de la migración de mantenimiento no existen los campos: no se avisa nada.
  for (const v of vehiculos) if ("service_proximo_km" in v) r[v.id] = estadoService(v, kmActual(v, kms[v.id]), hoy);
  return r;
}

export type TipoMantenimiento = "service" | "neumaticos" | "reparacion";

export const TIPOS_MANTENIMIENTO: TipoMantenimiento[] = ["service", "neumaticos", "reparacion"];

export const NOMBRE_MANTENIMIENTO: Record<TipoMantenimiento, string> = {
  service: "Service",
  neumaticos: "Cubiertas",
  reparacion: "Reparación",
};

/** Lo que se ve como ayuda al elegir el tipo. */
export const AYUDA_MANTENIMIENTO: Record<TipoMantenimiento, string> = {
  service: "Cambio de aceite, filtros…",
  neumaticos: "Rotación, alineación, balanceo o cambio de cubiertas",
  reparacion: "Frenos, batería, luces, chapa…",
};

export type Mantenimiento = {
  id: string;
  ubicacion_id: string;
  tipo: TipoMantenimiento;
  /** null = pendiente (todavía no se hizo). */
  fecha: string | null;
  /** De la fecha solo se sabe el mes ("mayo 2025"). */
  solo_mes: boolean;
  km: number | null;
  descripcion: string;
};

/** Sin ritmo de km conocido, avisa cuando faltan estos km o menos. */
export const KM_AVISO_SIN_RITMO = 1500;
/** Ritmo de km que no puede ser real (un km mal leído en una planilla). */
const KM_POR_DIA_MAXIMO = 1500;

const pad = (n: number) => String(n).padStart(2, "0");
const miles = (n: number) => n.toLocaleString("es-AR");

export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

// ---------------------------------------------------------------------------
// Kilometraje de cada móvil (de sus planillas)
// ---------------------------------------------------------------------------

export type LecturaKm = { fecha: string; km: number };
export type KmVehiculo = {
  /** Último km leído y de qué día es. */
  km: number;
  fecha: string;
  /** Km por día (corridos) de los últimos 90 días; null si no alcanza para calcularlo. */
  kmPorDia: number | null;
  /** De dónde sale: una planilla (lo normal) o cargado a mano. */
  origen?: "planilla" | "manual";
  /** La última planilla tiene menos km que una anterior (algún km mal leído o mal cargado). */
  retrocede?: LecturaKm | null;
};

/** Lo que guarda cada móvil (con la migración de km): su km actual y de dónde salió. */
export type KmGuardado = {
  km_actual?: number | null;
  km_actual_fecha?: string | null;
  km_actual_origen?: "planilla" | "manual" | null;
};

/**
 * El km actual de un móvil: el guardado (el final de su última planilla, o
 * cargado a mano), con el ritmo de las planillas recientes. Sin la migración
 * de km, el de las planillas recientes.
 */
export function kmActual(v: KmGuardado, dePlanillas: KmVehiculo | null | undefined): KmVehiculo | null {
  const fecha = v.km_actual_fecha && /^\d{4}-\d{2}-\d{2}/.test(v.km_actual_fecha) ? v.km_actual_fecha.slice(0, 10) : null;
  const planillas = dePlanillas ? { ...dePlanillas, origen: "planilla" as const } : null;
  if (v.km_actual == null || !fecha) return planillas;
  if (planillas && planillas.fecha > fecha) return planillas;
  const manual = v.km_actual_origen === "manual";
  return {
    km: v.km_actual,
    fecha,
    kmPorDia: planillas?.kmPorDia ?? null,
    origen: manual ? "manual" : "planilla",
    retrocede: manual ? null : (planillas?.retrocede ?? null),
  };
}

/** Km actual y ritmo a partir de las lecturas de las planillas de un móvil. */
export function kmDeLecturas(lecturas: LecturaKm[]): KmVehiculo | null {
  if (lecturas.length === 0) return null;
  const orden = [...lecturas].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.km - b.km);
  const ultima = orden[orden.length - 1];
  const desde = sumarDias(ultima.fecha, -90);
  const primera = orden.find((l) => l.fecha >= desde)!;
  const dias = diasHasta(ultima.fecha, primera.fecha);
  const ritmo = dias >= 7 && ultima.km > primera.km ? (ultima.km - primera.km) / dias : null;
  // El odómetro no vuelve para atrás: si una planilla anterior tiene más km, algo se leyó mal.
  const mayorAnterior = orden.slice(0, -1).reduce<LecturaKm | null>((m, l) => (l.fecha < ultima.fecha && (!m || l.km > m.km) ? l : m), null);
  return {
    km: ultima.km,
    fecha: ultima.fecha,
    kmPorDia: ritmo != null && ritmo <= KM_POR_DIA_MAXIMO ? ritmo : null,
    retrocede: mayorAnterior && mayorAnterior.km > ultima.km ? mayorAnterior : null,
  };
}

// ---------------------------------------------------------------------------
// Próximo service
// ---------------------------------------------------------------------------

export type ProximoService = { service_proximo_km?: number | null; service_proxima_fecha?: string | null };

export type EstadoService = {
  /** Lo cargado: a los X km y/o la fecha límite. */
  proximoKm: number | null;
  proximaFecha: string | null;
  /** null = no hay próximo service cargado, o hay km pero ninguna planilla con km. */
  nivel: Nivel | null;
  /** Km que faltan desde la última planilla (negativo: ya se pasó). */
  faltanKm: number | null;
  /** La fecha que manda el aviso: la cargada o la calculada por km, la que llegue antes. */
  fecha: string | null;
  /** `fecha` es un cálculo por el ritmo de km (aproximada). */
  estimada: boolean;
  dias: number | null;
  /** En palabras: "A los 120.000 km · faltan 13.807 km". */
  detalle: string;
};

export function estadoService(v: ProximoService, km: KmVehiculo | null | undefined, hoy: string, aviso = DIAS_AVISO): EstadoService {
  const proxKm = v.service_proximo_km ?? null;
  const proxFecha = v.service_proxima_fecha && /^\d{4}-\d{2}-\d{2}/.test(v.service_proxima_fecha) ? v.service_proxima_fecha.slice(0, 10) : null;
  if (proxKm == null && !proxFecha) {
    return { proximoKm: null, proximaFecha: null, nivel: null, faltanKm: null, fecha: null, estimada: false, dias: null, detalle: "Próximo service sin cargar" };
  }

  const faltanKm = proxKm != null && km ? proxKm - km.km : null;
  const porKm = faltanKm != null && km?.kmPorDia ? sumarDias(km.fecha, Math.max(0, Math.ceil(faltanKm / km.kmPorDia))) : null;
  const usarKm = porKm != null && (!proxFecha || porKm < proxFecha);
  const fecha = usarKm ? porKm : proxFecha;
  const dias = fecha ? diasHasta(fecha, hoy) : null;

  let nivel: Nivel | null;
  if ((faltanKm != null && faltanKm <= 0) || (dias != null && dias < 0)) nivel = "vencido";
  else if ((dias != null && dias <= aviso) || (faltanKm != null && !km?.kmPorDia && faltanKm <= KM_AVISO_SIN_RITMO)) nivel = "pronto";
  else if (dias != null || faltanKm != null) nivel = "ok";
  else nivel = null;

  const partes: string[] = [];
  if (proxKm != null) {
    partes.push(`A los ${miles(proxKm)} km`);
    if (faltanKm == null) partes.push("sin km actual para comparar");
    else partes.push(faltanKm > 0 ? `faltan ${miles(faltanKm)} km` : faltanKm === 0 ? "ya llegó" : `pasado por ${miles(-faltanKm)} km`);
  }
  if (proxFecha && !usarKm) partes.push(proxKm != null ? "o por fecha" : "Por fecha");
  return { proximoKm: proxKm, proximaFecha: proxFecha, nivel, faltanKm, fecha, estimada: usarKm, dias, detalle: partes.join(" · ") };
}

// ---------------------------------------------------------------------------
// Textos
// ---------------------------------------------------------------------------

/** "12/05/2025", "mayo 2025" (si solo se sabe el mes) o "Pendiente". */
export function textoFechaMantenimiento(m: Pick<Mantenimiento, "fecha" | "solo_mes">): string {
  if (!m.fecha) return "Pendiente";
  const [a, mes, d] = m.fecha.slice(0, 10).split("-");
  return m.solo_mes ? `${MESES[Number(mes) - 1]} ${a}` : `${d}/${mes}/${a}`;
}

/** El último service hecho (el de fecha más nueva). */
export function ultimoDe(registros: Mantenimiento[], tipo: TipoMantenimiento): Mantenimiento | null {
  return (
    registros
      .filter((r) => r.tipo === tipo && r.fecha)
      .sort((a, b) => b.fecha!.localeCompare(a.fecha!))[0] ?? null
  );
}

/** Historial: pendientes primero, después de lo más nuevo a lo más viejo. */
export function ordenarMantenimientos(registros: Mantenimiento[]): Mantenimiento[] {
  return [...registros].sort((a, b) => {
    if (!a.fecha || !b.fecha) return a.fecha ? 1 : b.fecha ? -1 : 0;
    return b.fecha.localeCompare(a.fecha);
  });
}

// ---------------------------------------------------------------------------
// Validación del formulario (formulario y servidor)
// ---------------------------------------------------------------------------

export type DatosMantenimiento = {
  tipo: TipoMantenimiento;
  fecha: string | null;
  solo_mes: boolean;
  km: number | null;
  descripcion: string;
};

/** "120.000", "120000 km" → 120000; "" → null; inválido → undefined. */
export function leerKm(texto: string): number | null | undefined {
  const limpio = texto.replace(/km/i, "").replace(/[.\s,]/g, "");
  if (!limpio) return null;
  if (!/^\d{1,7}$/.test(limpio)) return undefined;
  const n = Number(limpio);
  return n <= 3_000_000 ? n : undefined;
}

function fechaValida(valor: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const d = new Date(`${valor}T12:00:00Z`);
  const anio = Number(valor.slice(0, 4));
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(valor) && anio >= 2000 && anio <= 2100;
}

export function validarMantenimiento(
  formData: FormData,
  hoy: string,
): { datos: DatosMantenimiento; proximo: ProximoService | null } | { error: string } {
  const tipo = String(formData.get("tipo") ?? "") as TipoMantenimiento;
  if (!TIPOS_MANTENIMIENTO.includes(tipo)) return { error: "Elegí qué se hizo: service, cubiertas o reparación." };

  const descripcion = String(formData.get("descripcion") ?? "").trim().replace(/[ \t]+/g, " ");
  if (!descripcion) return { error: "Escribí qué se hizo (o qué falta hacer)." };
  if (descripcion.length > 2000) return { error: "La descripción es muy larga." };

  const km = leerKm(String(formData.get("km") ?? ""));
  if (km === undefined) return { error: "El kilometraje no es válido (ej. 120.000)." };

  const pendiente = formData.get("pendiente") === "on";
  let fecha: string | null = null;
  let soloMes = false;
  if (!pendiente) {
    const valor = String(formData.get("fecha") ?? "").trim();
    if (!valor) return { error: "Poné la fecha en que se hizo, o marcalo como pendiente." };
    if (!fechaValida(valor)) return { error: "La fecha no es válida." };
    if (valor > hoy) return { error: "La fecha no puede ser futura. Si todavía no se hizo, marcalo como pendiente." };
    soloMes = formData.get("solo_mes") === "on";
    fecha = soloMes ? `${valor.slice(0, 7)}-01` : valor;
  }

  let proximo: ProximoService | null = null;
  if (tipo === "service" && !pendiente) {
    const proxKm = leerKm(String(formData.get("proximo_km") ?? ""));
    if (proxKm === undefined) return { error: "El kilometraje del próximo service no es válido." };
    if (proxKm != null && km != null && proxKm <= km) return { error: "El próximo service tiene que ser a más km que este." };
    const proxFecha = String(formData.get("proxima_fecha") ?? "").trim();
    if (proxFecha && !fechaValida(proxFecha)) return { error: "La fecha del próximo service no es válida." };
    if (proxFecha && fecha && proxFecha <= fecha) return { error: "La fecha del próximo service tiene que ser posterior a este." };
    if (proxKm != null || proxFecha) proximo = { service_proximo_km: proxKm, service_proxima_fecha: proxFecha || null };
  }

  return { datos: { tipo, fecha, solo_mes: soloMes, km, descripcion }, proximo };
}
