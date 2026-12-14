/** Vencimientos de los móviles (seguro, VTV, patente, service), de las licencias de los empleados y de las multas sin pagar. */

import type { EstadoService } from "@/lib/mantenimiento";

export const DIAS_AVISO = 28;
/** Las multas avisan una semana antes de que venza el pago. */
export const DIAS_AVISO_MULTA = 7;

export type TipoVencimiento = "seguro" | "vtv" | "patente" | "service" | "licencia" | "multa";
export type Nivel = "vencido" | "pronto" | "ok";

export const NOMBRE_VENCIMIENTO: Record<TipoVencimiento, string> = {
  seguro: "Seguro",
  vtv: "VTV",
  patente: "Patente",
  service: "Service",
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
  /** Más datos en palabras (el service: "A los 120.000 km · faltan 800 km"). */
  detalle?: string;
  /** La fecha es un cálculo (el service, por el ritmo de km). */
  aproximada?: boolean;
};

export type VehiculoConVencimientos = {
  id: string;
  codigo: string;
  patente: string | null;
  seguro_vencimiento?: string | null;
  vtv_vencimiento?: string | null;
  patente_vencimiento?: string | null;
  service_proximo_km?: number | null;
  service_proxima_fecha?: string | null;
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

/**
 * `servicios`: el estado del próximo service de cada móvil (por id), ya
 * calculado con los km de sus planillas (ver `estadoService`).
 */
export function armarVencimientos(
  vehiculos: VehiculoConVencimientos[],
  empleados: EmpleadoConLicencia[],
  hoy: string,
  aviso = DIAS_AVISO,
  servicios: Record<string, EstadoService> = {},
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
    const s = servicios[v.id];
    if (s) {
      lista.push({
        clave: `${v.id}-service`,
        tipo: "service",
        quien,
        fecha: s.fecha,
        dias: s.dias,
        nivel: s.nivel,
        href: `/ubicaciones/${v.id}#mantenimiento`,
        detalle: s.detalle,
        aproximada: s.estimada,
      });
    }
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

/** El peor estado de un vehículo (para marcar su tarjeta); `servicio`: el nivel de su próximo service. */
/** Qué papeles de un móvil vencieron (o vencen pronto): lo peor primero. Para el aviso de su tarjeta. */
export type AlertaVehiculo = { nivel: "vencido" | "pronto"; que: ("Seguro" | "VTV" | "Patente" | "Service")[] };

export function alertaVehiculo(v: VehiculoConVencimientos, hoy: string, aviso = DIAS_AVISO, servicio: Nivel | null = null): AlertaVehiculo | null {
  const nivelDe = (f: string | null | undefined) => (f && /^\d{4}-\d{2}-\d{2}/.test(f) ? nivel(diasHasta(f.slice(0, 10), hoy), aviso) : null);
  const items: [AlertaVehiculo["que"][number], Nivel | null][] = [
    ["VTV", nivelDe(v.vtv_vencimiento)],
    ["Seguro", nivelDe(v.seguro_vencimiento)],
    ["Patente", nivelDe(v.patente_vencimiento)],
    ["Service", servicio],
  ];
  for (const n of ["vencido", "pronto"] as const) {
    const que = items.filter(([, x]) => x === n).map(([q]) => q);
    if (que.length) return { nivel: n, que };
  }
  return null;
}

/** "VTV vencida", "Service pasado", "VTV y Service vencidos", "Seguro vence pronto"… */
export function textoAlerta({ nivel: n, que }: AlertaVehiculo): string {
  if (que.length === 1) {
    const q = que[0];
    if (n === "pronto") return q === "Service" ? "Service pronto" : `${q} vence pronto`;
    return { VTV: "VTV vencida", Seguro: "Seguro vencido", Patente: "Patente vencida", Service: "Service pasado" }[q];
  }
  const lista = `${que.slice(0, -1).join(", ")} y ${que[que.length - 1]}`;
  return n === "pronto" ? `${lista} vencen pronto` : `${lista} vencidos`;
}

