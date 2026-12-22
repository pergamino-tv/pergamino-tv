import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { MODELO_LECTURA } from "@/lib/ia/modelo";
import { normalizarActa } from "@/lib/multas";
import { fechaDePlanilla, normalizarHora } from "@/lib/planillas";
import type { JurisdiccionMulta } from "@/lib/tipos";

/** Lo que se pudo leer de una multa. `dudosos` son los campos a revisar. */
export type LecturaMulta = {
  numero_acta: string | null;
  /** null = no queda claro: la elige quien la carga. */
  jurisdiccion: JurisdiccionMulta | null;
  organismo: string | null;
  dominio: string | null;
  fecha: string | null;
  hora: string | null;
  lugar: string | null;
  infraccion: string | null;
  monto: number | null;
  vencimiento: string | null;
  dudosos: string[];
};

export type ResultadoLecturaMulta =
  | { ok: true; lectura: LecturaMulta }
  | { ok: false; motivo: "no_es_multa" | "ilegible" | "sin_clave" | "error"; detalle?: string };

export type ArchivoMulta = { tipo: "jpg" | "pdf"; bytes: Uint8Array };

const Confianza = z
  .enum(["alta", "media", "baja"])
  .describe("alta = se lee sin dudas; media = algún carácter dudoso; baja = casi ilegible o adivinado.");
const texto = (d: string) => z.object({ valor: z.string().nullable(), confianza: Confianza }).describe(d);
const fecha = (d: string) =>
  z
    .object({ dia: z.number().int().nullable(), mes: z.number().int().nullable(), anio: z.number().int().nullable(), confianza: Confianza })
    .describe(d);

const Respuesta = z.object({
  es_multa: z.boolean().describe("true si es un acta o una notificación de infracción de tránsito."),
  legible: z.boolean().describe("false si no se pueden leer los datos principales."),
  numero_acta: texto("Número de acta o de infracción, tal como figura. Si también está el de la causa, va el del acta."),
  organismo: texto('Quién la labró, breve: "Municipalidad de Pergamino", "Provincia de Buenos Aires", "CABA"…'),
  jurisdiccion: z
    .object({ valor: z.enum(["caba", "provincia"]).nullable(), confianza: Confianza })
    .describe(
      '"caba" si la labró la Ciudad Autónoma de Buenos Aires (GCBA, Capital Federal); "provincia" si la labró la Provincia de Buenos Aires o uno de sus municipios, o si fue en una ruta o autopista de la provincia. Ojo: "Buenos Aires" a secas no alcanza para decidir. null si no queda claro o si es de otra provincia.',
    ),
  dominio: texto('Dominio (patente) del vehículo, sin espacios ni guiones: "AB123CD" o "ABC123".'),
  fecha: fecha("Fecha de la infracción (no la de emisión ni la de notificación)."),
  hora: texto('Hora de la infracción como "HH:MM" (24 h).'),
  lugar: texto("Dónde fue la infracción (calle, ruta y km, localidad)."),
  infraccion: texto('Qué se infringió, en pocas palabras: "Exceso de velocidad (92 km/h en zona de 60)".'),
  monto: z
    .object({ valor: z.number().nullable(), confianza: Confianza })
    .describe("Importe a pagar en pesos. Si hay descuento por pago voluntario, el importe con descuento."),
  vencimiento: fecha("Vencimiento del pago (voluntario o con descuento, el más próximo)."),
});

const INSTRUCCIONES = `Leés multas de tránsito argentinas (actas de infracción, notificaciones de fotomultas, cupones de pago) para cargarlas en el sistema interno de una productora de TV. Pueden ser fotos o PDF y tener varias páginas.

Reglas:
- Copiá solo lo que está escrito. Si un dato no está o no se lee, devolvelo vacío (null): un dato equivocado es peor que uno vacío.
- La fecha y la hora son las de la infracción, no las de emisión, impresión o notificación.
- Los importes argentinos usan punto de miles y coma decimal: "$ 45.300,50" es 45300.5.
- Confianza: "alta" solo si el dato se lee sin ninguna duda; si dudás de un dígito, "media" o "baja".`;

const limpiar = (v: string | null | undefined, max = 200) => {
  const t = v?.replace(/\s+/g, " ").trim() ?? "";
  return t ? t.slice(0, max) : null;
};

function fechaCompleta(f: { dia: number | null; mes: number | null; anio: number | null }, hoy: string, futuro = false): string | null {
  if (!f.dia || !f.mes) return null;
  if (futuro) {
    const anio = f.anio == null ? Number(hoy.slice(0, 4)) : f.anio < 100 ? 2000 + f.anio : f.anio;
    const d = new Date(Date.UTC(anio, f.mes - 1, f.dia));
    if (d.getUTCMonth() !== f.mes - 1 || d.getUTCDate() !== f.dia) return null;
    return d.toISOString().slice(0, 10);
  }
  return fechaDePlanilla(f.dia, f.mes, f.anio, hoy);
}

