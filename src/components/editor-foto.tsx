"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Crop, Loader2, RotateCcw, RotateCw, Undo2, X } from "lucide-react";
import { abrirImagen } from "@/lib/imagen-cliente";

/** Recorte en proporciones de la foto ya girada (0 a 1). */
type Recorte = { x: number; y: number; w: number; h: number };
type Giro = 0 | 90 | 180 | 270;
type Agarre = "mover" | "n" | "s" | "e" | "o" | "ne" | "no" | "se" | "so";

const COMPLETO: Recorte = { x: 0, y: 0, w: 1, h: 1 };
const MINIMO = 0.06;
/** Lado mayor de la foto que se guarda (después cada sección la achica a su medida). */
const LADO_MAXIMO = 2600;

/** Gira el recorte junto con la foto (90° a la derecha o a la izquierda). */
function girarRecorte(r: Recorte, derecha: boolean): Recorte {
  return derecha ? { x: 1 - r.y - r.h, y: r.x, w: r.h, h: r.w } : { x: r.y, y: 1 - r.x - r.w, w: r.h, h: r.w };
}

/** Dibuja la foto girada en un lienzo de `ancho` × `alto` (la foto girada completa). */
function dibujarGirada(c: CanvasRenderingContext2D, img: CanvasImageSource, giro: Giro, ancho: number, alto: number) {
  if (giro === 90) {
    c.translate(ancho, 0);
    c.rotate(Math.PI / 2);
  } else if (giro === 180) {
    c.translate(ancho, alto);
    c.rotate(Math.PI);
  } else if (giro === 270) {
    c.translate(0, alto);
    c.rotate(-Math.PI / 2);
  }
  const girada = giro === 90 || giro === 270;
  c.drawImage(img, 0, 0, girada ? alto : ancho, girada ? ancho : alto);
}

function medidas(img: ImageBitmap | HTMLImageElement) {
  return "naturalWidth" in img ? { w: img.naturalWidth, h: img.naturalHeight } : { w: img.width, h: img.height };
}

/**
 * Editor de fotos: girar y recortar antes de subir una foto (o para arreglar
 * una ya guardada). Devuelve un JPEG nuevo en `alListo`; si `alListo`
 * devuelve un texto, se muestra como error y el editor queda abierto.
 */
