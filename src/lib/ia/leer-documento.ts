import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { TipoDocumento } from "@/lib/documentos";
import { fechaNacimientoValida, limpiarNacionalidad } from "@/lib/empleados";

/** Lo que se pudo leer de las fotos de un DNI o una licencia argentinos. */
export type DatosDocumento = {
  nombre: string | null;
  dni: string | null;
  nacionalidad: string | null;
  /** "AAAA-MM-DD" */
  fecha_nacimiento: string | null;
  licencia_numero: string | null;
  licencia_categoria: string | null;
  licencia_vencimiento: string | null;
};

export type LecturaDocumento =
  | { ok: true; datos: DatosDocumento }
  | { ok: false; motivo: "otro_documento" | "ilegible" | "sin_clave" | "error"; detalle?: string };

const Respuesta = z.object({
  documento: z
    .enum(["dni", "licencia", "otro"])
    .describe("Qué documento se ve en las fotos: DNI argentino, licencia de conducir argentina u otra cosa."),
  legible: z.boolean().describe("false si las fotos están tan borrosas, cortadas o con reflejos que no se pueden leer los datos."),
  nombre_completo: z
    .string()
    .nullable()
    .describe('Nombres y apellidos en orden natural y con mayúscula inicial, ej. "María Florencia Gómez".'),
  dni: z.string().nullable().describe("Número de documento, solo dígitos, sin puntos."),
  nacionalidad: z.string().nullable().describe('Nacionalidad tal como figura en el DNI, ej. "Argentina".'),
  fecha_nacimiento: z.string().nullable().describe("Fecha de nacimiento como AAAA-MM-DD."),
  licencia_numero: z.string().nullable().describe("Número de la licencia tal como figura (suele ser igual al DNI), sin puntos."),
  licencia_clases: z
    .array(z.string())
    .describe('Clases habilitadas de la licencia con el formato oficial con puntos, ej. ["B.1", "D.1"] o ["A.2.1"]. Vacío si no es una licencia.'),
  licencia_vencimiento: z.string().nullable().describe("Fecha de vencimiento de la licencia como AAAA-MM-DD."),
});

const INSTRUCCIONES = `Leés fotos de documentos argentinos para cargar los datos de un empleado en un sistema interno.

- DNI (tarjeta): al frente están el apellido, los nombres, la nacionalidad, la fecha de nacimiento y el número de documento; al dorso, el domicilio y el CUIL.
- Licencia Nacional de Conducir: figuran apellido, nombre, número de licencia (casi siempre igual al DNI), clase o clases (B1, D1, A2.1…) y las fechas de otorgamiento y de vencimiento. En el dorso suelen repetirse las clases con su descripción.

Reglas:
- Copiá solo lo que se lee con claridad en las fotos. Si un dato no está, está tapado o dudás de algún dígito, devolvelo vacío (null): un dato equivocado es peor que uno vacío.
- Las fechas en los documentos están como DD/MM/AAAA o DD MMM AAAA (ej. 17 ABR 1980): devolvé el vencimiento y la fecha de nacimiento como AAAA-MM-DD.
- Escribí las clases con puntos (B1 → B.1, A21 → A.2.1, D2 → D.2).
- No uses la fecha de otorgamiento ni la de nacimiento como vencimiento.`;

const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const RE_CLASE = /^[A-G](\.\d){1,2}$/;

function limpiar(r: z.infer<typeof Respuesta>, tipo: TipoDocumento): DatosDocumento {
  const digitos = (v: string | null) => (v ? v.replace(/\D/g, "") : "");
  const dni = digitos(r.dni);
  const numero = (r.licencia_numero ?? "").replace(/[.\s]/g, "").toUpperCase();
  const clases = [...new Set(r.licencia_clases.map((c) => c.trim().toUpperCase()).filter((c) => RE_CLASE.test(c)))];
  const vence = r.licencia_vencimiento && RE_FECHA.test(r.licencia_vencimiento) && !Number.isNaN(Date.parse(r.licencia_vencimiento))
    ? r.licencia_vencimiento
    : null;
  const nombre = r.nombre_completo?.trim().replace(/\s+/g, " ") ?? "";
  const nacimiento = r.fecha_nacimiento && fechaNacimientoValida(r.fecha_nacimiento) ? r.fecha_nacimiento : null;
  const nacionalidad = limpiarNacionalidad(r.nacionalidad);
  const esLicencia = tipo === "licencia";
  return {
    nombre: nombre.length >= 3 && nombre.length <= 120 ? nombre : null,
    dni: /^\d{6,9}$/.test(dni) ? dni : null,
    nacionalidad: nacionalidad && nacionalidad.length <= 60 ? nacionalidad : null,
    fecha_nacimiento: nacimiento,
    licencia_numero: esLicencia && numero.length >= 4 && numero.length <= 40 ? numero : null,
    licencia_categoria: esLicencia && clases.length ? clases.join(", ").slice(0, 20) : null,
    licencia_vencimiento: esLicencia ? vence : null,
  };
}

/** Pide a Claude que lea las fotos (frente y/o dorso) de un DNI o una licencia. */
export async function leerDocumento(
  tipo: TipoDocumento,
  fotos: { lado: "frente" | "dorso"; jpeg: Uint8Array }[],
): Promise<LecturaDocumento> {
  if (!process.env.ANTHROPIC_API_KEY) return { ok: false, motivo: "sin_clave" };

  const contenido: Anthropic.Beta.Messages.BetaContentBlockParam[] = [];
  for (const f of fotos) {
    contenido.push({ type: "text", text: `${f.lado === "frente" ? "Frente" : "Dorso"}:` });
    contenido.push({
      type: "image",
      source: { type: "base64", media_type: "image/jpeg", data: Buffer.from(f.jpeg).toString("base64") },
    });
  }
  contenido.push({
    type: "text",
    text: `Se espera ${tipo === "dni" ? "un DNI argentino" : "una licencia de conducir argentina"}. Extraé los datos.`,
  });

  try {
    const cliente = new Anthropic();
    const respuesta = await cliente.beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 8000,
      // Si el modelo declina por error, otro modelo retoma el pedido.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      // Lectura simple: poco razonamiento para que responda rápido.
      output_config: { effort: "low", format: betaZodOutputFormat(Respuesta) },
      system: INSTRUCCIONES,
      messages: [{ role: "user", content: contenido }],
    });
    if (respuesta.stop_reason === "refusal") return { ok: false, motivo: "error", detalle: "rechazado" };
    const r = respuesta.parsed_output;
    if (!r) return { ok: false, motivo: "error", detalle: `sin datos (${respuesta.stop_reason})` };
    if (r.documento !== tipo) return { ok: false, motivo: "otro_documento" };
    if (!r.legible) return { ok: false, motivo: "ilegible" };
    return { ok: true, datos: limpiar(r, tipo) };
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) return { ok: false, motivo: "sin_clave" };
    if (error instanceof Anthropic.APIError) return { ok: false, motivo: "error", detalle: `${error.status}` };
    throw error;
  }
}
