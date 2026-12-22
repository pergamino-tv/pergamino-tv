"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { editarFotoPlanilla } from "@/app/(app)/planillas/acciones";
import { Crop, ImageOff, ImagePlus, Loader2, Maximize2, RotateCw, Trash2, X, ZoomIn, ZoomOut } from "lucide-react";
import { EditorFoto } from "@/components/editor-foto";
import { achicarFoto } from "@/lib/imagen-cliente";

/** "Agregar foto": sube una o varias y avisa si alguna falló. */
export function BotonAgregarFoto({
  acepta,
  alAgregar,
  className = "",
}: {
  acepta: string;
  /** Devuelve un texto si falló. */
  alAgregar: (archivos: File[]) => Promise<string | null | void>;
  className?: string;
}) {
  const [subiendo, setSubiendo] = useState(false);
  const [problema, setProblema] = useState<string | null>(null);

  async function elegir(archivos: File[]) {
    setProblema(null);
    setSubiendo(true);
    try {
      setProblema((await alAgregar(archivos)) || null);
    } catch {
      setProblema("No se pudo agregar la foto. Probá de nuevo.");
    } finally {
      setSubiendo(false);
    }
  }

  return (
    <>
      <label
        className={`inline-flex h-8 items-center gap-1.5 rounded-2xl bg-vino px-3 text-xs font-semibold text-white focus-within:ring-2 focus-within:ring-marca-600 focus-within:ring-offset-2 ${subiendo ? "opacity-70" : "cursor-pointer"} ${className}`}
      >
        {subiendo ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <ImagePlus className="size-3.5" aria-hidden />}
        {subiendo ? "Subiendo…" : "Agregar foto"}
        <input
          type="file"
          accept={acepta}
          multiple
          disabled={subiendo}
          className="sr-only"
          onChange={(e) => {
            const archivos = [...(e.target.files ?? [])];
            e.target.value = "";
            if (archivos.length) void elegir(archivos);
          }}
        />
      </label>
      {problema && (
        <p role="alert" className="w-full text-sm font-semibold text-marca-700">
          {problema}
        </p>
      )}
    </>
  );
}

/**
 * Foto de la planilla al lado del formulario. Tocándola se abre en grande,
 * con zoom y para girarla (las fotos de celular a veces quedan acostadas).
 * Con `alEditar`, también se puede recortar y girar la foto de verdad.
 */
