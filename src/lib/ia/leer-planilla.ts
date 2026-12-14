import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { MODELO_LECTURA } from "@/lib/ia/modelo";
import {
  fechaDePlanilla,
  normalizarHora,
  normalizarKm,
  normalizarMochila,
  TIPOS_BLOQUE,
  type TipoBloque,
} from "@/lib/planillas";

/** Un turno leído de la foto. */
export type BloqueLeido = {
  hora_entrada: string | null;
  hora_salida: string | null;
  km_inicio: number | null;
  km_fin: number | null;
  /** Lo que dice la planilla en KM TOT y KM EXC (para compararlo con la cuenta). */
  km_total_escrito: number | null;
  km_exceso_escrito: number | null;
  destinos: string[];
  camarografo: string | null;
};

/** Lo que se pudo leer de una planilla. `dudosos` son los campos a revisar. */
export type LecturaPlanilla = {
  fecha: string | null;
  patente: string | null;
  /** Número de mochila (el del redondel). */
  mochila: string | null;
  cliente: string | null;
  chofer: string | null;
  observaciones: string | null;
  bloques: Record<TipoBloque, BloqueLeido | null>;
  /** "fecha", "patente", "camara1.km_fin"… con confianza media o baja. */
  dudosos: string[];
};

export type ResultadoLectura =
  | { ok: true; lectura: LecturaPlanilla }
  | { ok: false; motivo: "no_es_planilla" | "ilegible" | "sin_clave" | "error"; detalle?: string };

// El esquema va sin campos opcionales ni `null` (cada uno suma una rama a la
// gramática que arma la API, y con muchos la rechaza por "too large"): lo que
// no está escrito vuelve como "" o 0, y la confianza va en listas `dudosos`.
const CAMPOS_BLOQUE = ["hora_entrada", "hora_salida", "km_inicio", "km_fin", "destinos", "camarografo"] as const;
const CAMPOS_GENERALES = ["fecha", "patente", "mochila", "cliente", "chofer", "observaciones"] as const;

const vacioSiNo = (descripcion: string) => z.string().describe(`${descripcion} "" si no está escrito.`);
const kilometros = (descripcion: string) =>
  z.string().describe(`${descripcion} Solo dígitos, sin puntos (139.497 → "139497"); "" si no está escrito.`);

const Bloque = z.object({
  tipo: z.enum(["lapegue", "camara1", "camara2"]).describe("LAPEGUE, CÁMARA 1 o CÁMARA 2."),
  tiene_datos: z.boolean().describe("false si el bloque está vacío (sin horarios ni kilómetros escritos)."),
  hora_entrada: vacioSiNo('Hora de entrada como "HH:MM" (24 h).'),
  hora_salida: vacioSiNo('Hora de salida como "HH:MM" (24 h).'),
  km_inicio: kilometros("KM INICIO: lectura del cuentakilómetros."),
  km_fin: kilometros("KM FIN: lectura del cuentakilómetros."),
  km_total_escrito: kilometros("Lo escrito en KM TOT, tal cual (no lo calcules)."),
  km_exceso_escrito: kilometros("Lo escrito en KM EXC 60, tal cual (no lo calcules)."),
  destinos: z.array(z.string()).describe("Cada destino o dirección por separado, en el orden escrito."),
  camarografo: vacioSiNo('Camarógrafo del bloque (la línea "CÁMARA:"): el nombre completo de la lista de empleados si es claramente uno de ellos; si no, como está escrito.'),
  dudosos: z
    .array(z.enum(CAMPOS_BLOQUE))
    .describe("Los campos de este bloque que no se leen sin duda (un dígito o una letra dudosa, tachones, letra muy difícil)."),
});

const Respuesta = z.object({
  es_planilla: z.boolean().describe("true si la foto es una planilla de kilómetros de un móvil."),
  legible: z.boolean().describe("false si está tan borrosa, cortada o movida que no se pueden leer los datos principales."),
  fecha: z
    .object({
      dia: z.number().int().describe("0 si no está escrito."),
      mes: z.number().int().describe("0 si no está escrito."),
      anio: z.number().int().describe("Solo si está escrito; si no, 0."),
    })
    .describe("Fecha de la planilla (suele estar como 2/12, sin año)."),
  patente: vacioSiNo('Patente del vehículo tal como está escrita (ej. "419", "AG 419", "PG"). Es el dato que identifica al móvil.'),
  mochila: vacioSiNo('Número de mochila: el número dentro del círculo, al lado de la patente y debajo de "Pergamino TV". Solo el número (ej. "4"). No identifica al móvil.'),
  cliente: vacioSiNo('Lo escrito en "Servicio para".'),
  chofer: vacioSiNo("Chofer, solo si la planilla tiene un lugar para el chofer y está completo: el nombre completo de la lista de empleados si es claramente uno de ellos; si no, como está escrito."),
  bloques: z.array(Bloque).describe("Siempre los tres bloques, en orden: lapegue, camara1, camara2."),
  observaciones: vacioSiNo("Lo escrito en Observaciones."),
  dudosos: z
    .array(z.enum(CAMPOS_GENERALES))
    .describe("Los datos generales que no se leen sin duda."),
});

