"use client";

import { useState } from "react";
import { FileDown, LoaderCircle, SendHorizontal, Sparkles } from "lucide-react";
import type { RespuestaIAReporte } from "@/app/api/reportes/ia/route";

type Intercambio = { pregunta: string; respuesta: string | null; aviso?: boolean };

async function preguntarIA(consulta: string, pregunta?: string): Promise<{ texto: string; aviso: boolean }> {
  try {
    const res = await fetch("/api/reportes/ia", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ consulta, pregunta }),
    });
    const r = (await res.json()) as RespuestaIAReporte;
    return "texto" in r ? { texto: r.texto, aviso: false } : { texto: r.aviso, aviso: true };
  } catch {
    return { texto: "No hay conexión. Probá de nuevo.", aviso: true };
  }
}

/** Texto de la IA: renglones con "- " como viñetas. */
function TextoIA({ texto }: { texto: string }) {
  const renglones = texto.split(/\n+/).map((r) => r.trim()).filter(Boolean);
  return (
    <div className="space-y-1.5 text-[15px] leading-relaxed text-zinc-800">
      {renglones.map((r, i) =>
        /^[-•*]\s+/.test(r) ? (
          <p key={i} className="flex gap-2">
            <span className="mt-[9px] size-1.5 shrink-0 rounded-full bg-zinc-400" aria-hidden />
            <span>{r.replace(/^[-•*]\s+/, "")}</span>
          </p>
        ) : (
          <p key={i}>{r}</p>
        ),
      )}
    </div>
  );
}

/**
 * Resumen del período escrito por la IA y preguntas sobre los mismos datos.
 * Se monta de nuevo (key) cuando cambian el período o los filtros.
 */
export function ResumenIA({ consulta }: { consulta: string }) {
  const [resumen, setResumen] = useState<{ texto: string; aviso: boolean } | null>(null);
  const [cargando, setCargando] = useState(false);
  const [charla, setCharla] = useState<Intercambio[]>([]);
  const [pregunta, setPregunta] = useState("");
  const esperando = charla.some((c) => c.respuesta === null);

  async function generar() {
    setCargando(true);
    setResumen(await preguntarIA(consulta));
    setCargando(false);
  }

  async function preguntar(ev: React.FormEvent) {
    ev.preventDefault();
    const texto = pregunta.trim();
    if (!texto || esperando) return;
    setPregunta("");
    setCharla((c) => [...c, { pregunta: texto, respuesta: null }]);
    const r = await preguntarIA(consulta, texto);
    setCharla((c) => c.map((x) => (x.pregunta === texto && x.respuesta === null ? { ...x, respuesta: r.texto, aviso: r.aviso } : x)));
  }

  const parametros = [...new URLSearchParams(consulta).entries()];

  return (
    <div>
      <div className="flex items-center gap-2">
        <span className="grid size-8 place-items-center rounded-xl bg-marca-50 text-marca-600">
          <Sparkles className="size-4" aria-hidden />
        </span>
        <h2 className="text-lg font-bold tracking-tight">Resumen con IA</h2>
      </div>

      <div className="mt-3">
        {resumen ? (
          resumen.aviso ? (
            <p role="alert" className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
              {resumen.texto}
            </p>
          ) : (
            <TextoIA texto={resumen.texto} />
          )
        ) : (
          <p className="text-sm text-zinc-500">La IA lee las planillas del período y te cuenta lo importante: quién anduvo más, los excesos y lo que llama la atención.</p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          {(!resumen || resumen.aviso) && (
            <button
              type="button"
              onClick={generar}
              disabled={cargando}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-zinc-900 px-4 text-sm font-semibold text-white transition hover:bg-zinc-700 disabled:opacity-60"
            >
              {cargando ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
              {cargando ? "Leyendo las planillas…" : resumen ? "Probar de nuevo" : "Generar resumen"}
            </button>
          )}
          {resumen && !resumen.aviso && (
            <form method="post" action="/api/reportes/exportar">
              {parametros.map(([k, v]) => (
                <input key={k} type="hidden" name={k} value={v} />
              ))}
              <input type="hidden" name="formato" value="pdf" />
              <input type="hidden" name="resumen" value={resumen.texto} />
              <button
                type="submit"
                className="inline-flex h-10 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-zinc-800 ring-1 ring-zinc-200 transition hover:bg-zinc-50"
              >
                <FileDown className="size-4" aria-hidden />
                PDF con este resumen
              </button>
            </form>
          )}
        </div>
      </div>

      <div className="mt-5 border-t border-zinc-100 pt-4">
        {charla.length > 0 && (
          <ul className="mb-3 space-y-3">
            {charla.map((c, i) => (
              <li key={i}>
                <p className="ml-auto w-fit max-w-[90%] rounded-2xl rounded-br-md bg-zinc-900 px-3.5 py-2 text-sm text-white">{c.pregunta}</p>
                <div className="mt-1.5 max-w-[95%]">
                  {c.respuesta === null ? (
                    <p className="inline-flex items-center gap-2 text-sm text-zinc-500">
                      <LoaderCircle className="size-4 animate-spin" aria-hidden />
                      Pensando…
                    </p>
                  ) : c.aviso ? (
                    <p className="text-sm text-amber-800">{c.respuesta}</p>
                  ) : (
                    <TextoIA texto={c.respuesta} />
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={preguntar} className="flex items-center gap-2">
          <input
            value={pregunta}
            onChange={(e) => setPregunta(e.target.value)}
            maxLength={500}
            placeholder="Preguntá algo: ¿qué móvil fue más veces a Rosario?"
            aria-label="Pregunta para la IA sobre este período"
            enterKeyHint="send"
            className="h-11 min-w-0 flex-1 rounded-full bg-zinc-50 px-4 text-[15px] ring-1 ring-zinc-200 outline-none focus:bg-white focus:ring-2 focus:ring-zinc-900"
          />
          <button
            type="submit"
            disabled={!pregunta.trim() || esperando}
            aria-label="Preguntar"
            className="grid size-11 shrink-0 place-items-center rounded-full bg-marca-600 text-white transition hover:bg-marca-700 disabled:opacity-40"
          >
            <SendHorizontal className="size-[18px]" aria-hidden />
          </button>
        </form>
      </div>
    </div>
  );
}
