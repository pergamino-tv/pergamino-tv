import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { miles, type Reporte } from "@/lib/reportes";

export type ResultadoResumen = { ok: true; texto: string } | { ok: false; motivo: "sin_clave" | "error"; detalle?: string };

const INSTRUCCIONES = `Sos el asistente de reportes de una productora de TV de Pergamino (Argentina) que tiene una flota de móviles (autos de exteriores). Te paso los datos de un reporte de kilómetros armado con las planillas diarias de cada móvil.

Cada planilla tiene hasta tres turnos (LAPEGUE, CÁMARA 1, CÁMARA 2) con hora de entrada y salida, km de inicio y fin, destinos y camarógrafo. Cada turno (o el día entero, según cómo se cargó la planilla) cubre una cantidad fija de km; lo que pasa de eso es exceso y se cobra aparte.

Cómo responder:
- Usá solo los datos que te paso. Si algo no está en los datos, decilo; no inventes.
- Hacé las cuentas con cuidado: los números que des tienen que coincidir con los datos.
- Español rioplatense, claro y directo, para quien administra la flota.
- Texto plano, sin títulos, negritas ni tablas. Para listas, renglones que empiecen con "- ".
- Km con punto de miles ("1.234 km"); fechas como "lunes 7/12".`;

const PEDIDO_RESUMEN = `Escribí un resumen del período para el administrador. Primero una oración con lo más importante. Después entre 3 y 6 renglones con "- " sobre: cómo se repartieron los km entre los móviles, los días más cargados, los excesos más grandes (qué móvil, qué día, qué turno y qué camarógrafo), destinos que se repiten y cualquier cosa que llame la atención (km muy altos en un turno, turnos sin camarógrafo, móviles sin planillas varios días). Nada de recomendaciones genéricas.`;

/**
 * Pide a Claude un resumen del reporte o la respuesta a una pregunta sobre él.
 * `datos` es el texto de `textoParaIA` (va con caché: las preguntas sobre el
 * mismo reporte lo reusan).
 */
export async function resumirReporte(datos: string, pregunta: string | null): Promise<ResultadoResumen> {
  if (!process.env.ANTHROPIC_API_KEY) return { ok: false, motivo: "sin_clave" };
  const pedido = pregunta
    ? `Pregunta del administrador: ${pregunta}\n\nRespondé corto (de 1 a 5 oraciones o renglones con "- "), con los números que la respaldan.`
    : PEDIDO_RESUMEN;
  try {
    const cliente = new Anthropic();
    const respuesta = await cliente.beta.messages
      .stream({
        model: "claude-opus-5-5",
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "medium" },
        system: INSTRUCCIONES,
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: datos, cache_control: { type: "ephemeral" } },
              { type: "text", text: pedido },
            ],
          },
        ],
      })
      .finalMessage();
    if (respuesta.stop_reason === "refusal") return { ok: false, motivo: "error", detalle: "rechazado" };
    const texto = respuesta.content
      .flatMap((b) => (b.type === "text" ? [b.text] : []))
      .join("\n")
      .replace(/\*\*/g, "")
      .trim();
    if (!texto) return { ok: false, motivo: "error", detalle: `sin texto (${respuesta.stop_reason})` };
    return { ok: true, texto };
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) return { ok: false, motivo: "sin_clave" };
    if (error instanceof Anthropic.APIError) return { ok: false, motivo: "error", detalle: `${error.status} ${error.message}` };
    throw error;
  }
}

/** Resumen armado sin IA, para el modo demo. */
export function resumenDemo(r: Reporte): string {
  const porKm = [...r.porMovil].sort((a, b) => b.km - a.km);
  const top = porKm[0];
  const ultimo = porKm.at(-1);
  const dia = [...r.porDia].sort((a, b) => b.km - a.km)[0];
  const exceso = [...r.viajes].filter((v) => v.km_exceso).sort((a, b) => (b.km_exceso ?? 0) - (a.km_exceso ?? 0))[0];
  const cam = [...r.porCamarografo].sort((a, b) => b.turnos - a.turnos || b.km - a.km)[0];
  const renglones = [
    `En el período se hicieron ${miles(r.km)} km en ${r.dias} días trabajados (${miles(r.promedioDiario)} km por día), con ${miles(r.exceso)} km excedidos.`,
  ];
  if (top) renglones.push(`- ${top.codigo} fue el que más anduvo: ${miles(top.km)} km en ${top.dias} días.`);
  if (ultimo && ultimo !== top) renglones.push(`- ${ultimo.codigo} fue el que menos: ${miles(ultimo.km)} km.`);
  if (dia) renglones.push(`- El día más cargado fue el ${dia.fecha.slice(8, 10)}/${dia.fecha.slice(5, 7)}, con ${miles(dia.km)} km entre ${dia.moviles} móviles.`);
  if (exceso)
    renglones.push(
      `- El exceso más grande fue de ${miles(exceso.km_exceso ?? 0)} km: ${exceso.movil} el ${exceso.fecha.slice(8, 10)}/${exceso.fecha.slice(5, 7)}${exceso.camarografo ? ` con ${exceso.camarografo}` : ""}.`,
    );
  if (cam) renglones.push(`- ${cam.nombre} es quien hizo más turnos (${cam.turnos}).`);
  renglones.push("(Modo demo: este resumen está armado sin IA. Con la clave de Claude cargada lo escribe la IA y se le pueden hacer preguntas.)");
  return renglones.join("\n");
}
