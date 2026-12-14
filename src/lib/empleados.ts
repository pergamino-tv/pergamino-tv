/** Reglas de los datos de empleados (las usa el formulario y el servidor). */

import { CAMPOS_FOTO, rutaValida, type FotosEmpleado, type LadoDocumento, type TipoDocumento } from "@/lib/documentos";

export const DIAS_AVISO_LICENCIA = 28;

export type DatosEmpleado = {
  nombre: string;
  email: string | null;
  telefono: string | null;
  dni: string | null;
  nacionalidad: string | null;
  fecha_nacimiento: string | null;
  licencia_numero: string | null;
  licencia_categoria: string | null;
  licencia_vencimiento: string | null;
  activo: boolean;
  notas: string | null;
};

const RE_EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;

function texto(formData: FormData, campo: string, max: number): string | null {
  const valor = String(formData.get(campo) ?? "").trim().replace(/\s+/g, " ");
  return valor ? valor.slice(0, max) : null;
}

/** "AAAA-MM-DD" de una fecha que existe, desde 1900 y no futura. */
export function fechaNacimientoValida(fecha: string, hoy = new Date().toISOString().slice(0, 10)): boolean {
  if (!RE_FECHA.test(fecha) || fecha < "1900-01-01" || fecha > hoy) return false;
  const d = new Date(`${fecha}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(fecha);
}

/** "ARGENTINA" o "argentina" → "Argentina". */
export function limpiarNacionalidad(valor: string | null | undefined): string | null {
  const t = valor?.trim().replace(/\s+/g, " ") ?? "";
  if (!t) return null;
  return t.toLocaleLowerCase("es").replace(/(^|\s)\p{L}/gu, (l) => l.toLocaleUpperCase("es"));
}

/** Valida y limpia lo que llega del formulario. */
export function validarEmpleado(
  formData: FormData,
): { datos: DatosEmpleado; fotos: FotosEmpleado | null } | { error: string } {
  const nombre = texto(formData, "nombre", 120);
  if (!nombre) return { error: "Poné el nombre completo." };

  const email = texto(formData, "email", 120)?.toLowerCase() ?? null;
  if (email && !RE_EMAIL.test(email)) return { error: "El email no es válido." };

  const dniCrudo = texto(formData, "dni", 20);
  const dni = dniCrudo ? dniCrudo.replace(/\D/g, "") : null;
  if (dniCrudo && !/^\d{6,9}$/.test(dni ?? "")) return { error: "El DNI tiene que tener entre 6 y 9 números." };

  const nacimiento = texto(formData, "fecha_nacimiento", 10);
  if (nacimiento && !fechaNacimientoValida(nacimiento)) return { error: "La fecha de nacimiento no es válida." };

  const vencimiento = texto(formData, "licencia_vencimiento", 10);
  if (vencimiento && (!RE_FECHA.test(vencimiento) || Number.isNaN(Date.parse(vencimiento)))) {
    return { error: "La fecha de vencimiento de la licencia no es válida." };
  }

  // Fotos de documentos: solo si el formulario las trae (rutas en campos ocultos).
  let fotos: FotosEmpleado | null = null;
  if (CAMPOS_FOTO.some((c) => formData.has(c))) {
    fotos = { dni_frente: null, dni_dorso: null, licencia_frente: null, licencia_dorso: null };
    for (const campo of CAMPOS_FOTO) {
      const ruta = String(formData.get(campo) ?? "").trim();
      if (!ruta) continue;
      const [tipo, lado] = campo.split("_") as [TipoDocumento, LadoDocumento];
      if (!rutaValida(ruta, tipo, lado)) return { error: "Hay una foto que no es válida. Subila de nuevo." };
      fotos[campo] = ruta;
    }
  }

  return {
    fotos,
    datos: {
      nombre,
      email,
      telefono: texto(formData, "telefono", 40),
      dni,
      nacionalidad: limpiarNacionalidad(texto(formData, "nacionalidad", 60)),
      fecha_nacimiento: nacimiento,
      licencia_numero: texto(formData, "licencia_numero", 40),
      licencia_categoria: texto(formData, "licencia_categoria", 20)?.toUpperCase() ?? null,
      licencia_vencimiento: vencimiento,
      activo: formData.get("activo") === "on",
      notas: String(formData.get("notas") ?? "").trim().slice(0, 1000) || null,
    },
  };
}

/** Aviso de la licencia: vencida, por vencer (dentro de 4 semanas) o nada. */
export function estadoLicencia(
  vencimiento: string | null,
  hoy: string,
): { tono: "rojo" | "ambar"; texto: string } | null {
  if (!vencimiento) return null;
  const dias = Math.round((Date.parse(vencimiento) - Date.parse(hoy)) / 86_400_000);
  if (dias < 0) return { tono: "rojo", texto: "Licencia vencida" };
  if (dias === 0) return { tono: "ambar", texto: "La licencia vence hoy" };
  if (dias <= DIAS_AVISO_LICENCIA) return { tono: "ambar", texto: `Licencia: vence en ${dias === 1 ? "1 día" : `${dias} días`}` };
  return null;
}
