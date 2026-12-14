/** Vencimientos de los móviles (seguro, VTV, patente), de las licencias de los empleados y de las multas sin pagar. */

export const DIAS_AVISO = 28;
/** Las multas avisan una semana antes de que venza el pago. */
export const DIAS_AVISO_MULTA = 7;

export type TipoVencimiento = "seguro" | "vtv" | "patente" | "licencia" | "multa";
export type Nivel = "vencido" | "pronto" | "ok";

export const NOMBRE_VENCIMIENTO: Record<TipoVencimiento, string> = {
  seguro: "Seguro",
  vtv: "VTV",
  patente: "Patente",
  licencia: "Licencia",
  multa: "Multa",
};

export type Vencimiento = {
  clave: string;
  tipo: TipoVencimiento;
  /** Móvil o empleado. */
  quien: string;
  /** "AAAA-MM-DD"; null = no está cargado. */
  fecha: string | null;
  dias: number | null;
  nivel: Nivel | null;
  /** Dónde se corrige. */
  href: string;
};

export type VehiculoConVencimientos = {
  id: string;
  codigo: string;
  patente: string | null;
  seguro_vencimiento?: string | null;
  vtv_vencimiento?: string | null;
  patente_vencimiento?: string | null;
};

export type EmpleadoConLicencia = { id: string; nombre: string; activo: boolean; licencia_vencimiento: string | null };

export type MultaConVencimiento = { id: string; estado: string; vencimiento: string | null; quien: string };

/** Días de `hoy` a `fecha` (las dos "AAAA-MM-DD"): negativo si ya pasó. */
export function diasHasta(fecha: string, hoy: string): number {
  return Math.round((Date.parse(`${fecha}T00:00:00Z`) - Date.parse(`${hoy}T00:00:00Z`)) / 86_400_000);
}

export function nivel(dias: number, aviso = DIAS_AVISO): Nivel {
  return dias < 0 ? "vencido" : dias <= aviso ? "pronto" : "ok";
}

/** "Venció hace 3 días", "Vence hoy", "Vence mañana", "Vence en 12 días". */
export function textoDias(dias: number): string {
  if (dias < -1) return `Venció hace ${-dias} días`;
  if (dias === -1) return "Venció ayer";
  if (dias === 0) return "Vence hoy";
  if (dias === 1) return "Vence mañana";
  return `Vence en ${dias} días`;
}

export function armarVencimientos(
  vehiculos: VehiculoConVencimientos[],
  empleados: EmpleadoConLicencia[],
  hoy: string,
  aviso = DIAS_AVISO,
): Vencimiento[] {
  const item = (clave: string, tipo: TipoVencimiento, quien: string, fecha: string | null | undefined, href: string): Vencimiento => {
    const valida = fecha && /^\d{4}-\d{2}-\d{2}/.test(fecha) ? fecha.slice(0, 10) : null;
    const dias = valida ? diasHasta(valida, hoy) : null;
    return { clave, tipo, quien, fecha: valida, dias, nivel: dias === null ? null : nivel(dias, aviso), href };
  };
  const lista: Vencimiento[] = [];
  for (const v of vehiculos) {
    const quien = v.patente ? `${v.codigo} · ${v.patente}` : v.codigo;
    const href = `/ubicaciones/${v.id}/editar`;
    lista.push(item(`${v.id}-seguro`, "seguro", quien, v.seguro_vencimiento, href));
    lista.push(item(`${v.id}-vtv`, "vtv", quien, v.vtv_vencimiento, href));
    lista.push(item(`${v.id}-patente`, "patente", quien, v.patente_vencimiento, href));
  }
  for (const e of empleados) {
    if (!e.activo) continue;
    lista.push(item(`${e.id}-licencia`, "licencia", e.nombre, e.licencia_vencimiento, `/empleados/${e.id}`));
  }
  return ordenarVencimientos(lista);
}

/** Las multas pendientes o en descargo que tienen fecha de pago (las demás no avisan). */
export function vencimientosDeMultas(multas: MultaConVencimiento[], hoy: string): Vencimiento[] {
  const lista: Vencimiento[] = [];
  for (const m of multas) {
    if (m.estado !== "pendiente" && m.estado !== "en_descargo") continue;
    const fecha = m.vencimiento && /^\d{4}-\d{2}-\d{2}/.test(m.vencimiento) ? m.vencimiento.slice(0, 10) : null;
    if (!fecha) continue;
    const dias = diasHasta(fecha, hoy);
    lista.push({ clave: `${m.id}-multa`, tipo: "multa", quien: m.quien, fecha, dias, nivel: nivel(dias, DIAS_AVISO_MULTA), href: `/multas/${m.id}` });
  }
  return lista;
}

/** Junta listas de vencimientos y deja primero lo más urgente; los que no tienen fecha, al final. */
export function ordenarVencimientos(lista: Vencimiento[]): Vencimiento[] {
  return [...lista].sort((a, b) => (a.dias ?? Infinity) - (b.dias ?? Infinity) || a.quien.localeCompare(b.quien));
}

/** El peor estado de un vehículo (para marcar su tarjeta). */
export function peorNivel(v: VehiculoConVencimientos, hoy: string, aviso = DIAS_AVISO): Nivel | null {
  let peor: Nivel | null = null;
  for (const f of [v.seguro_vencimiento, v.vtv_vencimiento, v.patente_vencimiento]) {
    if (!f) continue;
    const n = nivel(diasHasta(f.slice(0, 10), hoy), aviso);
    if (n === "vencido") return n;
    if (n === "pronto") peor = n;
  }
  return peor;
}