export function VisorFoto({
  fotos,
  className = "",
  alEditar,
  agregar,
  alQuitar,
}: {
  fotos: string[];
  className?: string;
  /** Guarda la foto editada en lugar de la que se ve; devuelve un texto si falló. */
  alEditar?: (indice: number, archivo: File) => Promise<string | null | void>;
  /** Botón para sumar fotos (la foto nueva queda a la vista). */
  agregar?: { acepta: string; alAgregar: (archivos: File[]) => Promise<string | null | void> };
  /** Saca la foto que se ve. */
  alQuitar?: (indice: number) => void;
}) {
  const [actual, setActual] = useState(0);
  const [abierta, setAbierta] = useState(false);
  const [editando, setEditando] = useState(false);
  const [giro, setGiro] = useState(0);
  const [zoom, setZoom] = useState(1);
  const visible = Math.min(actual, fotos.length - 1);
  const url = fotos[visible];
  // Al sumar una foto, se muestra la nueva.
  const [cuantas, setCuantas] = useState(fotos.length);
  if (cuantas !== fotos.length) {
    setCuantas(fotos.length);
    setActual(fotos.length > cuantas ? fotos.length - 1 : Math.max(0, visible));
    setGiro(0);
  }

  if (!url) {
    return (
      <div className={`grid place-items-center rounded-3xl vidrio p-10 text-center text-sm text-zinc-500 ${className}`}>
        <div>
          <ImageOff className="mx-auto mb-2 size-8 text-zinc-300" aria-hidden />
          Sin foto
          {agregar && (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <BotonAgregarFoto {...agregar} />
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => setAbierta(true)}
        className="group relative block w-full overflow-hidden rounded-3xl bg-vino"
        aria-label="Ver la foto en grande"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt="Foto de la planilla"
          className="mx-auto max-h-[45vh] w-auto object-contain transition lg:max-h-[calc(100vh-180px)]"
          style={{ transform: `rotate(${giro}deg)` }}
        />
        <span className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-2xl bg-black/60 px-3 py-1.5 text-xs font-semibold text-white">
          <Maximize2 className="size-3.5" aria-hidden />
          Ampliar
        </span>
      </button>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {fotos.length > 1 &&
          fotos.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setActual(i)}
              className={`h-8 rounded-2xl px-3 text-xs font-semibold ${i === visible ? "bg-vino text-white" : "cristal text-zinc-700 ring-1 ring-zinc-200"}`}
            >
              Foto {i + 1}
            </button>
          ))}
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setGiro((g) => (g + 90) % 360)}
            className="inline-flex h-8 items-center gap-1.5 rounded-2xl cristal px-3 text-xs font-semibold text-zinc-700 ring-1 ring-zinc-200"
          >
            <RotateCw className="size-3.5" aria-hidden />
            Girar
          </button>
          {alEditar && (
            <button
              type="button"
              onClick={() => setEditando(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-2xl bg-vino px-3 text-xs font-semibold text-white"
            >
              <Crop className="size-3.5" aria-hidden />
              Editar foto
            </button>
          )}
          {agregar && <BotonAgregarFoto {...agregar} />}
          {alQuitar && (
            <button
              type="button"
              onClick={() => alQuitar(visible)}
              className="inline-flex h-8 items-center gap-1.5 rounded-2xl cristal px-3 text-xs font-semibold text-marca-700 ring-1 ring-zinc-200"
            >
              <Trash2 className="size-3.5" aria-hidden />
              Quitar foto
            </button>
          )}
        </div>
      </div>

      {editando && alEditar && (
        <EditorFoto
          fuente={url}
          titulo="Editar la foto de la planilla"
          boton="Guardar"
          alCancelar={() => setEditando(false)}
          alListo={async (archivo) => {
            const problema = await alEditar(visible, archivo);
            if (problema) return problema;
            setGiro(0);
            setEditando(false);
          }}
        />
      )}

      {abierta &&
        createPortal(
          <div className="fixed inset-0 z-[80] flex flex-col bg-black/95" role="dialog" aria-label="Foto de la planilla">
            <div className="flex items-center gap-2 p-3 text-white">
              <button type="button" onClick={() => setZoom((z) => Math.max(1, z - 0.5))} className="grid size-10 place-items-center rounded-xl bg-white/10" aria-label="Alejar">
                <ZoomOut className="size-5" />
              </button>
              <span className="w-12 text-center text-sm tabular-nums">{Math.round(zoom * 100)}%</span>
              <button type="button" onClick={() => setZoom((z) => Math.min(4, z + 0.5))} className="grid size-10 place-items-center rounded-xl bg-white/10" aria-label="Acercar">
                <ZoomIn className="size-5" />
              </button>
              <button type="button" onClick={() => setGiro((g) => (g + 90) % 360)} className="grid size-10 place-items-center rounded-xl bg-white/10" aria-label="Girar">
                <RotateCw className="size-5" />
              </button>
              <button type="button" onClick={() => setAbierta(false)} className="ml-auto grid size-10 place-items-center rounded-xl bg-white/10" aria-label="Cerrar">
                <X className="size-5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-auto">
              <div
                className="grid min-h-full place-items-center p-2"
                style={{ width: `${zoom * 100}%` }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={url}
                  alt="Foto de la planilla en grande"
                  className="max-w-full"
                  style={{ transform: `rotate(${giro}deg)`, maxHeight: zoom === 1 ? "calc(100vh - 90px)" : undefined }}
                />
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

/** Fotos de una planilla guardada; los administradores pueden recortarlas o girarlas. */
export function FotosPlanillaGuardada({
  id,
  fotos,
  editable,
  className,
}: {
  id: string;
  fotos: { ruta: string; url: string }[];
  editable: boolean;
  className?: string;
}) {
  const router = useRouter();
  return (
    <VisorFoto
      className={className}
      fotos={fotos.map((f) => f.url)}
      alEditar={
        editable
          ? async (indice, archivo) => {
              const jpeg = await achicarFoto(archivo, 2000, 0.85);
              const datos = new FormData();
              datos.set("id", id);
              datos.set("ruta", fotos[indice].ruta);
              datos.set("archivo", new File([jpeg], "planilla.jpg", { type: "image/jpeg" }));
              const r = await editarFotoPlanilla(datos);
              if ("error" in r) return r.error;
              router.refresh();
            }
          : undefined
      }
    />
  );
}