function convertir(r: z.infer<typeof Respuesta>, hoy: string): LecturaMulta {
  const dudosos: string[] = [];
  const marcar = (campo: string, c: string, valor: unknown) => {
    if (c !== "alta" && valor != null) dudosos.push(campo);
  };
  const fechaInfraccion = fechaCompleta(r.fecha, hoy);
  const hora = normalizarHora(r.hora.valor);
  const vencimiento = fechaCompleta(r.vencimiento, hoy, true);
  const dominio = r.dominio.valor ? r.dominio.valor.replace(/[\s.-]/g, "").toUpperCase().slice(0, 10) : null;
  if (r.fecha.confianza !== "alta" || !fechaInfraccion) dudosos.push("fecha");
  if (r.hora.valor && (!hora || r.hora.confianza !== "alta")) dudosos.push("hora");
  if (r.vencimiento.dia && (r.vencimiento.confianza !== "alta" || !vencimiento)) dudosos.push("vencimiento");
  marcar("numero_acta", r.numero_acta.confianza, r.numero_acta.valor);
  if (!r.jurisdiccion.valor || r.jurisdiccion.confianza !== "alta") dudosos.push("jurisdiccion");
  marcar("organismo", r.organismo.confianza, r.organismo.valor);
  marcar("dominio", r.dominio.confianza, r.dominio.valor);
  marcar("lugar", r.lugar.confianza, r.lugar.valor);
  marcar("infraccion", r.infraccion.confianza, r.infraccion.valor);
  marcar("monto", r.monto.confianza, r.monto.valor);
  return {
    numero_acta: normalizarActa(limpiar(r.numero_acta.valor, 60)),
    jurisdiccion: r.jurisdiccion.valor,
    organismo: limpiar(r.organismo.valor, 120),
    dominio,
    fecha: fechaInfraccion,
    hora,
    lugar: limpiar(r.lugar.valor),
    infraccion: limpiar(r.infraccion.valor, 300),
    monto: r.monto.valor != null && r.monto.valor >= 0 && r.monto.valor < 1e9 ? Math.round(r.monto.valor * 100) / 100 : null,
    vencimiento,
    dudosos,
  };
}

/** Pide a Claude que lea una multa (fotos y/o PDF). `hoy` = "AAAA-MM-DD". */
export async function leerMulta(archivos: ArchivoMulta[], hoy: string): Promise<ResultadoLecturaMulta> {
  if (!process.env.ANTHROPIC_API_KEY) return { ok: false, motivo: "sin_clave" };
  const contenido: Anthropic.Beta.Messages.BetaContentBlockParam[] = archivos.map((a) =>
    a.tipo === "pdf"
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: Buffer.from(a.bytes).toString("base64") } }
      : { type: "image", source: { type: "base64", media_type: "image/jpeg", data: Buffer.from(a.bytes).toString("base64") } },
  );
  contenido.push({ type: "text", text: "Leé la multa y devolvé los datos." });

  try {
    const cliente = new Anthropic();
    const respuesta = await cliente.beta.messages.parse({
      model: MODELO_LECTURA,
      max_tokens: 16000,
      // Si el modelo declina por error, otro modelo retoma el pedido.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: betaZodOutputFormat(Respuesta) },
      system: INSTRUCCIONES,
      messages: [{ role: "user", content: contenido }],
    });
    if (respuesta.stop_reason === "refusal") return { ok: false, motivo: "error", detalle: "rechazado" };
    const r = respuesta.parsed_output;
    if (!r) return { ok: false, motivo: "error", detalle: `sin datos (${respuesta.stop_reason})` };
    if (!r.es_multa) return { ok: false, motivo: "no_es_multa" };
    if (!r.legible) return { ok: false, motivo: "ilegible" };
    return { ok: true, lectura: convertir(r, hoy) };
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) return { ok: false, motivo: "sin_clave" };
    if (error instanceof Anthropic.APIError) return { ok: false, motivo: "error", detalle: `${error.status} ${error.message}` };
    throw error;
  }
}

/** Lectura de ejemplo para el modo demo. */
export function lecturaMultaDemo(hoy: string): LecturaMulta {
  const hace = (dias: number) => {
    const d = new Date(`${hoy}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + dias);
    return d.toISOString().slice(0, 10);
  };
  return {
    numero_acta: "PER-0045812",
    jurisdiccion: "provincia",
    organismo: "Municipalidad de Pergamino",
    dominio: "AB078CD",
    fecha: hace(-3),
    hora: "10:42",
    lugar: "Av. de Mayo y San Nicolás, Pergamino",
    infraccion: "Exceso de velocidad (72 km/h en zona de 40)",
    monto: 86400,
    vencimiento: hace(12),
    dudosos: ["hora", "monto"],
  };
}