const INSTRUCCIONES = `Leés fotos de planillas de kilómetros en papel de una productora de TV de Pergamino, Argentina. Cada móvil (vehículo) entrega una planilla por día. Los datos se cargan en un sistema interno y una persona los revisa antes de guardarlos.

Cómo es la planilla:
- Arriba: fecha (casi siempre día/mes sin año, ej. "2/12"), patente del vehículo (a veces completa, a veces solo los números o con las letras chiquitas arriba, ej. "AG 419"), al lado de la patente y debajo de "Pergamino TV" un número dentro de un círculo (el número de mochila: cada mochila de equipo está numerada) y "Servicio para" (el cliente).
- La patente es lo que identifica al móvil: leela con mucho cuidado. Ojo con las letras que parecen números (G y 6, O y 0, B y 8, S y 5, I y 1). El número del círculo es la mochila, no el móvil.
- Tres bloques, uno por turno: LAPEGUE (se completa solo a veces), CÁMARA 1 y CÁMARA 2. Cada bloque tiene Hora entrada, Hora salida, KM INICIO, KM FIN, KM TOT, KM EXC 60, Destinos y el nombre del camarógrafo.
- Al final: Observaciones.

Reglas:
- Copiá solo lo que está escrito. No inventes ni completes datos que no están: lo que no está escrito va como "" (o 0 en la fecha). Si un bloque está vacío, marcalo con tiene_datos=false y dejá sus campos vacíos.
- Los kilómetros son lecturas del cuentakilómetros con punto de miles: "139.497" es 139497. Devolvé enteros sin puntos.
- KM TOT y KM EXC devolvelos como están escritos, aunque la cuenta no dé: el sistema los compara con su propio cálculo.
- Horas en formato 24 h "HH:MM": "6" o "6 hs" es "06:00"; "21" es "21:00".
- Destinos: separalos (suelen ir separados por "/", comas o renglones) y escribí cada uno legible, con mayúscula inicial ("Sucre 5200", "Costanera Norte").
- Nombres de personas (camarógrafos y chofer): si lo escrito es claramente uno de los empleados de la lista (aunque esté solo el nombre o solo el apellido, en otro orden o con faltas), devolvé su nombre completo tal como figura en la lista. Si no se parece a ninguno, copialo como está escrito, con mayúscula inicial ("Ezequiel"). Si puede ser más de uno (por ejemplo, "Mario" y hay dos Mario), copialo como está escrito y marcalo como dudoso.
- Dudosos: poné en la lista "dudosos" (la general o la del bloque) cada campo que no se lea sin ninguna duda: un dígito de un kilómetro que puede ser otro, un número corregido o escrito encima, una letra dudosa de un nombre. La persona que revisa va a mirar esos campos. Un dato dudoso marcado como dudoso es mucho mejor que uno equivocado que parece seguro.`;

const MAX_TEXTO = 200;

const limpiarTexto = (v: string | null | undefined, max = MAX_TEXTO) => {
  const t = v?.replace(/\s+/g, " ").trim() ?? "";
  return t ? t.slice(0, max) : null;
};

function convertir(r: z.infer<typeof Respuesta>, hoy: string): LecturaPlanilla {
  const dudosos: string[] = [];
  const general = {
    patente: limpiarTexto(r.patente, 20),
    mochila: normalizarMochila(r.mochila),
    cliente: limpiarTexto(r.cliente),
    chofer: limpiarTexto(r.chofer, 120),
    observaciones: limpiarTexto(r.observaciones, 2000),
  };

  const fecha = fechaDePlanilla(r.fecha.dia || null, r.fecha.mes || null, r.fecha.anio || null, hoy);
  if (!fecha) dudosos.push("fecha");
  // Algo escrito en el redondel que no es un número: que lo mire la persona.
  if (r.mochila.trim() && !general.mochila) dudosos.push("mochila");
  for (const campo of r.dudosos) {
    // Un campo vacío no se marca: no hay nada que revisar.
    if (campo === "fecha" || general[campo] != null) dudosos.push(campo);
  }

  const bloques = { lapegue: null, camara1: null, camara2: null } as Record<TipoBloque, BloqueLeido | null>;
  for (const tipo of TIPOS_BLOQUE) {
    const b = r.bloques.find((x) => x.tipo === tipo);
    if (!b) continue;
    const leido: BloqueLeido = {
      hora_entrada: normalizarHora(b.hora_entrada),
      hora_salida: normalizarHora(b.hora_salida),
      km_inicio: normalizarKm(b.km_inicio),
      km_fin: normalizarKm(b.km_fin),
      km_total_escrito: normalizarKm(b.km_total_escrito),
      km_exceso_escrito: normalizarKm(b.km_exceso_escrito),
      destinos: b.destinos.map((d) => limpiarTexto(d)).filter((d): d is string => Boolean(d)).slice(0, 30),
      camarografo: limpiarTexto(b.camarografo, 120),
    };
    const vacio =
      !b.tiene_datos &&
      leido.km_inicio == null &&
      leido.km_fin == null &&
      leido.hora_entrada == null &&
      leido.hora_salida == null &&
      leido.destinos.length === 0 &&
      leido.camarografo == null;
    if (vacio) continue;
    bloques[tipo] = leido;
    for (const campo of b.dudosos) {
      const valor = leido[campo];
      const tieneValor = Array.isArray(valor) ? valor.length > 0 : valor != null;
      if (tieneValor) dudosos.push(`${tipo}.${campo}`);
    }
    // Un valor que estaba escrito pero no se pudo interpretar también va a revisión.
    if (b.hora_entrada.trim() && !leido.hora_entrada) dudosos.push(`${tipo}.hora_entrada`);
    if (b.hora_salida.trim() && !leido.hora_salida) dudosos.push(`${tipo}.hora_salida`);
    if (b.km_inicio.trim() && leido.km_inicio == null) dudosos.push(`${tipo}.km_inicio`);
    if (b.km_fin.trim() && leido.km_fin == null) dudosos.push(`${tipo}.km_fin`);
  }

  return { fecha, ...general, bloques, dudosos: [...new Set(dudosos)] };
}

