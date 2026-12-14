/** Reglas de los traslados (las usa el formulario y el servidor). */

const RE_FECHA_HORA = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;
const MS_DIA = 86_400_000;

/**
 * Convierte la fecha del formulario ("AAAA-MM-DDTHH:mm", hora de Argentina)
 * en un instante. Vacío = ahora. No acepta fechas futuras ni de hace más de un año.
 */
export function fechaDeTraslado(valor: string, ahora: number): { iso: string | null } | { error: string } {
  const texto = valor.trim();
  if (!texto) return { iso: null };
  if (!RE_FECHA_HORA.test(texto)) return { error: "La fecha no es válida." };
  const ms = Date.parse(`${texto}:00-03:00`);
  if (Number.isNaN(ms)) return { error: "La fecha no es válida." };
  if (ms > ahora + 5 * 60_000) return { error: "La fecha no puede ser futura." };
  if (ms < ahora - 366 * MS_DIA) return { error: "La fecha es de hace más de un año: revisala." };
  return { iso: new Date(ms).toISOString() };
}

/** "AAAA-MM-DD" válido (para los filtros de fechas). */
export function diaValido(valor: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return undefined;
  const d = new Date(`${valor}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(valor) ? valor : undefined;
}
