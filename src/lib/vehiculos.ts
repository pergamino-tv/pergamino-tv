/** Reglas de los datos de un vehículo (formulario y servidor). */

import { leerKm } from "@/lib/mantenimiento";

export type DatosVehiculo = {
  patente: string | null;
  dominio: string | null;
  marca: string | null;
  modelo: string | null;
  anio: number | null;
  seguro_compania: string | null;
  seguro_poliza: string | null;
  seguro_vencimiento: string | null;
  vtv_vencimiento: string | null;
  patente_vencimiento: string | null;
  notas: string | null;
  service_proximo_km: number | null;
  service_proxima_fecha: string | null;
};

function texto(formData: FormData, campo: string, max: number): string | null {
  const valor = String(formData.get(campo) ?? "").trim().replace(/\s+/g, " ");
  return valor ? valor.slice(0, max) : null;
}

function fecha(formData: FormData, campo: string): string | null | undefined {
  const valor = String(formData.get(campo) ?? "").trim();
  if (!valor) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return undefined;
  const d = new Date(`${valor}T12:00:00Z`);
  const anio = Number(valor.slice(0, 4));
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(valor) && anio >= 2000 && anio <= 2100 ? valor : undefined;
}

/** Patente completa: mayúsculas y con espacios prolijos ("AB 123 CD", "ABC 123"). */
export function normalizarDominio(valor: string): string {
  const plano = valor.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const nuevo = /^([A-Z]{2})(\d{3})([A-Z]{2})$/.exec(plano);
  if (nuevo) return `${nuevo[1]} ${nuevo[2]} ${nuevo[3]}`;
  const viejo = /^([A-Z]{3})(\d{3})$/.exec(plano);
  if (viejo) return `${viejo[1]} ${viejo[2]}`;
  return plano;
}

/**
 * Valida los datos del formulario del móvil. `km` viene solo si se cargó a
 * mano un km actual distinto del que tenía.
 */
export function validarVehiculo(formData: FormData, anioActual: number): { datos: DatosVehiculo; km?: number } | { error: string } {
  const patente = texto(formData, "patente", 12)?.toUpperCase() ?? null;
  if (patente && !/^[A-Z0-9 -]+$/.test(patente)) return { error: "El identificador corto solo lleva letras y números (ej. 419, PE)." };

  const dominioCrudo = texto(formData, "dominio", 20);
  const dominio = dominioCrudo ? normalizarDominio(dominioCrudo) : null;
  if (dominio && !/^[A-Z0-9 ]{5,10}$/.test(dominio)) return { error: "La patente completa no parece válida (ej. AB 123 CD)." };

  const anioTexto = String(formData.get("anio") ?? "").trim();
  const anio = anioTexto ? Number(anioTexto) : null;
  if (anio !== null && (!Number.isInteger(anio) || anio < 1950 || anio > anioActual + 1)) return { error: "El año no es válido." };

  const fechas = {
    seguro_vencimiento: fecha(formData, "seguro_vencimiento"),
    vtv_vencimiento: fecha(formData, "vtv_vencimiento"),
    patente_vencimiento: fecha(formData, "patente_vencimiento"),
  };
  if (Object.values(fechas).some((f) => f === undefined)) return { error: "Hay una fecha de vencimiento que no es válida." };

  const proximoKm = leerKm(String(formData.get("service_proximo_km") ?? ""));
  if (proximoKm === undefined) return { error: "El kilometraje del próximo service no es válido (ej. 120.000)." };
  const proximaFecha = fecha(formData, "service_proxima_fecha");
  if (proximaFecha === undefined) return { error: "La fecha del próximo service no es válida." };

  let km: number | undefined;
  if (formData.has("km_actual")) {
    const nuevo = leerKm(String(formData.get("km_actual") ?? ""));
    if (nuevo === undefined) return { error: "El km actual no es válido (ej. 120.000)." };
    const previo = leerKm(String(formData.get("km_actual_previo") ?? "")) ?? null;
    if (nuevo != null && nuevo !== previo) {
      if (previo != null && nuevo < previo && formData.get("km_actual_origen_previo") === "planilla") {
        return { error: `La última planilla dice ${previo.toLocaleString("es-AR")} km: el km actual no puede ser menor. Si la planilla está mal, corregila.` };
      }
      km = nuevo;
    }
  }

  return {
    ...(km != null ? { km } : {}),
    datos: {
      patente,
      dominio,
      marca: texto(formData, "marca", 60),
      modelo: texto(formData, "modelo", 60),
      anio,
      seguro_compania: texto(formData, "seguro_compania", 80),
      seguro_poliza: texto(formData, "seguro_poliza", 60),
      seguro_vencimiento: fechas.seguro_vencimiento ?? null,
      vtv_vencimiento: fechas.vtv_vencimiento ?? null,
      patente_vencimiento: fechas.patente_vencimiento ?? null,
      notas: String(formData.get("notas") ?? "").trim().slice(0, 1000) || null,
      service_proximo_km: proximoKm,
      service_proxima_fecha: proximaFecha,
    },
  };
}