/**
 * Pide a Claude que lea la foto (o las fotos) de una planilla. `hoy` =
 * "AAAA-MM-DD" en Argentina, para completar el año de la fecha.
 */
export async function leerPlanilla(
  fotos: Uint8Array[],
  hoy: string,
  patentes: string[] = [],
  empleados: string[] = [],
): Promise<ResultadoLectura> {
  if (!process.env.ANTHROPIC_API_KEY) return { ok: false, motivo: "sin_clave" };

  const contenido: Anthropic.Beta.Messages.BetaContentBlockParam[] = [];
  fotos.forEach((jpeg, i) => {
    if (fotos.length > 1) contenido.push({ type: "text", text: `Foto ${i + 1} de ${fotos.length}:` });
    contenido.push({
      type: "image",
      source: { type: "base64", media_type: "image/jpeg", data: Buffer.from(jpeg).toString("base64") },
    });
  });
  const referencia = [
    patentes.length
      ? `Patentes de los móviles de la empresa, como referencia: ${patentes.join(", ")}. Copiá la patente tal como está escrita aunque no coincida con ninguna; si se parece a una pero no estás seguro, marcala como dudosa.`
      : "",
    empleados.length ? `Empleados de la empresa (camarógrafos y choferes): ${empleados.join("; ")}.` : "",
  ].filter(Boolean);
  contenido.push({ type: "text", text: [...referencia, "Leé la planilla y devolvé los datos."].join("\n\n") });

  try {
    const cliente = new Anthropic();
    const respuesta = await cliente.beta.messages.parse({
      model: MODELO_LECTURA,
      max_tokens: 16000,
      // Si el modelo declina por error, otro modelo retoma el pedido.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      // Letra a mano: esfuerzo medio (con bajo, más errores en los kilómetros y casi igual de rápido).
      output_config: { effort: "medium", format: betaZodOutputFormat(Respuesta) },
      system: INSTRUCCIONES,
      messages: [{ role: "user", content: contenido }],
    });
    if (respuesta.stop_reason === "refusal") return { ok: false, motivo: "error", detalle: "rechazado" };
    const r = respuesta.parsed_output;
    if (!r) return { ok: false, motivo: "error", detalle: `sin datos (${respuesta.stop_reason})` };
    if (!r.es_planilla) return { ok: false, motivo: "no_es_planilla" };
    if (!r.legible) return { ok: false, motivo: "ilegible" };
    return { ok: true, lectura: convertir(r, hoy) };
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) return { ok: false, motivo: "sin_clave" };
    if (error instanceof Anthropic.APIError) return { ok: false, motivo: "error", detalle: `${error.status} ${error.message}` };
    throw error;
  }
}

/** Lectura de ejemplo para el modo demo (la planilla del 2/12 del pedido). */
export function lecturaDemo(hoy: string, n: number): LecturaPlanilla {
  const fecha = fechaDePlanilla(2, 12, null, hoy);
  const base = 139497 + n * 211;
  return {
    fecha,
    patente: n % 2 ? "009" : "008",
    mochila: "2",
    cliente: "Noticiero central",
    chofer: null,
    observaciones: n % 2 ? null : "Cubierta trasera con poco aire.",
    bloques: {
      lapegue: null,
      camara1: {
        hora_entrada: "06:00",
        hora_salida: "21:00",
        km_inicio: base,
        km_fin: base + 123,
        km_total_escrito: 123,
        km_exceso_escrito: 63,
        destinos: ["Sucre 5200", "Costanera Norte", "Hipólito Yrigoyen 1501", "Días Vélez 5438", "Club Pescador", "Don Torcuato"],
        camarografo: "Valentín Correa",
      },
      camara2:
        n % 2
          ? {
              hora_entrada: "14:00",
              hora_salida: "22:30",
              km_inicio: base + 123,
              km_fin: base + 171,
              km_total_escrito: 48,
              km_exceso_escrito: 0,
              destinos: ["Estadio", "Centro"],
              camarografo: "Martín Sosa",
            }
          : null,
    },
    dudosos: ["mochila", "camara1.km_fin", "camara1.destinos"],
  };
}
