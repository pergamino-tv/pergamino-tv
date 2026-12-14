"use client";

import { useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { enmascararFecha, enmascararHora, isoATexto, mesVecino, nombreDelMes, semanasDelMes, textoAIso } from "@/lib/fechas";
import { hoyISO } from "@/lib/formato";
import { normalizarHora } from "@/lib/planillas";

// Campos propios de fecha y hora: el <input type="date"> del navegador muestra
// la fecha como la tenga configurada la compu (en inglés, MES/DÍA/AÑO) y el
// de hora puede mostrar AM/PM. Estos siempre son DÍA/MES/AÑO y 24 horas.

const INICIALES = ["L", "M", "M", "J", "V", "S", "D"];
const MENSAJE_FECHA = "Escribí la fecha como DÍA/MES/AÑO, por ejemplo 01/12/2026.";
// Se suma a las clases de cada pantalla: el campo se pone rojo si lo escrito no sirve.
const CLASE_INVALIDO = "aria-invalid:bg-marca-50/40 aria-invalid:ring-2 aria-invalid:ring-marca-500";

type PropsFecha = {
  id?: string;
  /** Con nombre, manda "AAAA-MM-DD" en el formulario (en un campo oculto). */
  name?: string;
  /** Controlado: "AAAA-MM-DD" o "". */
  value?: string;
  defaultValue?: string | null;
  /** Avisa solo fechas completas y válidas (o "" al borrar). */
  onChange?: (iso: string) => void;
  min?: string;
  max?: string;
  required?: boolean;
  /** Estilos del campo (cada pantalla tiene los suyos). */
  className: string;
  /** Clases del contenedor (ancho). */
  ancho?: string;
  "aria-label"?: string;
};

export function CampoFecha({
  id,
  name,
  value,
  defaultValue,
  onChange,
  min,
  max,
  required,
  className,
  ancho = "w-full",
  "aria-label": etiqueta,
}: PropsFecha) {
  const controlado = value !== undefined;
  const [propio, setPropio] = useState(defaultValue ?? "");
  const iso = controlado ? value : propio;
  const [texto, setTexto] = useState(() => isoATexto(iso));
  const [isoVisto, setIsoVisto] = useState(iso);
  // Si la fecha cambia desde afuera (otra lectura, "Limpiar"…), se muestra.
  if (iso !== isoVisto) {
    setIsoVisto(iso);
    if (textoAIso(texto) !== iso) setTexto(isoATexto(iso));
  }

  const campo = useRef<HTMLInputElement>(null);
  const dialogo = useRef<HTMLDialogElement>(null);
  const [mes, setMes] = useState(() => (iso || "2026-01-01").slice(0, 7));
  const [hoy, setHoy] = useState("");

  const enRango = (d: string) => (!min || d >= min) && (!max || d <= max);
  const valida = (t: string) => {
    const d = textoAIso(t);
    return d && enRango(d) ? d : null;
  };
  const invalido = texto.length >= 10 && !valida(texto);

  function fijar(d: string) {
    campo.current?.setCustomValidity("");
    if (d === iso) return;
    if (!controlado) setPropio(d);
    onChange?.(d);
  }

  function escribir(e: React.ChangeEvent<HTMLInputElement>) {
    const t = enmascararFecha(e.target.value, texto);
    setTexto(t);
    if (!t) return fijar("");
    const d = valida(t);
    if (d && t.length === 10) return fijar(d);
    e.target.setCustomValidity(MENSAJE_FECHA);
  }

  // Al salir del campo: completa "1/12/26" → 01/12/2026, o vuelve a la última
  // fecha buena si lo escrito no sirve.
  function salir() {
    if (!texto.trim()) return fijar("");
    const d = valida(texto);
    setTexto(isoATexto(d ?? iso));
    if (d) fijar(d);
    else campo.current?.setCustomValidity("");
  }

  function abrir() {
    const h = hoyISO(Date.now());
    setHoy(h);
    setMes((valida(texto) ?? (iso || (max && max < h ? max : h))).slice(0, 7));
    dialogo.current?.showModal();
  }

  function elegir(d: string) {
    setTexto(isoATexto(d));
    fijar(d);
    dialogo.current?.close();
  }

  const titulo = (min || max) && [min && `desde ${isoATexto(min)}`, max && `hasta ${isoATexto(max)}`].filter(Boolean).join(" ");

  return (
    <div className={`relative ${ancho}`}>
      <input
        ref={campo}
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="DD/MM/AAAA"
        maxLength={10}
        value={texto}
        onChange={escribir}
        onBlur={salir}
        required={required}
        aria-label={etiqueta}
        aria-invalid={invalido || undefined}
        title={titulo ? `Fecha ${titulo}` : undefined}
        className={`${className} ${CLASE_INVALIDO} tabular-nums`}
        style={{ paddingRight: "2.75rem" }}
      />
      <button
        type="button"
        onClick={abrir}
        className="absolute top-1/2 right-1.5 grid size-9 -translate-y-1/2 place-items-center rounded-full text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
        aria-label={etiqueta ? `Elegir ${etiqueta.toLowerCase()} en el calendario` : "Elegir en el calendario"}
      >
        <CalendarDays className="size-[18px]" aria-hidden />
      </button>
      {name && <input type="hidden" name={name} value={iso} />}

      <dialog
        ref={dialogo}
        aria-label="Calendario"
        onClick={(e) => e.target === e.currentTarget && dialogo.current?.close()}
        className="m-auto w-[min(92vw,22rem)] rounded-3xl bg-white p-0 text-zinc-900 shadow-2xl backdrop:bg-zinc-950/30"
      >
        <div className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <button type="button" onClick={() => setMes(mesVecino(mes, -1))} className="grid size-10 place-items-center rounded-full hover:bg-zinc-100" aria-label="Mes anterior">
              <ChevronLeft className="size-5" aria-hidden />
            </button>
            <p className="font-semibold">{nombreDelMes(mes)}</p>
            <button type="button" onClick={() => setMes(mesVecino(mes, 1))} className="grid size-10 place-items-center rounded-full hover:bg-zinc-100" aria-label="Mes siguiente">
              <ChevronRight className="size-5" aria-hidden />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {INICIALES.map((d, i) => (
              <span key={i} className="py-1 text-xs font-semibold text-zinc-400" aria-hidden>
                {d}
              </span>
            ))}
            {semanasDelMes(mes)
              .flat()
              .map((d, i) =>
                d ? (
                  <button
                    key={d}
                    type="button"
                    onClick={() => elegir(d)}
                    disabled={!enRango(d)}
                    aria-label={isoATexto(d)}
                    aria-pressed={d === iso}
                    className={`grid h-10 place-items-center rounded-full text-[15px] tabular-nums transition disabled:text-zinc-300 disabled:hover:bg-transparent ${
                      d === iso ? "bg-zinc-900 font-semibold text-white" : d === hoy ? "font-semibold text-marca-600 ring-1 ring-marca-200 hover:bg-zinc-100" : "hover:bg-zinc-100"
                    }`}
                  >
                    {Number(d.slice(8))}
                  </button>
                ) : (
                  <span key={`v${i}`} />
                ),
              )}
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-3">
            {hoy && enRango(hoy) ? (
              <button type="button" onClick={() => elegir(hoy)} className="rounded-full px-3 py-2 text-sm font-semibold text-marca-600 hover:bg-marca-50">
                Hoy
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-1">
              {!required && iso && (
                <button
                  type="button"
                  onClick={() => {
                    setTexto("");
                    fijar("");
                    dialogo.current?.close();
                  }}
                  className="rounded-full px-3 py-2 text-sm font-semibold text-zinc-500 hover:bg-zinc-100"
                >
                  Borrar
                </button>
              )}
              <button type="button" onClick={() => dialogo.current?.close()} className="rounded-full px-3 py-2 text-sm font-semibold text-zinc-900 hover:bg-zinc-100">
                Cerrar
              </button>
            </div>
          </div>
        </div>
      </dialog>
    </div>
  );
}

type PropsHora = {
  id?: string;
  /** "HH:MM" o "". */
  value: string;
  /** Avisa solo horas completas y válidas (o "" al borrar). */
  onChange: (hora: string) => void;
  required?: boolean;
  className: string;
  "aria-label"?: string;
};

/** Hora en 24 h, "HH:MM": acepta "6", "6.30" o "0630" y la completa al salir. */
export function CampoHora({ id, value, onChange, required, className, "aria-label": etiqueta }: PropsHora) {
  const [texto, setTexto] = useState(value);
  const [valorVisto, setValorVisto] = useState(value);
  if (value !== valorVisto) {
    setValorVisto(value);
    if (normalizarHora(texto) !== value) setTexto(value);
  }
  const invalido = texto.length >= 5 && !normalizarHora(texto);

  function fijar(h: string, campo: HTMLInputElement) {
    campo.setCustomValidity("");
    if (h !== value) onChange(h);
  }

  return (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder="HH:MM"
      maxLength={5}
      value={texto}
      required={required}
      aria-label={etiqueta}
      aria-invalid={invalido || undefined}
      onChange={(e) => {
        const t = enmascararHora(e.target.value, texto);
        setTexto(t);
        const h = normalizarHora(t);
        if (!t) fijar("", e.target);
        else if (h && t.length === 5) fijar(h, e.target);
        else e.target.setCustomValidity("Escribí la hora como HH:MM, en 24 horas (por ejemplo 19:30).");
      }}
      onBlur={(e) => {
        if (!texto.trim()) return fijar("", e.target);
        const h = normalizarHora(texto);
        setTexto(h ?? value);
        if (h) fijar(h, e.target);
        else e.target.setCustomValidity("");
      }}
      className={`${className} ${CLASE_INVALIDO} tabular-nums`}
    />
  );
}

/**
 * Fecha y hora juntas (DÍA/MES/AÑO + 24 h). Manda en el formulario
 * "AAAA-MM-DDTHH:MM", lo mismo que mandaba el campo del navegador.
 */
export function CampoFechaHora({ name, required, max, className }: { name: string; required?: boolean; max?: string; className: string }) {
  const [fecha, setFecha] = useState("");
  const [hora, setHora] = useState("");
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] gap-2">
      <CampoFecha value={fecha} onChange={setFecha} max={max} required={required} className={className} aria-label="Fecha" />
      <CampoHora value={hora} onChange={setHora} required={required} className={className} aria-label="Hora" />
      <input type="hidden" name={name} value={fecha && hora ? `${fecha}T${hora}` : ""} />
    </div>
  );
}