export function EditorFoto({
  fuente,
  titulo = "Editar foto",
  boton = "Listo",
  alCancelar,
  alListo,
}: {
  /** La foto: un archivo recién elegido o el enlace de una ya guardada. */
  fuente: Blob | string;
  titulo?: string;
  boton?: string;
  alCancelar: () => void;
  alListo: (archivo: File) => Promise<string | null | void> | string | null | void;
}) {
  const [imagen, setImagen] = useState<ImageBitmap | HTMLImageElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [giro, setGiro] = useState<Giro>(0);
  const [recorte, setRecorte] = useState<Recorte>(COMPLETO);
  const [guardando, setGuardando] = useState(false);
  const lienzo = useRef<HTMLCanvasElement>(null);
  const marco = useRef<HTMLDivElement>(null);
  const arrastre = useRef<{ agarre: Agarre; x: number; y: number; inicial: Recorte } | null>(null);

  // Abrir la foto
  useEffect(() => {
    let vigente = true;
    let abierta: ImageBitmap | HTMLImageElement | null = null;
    (async () => {
      try {
        let blob: Blob;
        if (typeof fuente === "string") {
          const r = await fetch(fuente);
          if (!r.ok) throw new Error("No se pudo bajar la foto. Probá de nuevo.");
          blob = await r.blob();
        } else {
          blob = fuente;
        }
        const archivo = blob instanceof File ? blob : new File([blob], "foto", { type: blob.type });
        abierta = await abrirImagen(archivo);
        if (vigente) setImagen(abierta);
        else if ("close" in abierta) abierta.close();
      } catch (e) {
        if (vigente) setError(e instanceof Error ? e.message : "No se pudo abrir la foto.");
      }
    })();
    return () => {
      vigente = false;
      if (abierta && "close" in abierta) abierta.close();
    };
  }, [fuente]);

  // Vista previa de la foto girada
  useEffect(() => {
    const c = lienzo.current?.getContext("2d");
    if (!imagen || !c || !lienzo.current) return;
    const { w, h } = medidas(imagen);
    const girada = giro === 90 || giro === 270;
    const escala = Math.min(1, 1400 / Math.max(w, h));
    const ancho = Math.round((girada ? h : w) * escala);
    const alto = Math.round((girada ? w : h) * escala);
    lienzo.current.width = ancho;
    lienzo.current.height = alto;
    c.save();
    dibujarGirada(c, imagen, giro, ancho, alto);
    c.restore();
  }, [imagen, giro]);

  // Esc cierra; no se mueve la página de atrás
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !guardando) alCancelar();
    };
    window.addEventListener("keydown", tecla);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", tecla);
      document.body.style.overflow = overflow;
    };
  }, [alCancelar, guardando]);

  function girar(derecha: boolean) {
    setGiro((g) => (((g + (derecha ? 90 : 270)) % 360) as Giro));
    setRecorte((r) => girarRecorte(r, derecha));
  }

  function empezar(agarre: Agarre, e: React.PointerEvent) {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    arrastre.current = { agarre, x: e.clientX, y: e.clientY, inicial: recorte };
  }

  function mover(e: React.PointerEvent) {
    const a = arrastre.current;
    const caja = marco.current?.getBoundingClientRect();
    if (!a || !caja) return;
    const dx = (e.clientX - a.x) / caja.width;
    const dy = (e.clientY - a.y) / caja.height;
    const r = a.inicial;
    if (a.agarre === "mover") {
      setRecorte({ ...r, x: Math.min(1 - r.w, Math.max(0, r.x + dx)), y: Math.min(1 - r.h, Math.max(0, r.y + dy)) });
      return;
    }
    let izq = r.x;
    let der = r.x + r.w;
    let arr = r.y;
    let aba = r.y + r.h;
    if (a.agarre.includes("o")) izq = Math.min(der - MINIMO, Math.max(0, r.x + dx));
    if (a.agarre.includes("e")) der = Math.max(izq + MINIMO, Math.min(1, r.x + r.w + dx));
    if (a.agarre.includes("n")) arr = Math.min(aba - MINIMO, Math.max(0, r.y + dy));
    if (a.agarre.includes("s")) aba = Math.max(arr + MINIMO, Math.min(1, r.y + r.h + dy));
    setRecorte({ x: izq, y: arr, w: der - izq, h: aba - arr });
  }

  function soltar() {
    arrastre.current = null;
  }

  async function terminar() {
    if (!imagen) return;
    setError(null);
    setGuardando(true);
    try {
      const { w, h } = medidas(imagen);
      const girada = giro === 90 || giro === 270;
      const ancho = girada ? h : w;
      const alto = girada ? w : h;
      const cx = recorte.x * ancho;
      const cy = recorte.y * alto;
      const cw = Math.max(1, recorte.w * ancho);
      const ch = Math.max(1, recorte.h * alto);
      const escala = Math.min(1, LADO_MAXIMO / Math.max(cw, ch));
      const salida = document.createElement("canvas");
      salida.width = Math.round(cw * escala);
      salida.height = Math.round(ch * escala);
      const c = salida.getContext("2d");
      if (!c) throw new Error("El navegador no puede editar la foto.");
      c.fillStyle = "#fff";
      c.fillRect(0, 0, salida.width, salida.height);
      c.scale(escala, escala);
      c.translate(-cx, -cy);
      dibujarGirada(c, imagen, giro, ancho, alto);
      const blob = await new Promise<Blob>((ok, mal) => salida.toBlob((b) => (b ? ok(b) : mal(new Error("No se pudo guardar la foto."))), "image/jpeg", 0.9));
      const problema = await alListo(new File([blob], "foto.jpg", { type: "image/jpeg" }));
      if (problema) setError(problema);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar la foto.");
    } finally {
      setGuardando(false);
    }
  }

  const sinCambios = giro === 0 && recorte.x === 0 && recorte.y === 0 && recorte.w === 1 && recorte.h === 1;
  const agarres: { a: Agarre; clase: string; cursor: string }[] = [
    { a: "no", clase: "-top-3.5 -left-3.5", cursor: "nwse-resize" },
    { a: "ne", clase: "-top-3.5 -right-3.5", cursor: "nesw-resize" },
    { a: "so", clase: "-bottom-3.5 -left-3.5", cursor: "nesw-resize" },
    { a: "se", clase: "-right-3.5 -bottom-3.5", cursor: "nwse-resize" },
    { a: "n", clase: "-top-3.5 left-1/2 -translate-x-1/2", cursor: "ns-resize" },
    { a: "s", clase: "-bottom-3.5 left-1/2 -translate-x-1/2", cursor: "ns-resize" },
    { a: "o", clase: "top-1/2 -left-3.5 -translate-y-1/2", cursor: "ew-resize" },
    { a: "e", clase: "top-1/2 -right-3.5 -translate-y-1/2", cursor: "ew-resize" },
  ];

  return createPortal(
    <div className="fixed inset-0 z-[90] flex flex-col bg-zinc-950 text-white" role="dialog" aria-modal="true" aria-label={titulo}>
      <div className="flex items-center gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <button type="button" onClick={alCancelar} disabled={guardando} className="grid size-10 place-items-center rounded-full bg-white/10 disabled:opacity-40" aria-label="Cancelar">
          <X className="size-5" aria-hidden />
        </button>
        <p className="min-w-0 flex-1 truncate text-center text-[15px] font-semibold">{titulo}</p>
        <button
          type="button"
          onClick={() => void terminar()}
          disabled={!imagen || guardando}
          className="inline-flex h-10 items-center gap-2 rounded-full bg-marca-600 px-5 text-sm font-semibold disabled:opacity-50"
        >
          {guardando && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {guardando ? "Guardando…" : boton}
        </button>
      </div>

      <div className="grid min-h-0 flex-1 place-items-center overflow-hidden px-5 py-4 touch-none select-none">
        {!imagen && !error && (
          <p className="flex items-center gap-2 text-sm text-white/70">
            <Loader2 className="size-4 animate-spin" aria-hidden /> Abriendo la foto…
          </p>
        )}
        <div ref={marco} className={`relative ${imagen ? "" : "hidden"}`} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar}>
          <canvas ref={lienzo} className="block max-h-[calc(100dvh-13rem)] max-w-full" />
          {imagen && (
            <div
              className="absolute cursor-move outline outline-2 outline-white shadow-[0_0_0_9999px_rgba(0,0,0,0.6)]"
              style={{ left: `${recorte.x * 100}%`, top: `${recorte.y * 100}%`, width: `${recorte.w * 100}%`, height: `${recorte.h * 100}%` }}
              onPointerDown={(e) => empezar("mover", e)}
            >
              <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                {Array.from({ length: 9 }, (_, i) => (
                  <span key={i} className="border border-white/25" />
                ))}
              </div>
              {agarres.map(({ a, clase, cursor }) => (
                <span
                  key={a}
                  onPointerDown={(e) => empezar(a, e)}
                  className={`absolute grid size-7 place-items-center ${clase}`}
                  style={{ cursor }}
                  aria-hidden
                >
                  <span className={`block bg-white shadow ${a.length === 2 ? "size-3.5 rounded-sm" : a === "n" || a === "s" ? "h-1.5 w-6 rounded-full" : "h-6 w-1.5 rounded-full"}`} />
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="mx-auto mb-2 max-w-md rounded-2xl bg-marca-600/90 px-4 py-2 text-center text-sm font-semibold">
          {error}
        </p>
      )}
      <div className="flex items-center justify-center gap-2 px-3 pt-1">
        <BotonHerramienta onClick={() => girar(false)} disabled={!imagen || guardando} texto="Izquierda" icono={<RotateCcw className="size-5" aria-hidden />} etiqueta="Girar a la izquierda" />
        <BotonHerramienta onClick={() => girar(true)} disabled={!imagen || guardando} texto="Derecha" icono={<RotateCw className="size-5" aria-hidden />} etiqueta="Girar a la derecha" />
        <BotonHerramienta
          onClick={() => setRecorte(COMPLETO)}
          disabled={!imagen || guardando || (recorte.w === 1 && recorte.h === 1)}
          texto="Sin recorte"
          icono={<Crop className="size-5" aria-hidden />}
          etiqueta="Quitar el recorte"
        />
        <BotonHerramienta
          onClick={() => {
            setGiro(0);
            setRecorte(COMPLETO);
          }}
          disabled={!imagen || guardando || sinCambios}
          texto="Deshacer"
          icono={<Undo2 className="size-5" aria-hidden />}
          etiqueta="Deshacer los cambios"
        />
      </div>
      <p className="pb-[max(0.75rem,env(safe-area-inset-bottom))] text-center text-xs text-white/50">Arrastrá las esquinas para recortar.</p>
    </div>,
    document.body,
  );
}

function BotonHerramienta({
  onClick,
  disabled,
  texto,
  icono,
  etiqueta,
}: {
  onClick: () => void;
  disabled: boolean;
  texto: string;
  icono: React.ReactNode;
  etiqueta: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={etiqueta}
      title={etiqueta}
      className="flex w-20 flex-col items-center gap-1 rounded-2xl py-2 text-xs font-semibold text-white/85 transition hover:bg-white/10 disabled:opacity-35"
    >
      {icono}
      {texto}
    </button>
  );
}
