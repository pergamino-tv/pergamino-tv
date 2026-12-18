"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { editarFotoPlanilla } from "@/app/(app)/planillas/acciones";
import { Crop, ImageOff, Maximize2, RotateCw, X, ZoomIn, ZoomOut } from "lucide-react";
import { EditorFoto } from "@/components/editor-foto";
import { achicarFoto } from "@/lib/imagen-cliente";

/**
 * Foto de la planilla al lado del formulario. Tocándola se abre en grande,
 * con zoom y para girarla (las fotos de celular a veces quedan acostadas).
 * Con `alEditar`, también se puede recortar y girar la foto de verdad.
 */
export function VisorFoto({
  fotos,
  className = "",
  alEditar,
}: {
  fotos: string[];
  className?: string;
  /** Guarda la foto editada en lugar de la que se ve; devuelve un texto si falló. */
  alEditar?: (indice: number, archivo: File) => Promise<string | null | void>;
}) {
  const [actual, setActual] = useState(0);
  const [abierta, setAbierta] = useState(false);
  const [editando, setEditando] = useState(false);
  const [giro, setGiro] = useState(0);
  const [zoom, setZoom] = useState(1);
  const url = fotos[Math.min(actual, fotos.length - 1)];

  if (!url) {
    return (
      <div className={`grid place-items-center rounded-3xl bg-white p-10 text-center text-sm text-zinc-500 ${className}`}>
        <div>
          <ImageOff className="mx-auto mb-2 size-8 text-zinc-300" aria-hidden />
          Sin foto
        </div>
      </div>
    );
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => setAbierta(true)}
        className="group relative block w-full overflow-hidden rounded-3xl bg-zinc-900"
        aria-label="Ver la foto en grande"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt="Foto de la planilla"
          className="mx-auto max-h-[45vh] w-auto object-contain transition lg:max-h-[calc(100vh-180px)]"
          style={{ transform: `rotate(${giro}deg)` }}
        />
        <span className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-xs font-semibold text-white">
          <Maximize2 className="size-3.5" aria-hidden />
          Ampliar
        </span>
      </button>
      <div className="mt-2 flex items-center gap-2">
        {fotos.length > 1 &&
          fotos.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setActual(i)}
              className={`h-8 rounded-full px-3 text-xs font-semibold ${i === actual ? "bg-zinc-900 text-white" : "bg-white text-zinc-700 ring-1 ring-zinc-200"}`}
            >
              Foto {i + 1}
            </button>
          ))}
        <button
          type="button"
          onClick={() => setGiro((g) => (g + 90) % 360)}
          className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-3 text-xs font-semibold text-zinc-700 ring-1 ring-zinc-200"
        >
          <RotateCw className="size-3.5" aria-hidden />
          Girar
        </button>
        {alEditar && (
          <button
            type="button"
            onClick={() => setEditando(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-zinc-900 px-3 text-xs font-semibold text-white"
          >
            <Crop className="size-3.5" aria-hidden />
            Editar foto
          </button>
        )}
      </div>

      {editando && alEditar && (
        <EditorFoto
          fuente={url}
          titulo="Editar la foto de la planilla"
          boton="Guardar"
          alCancelar={() => setEditando(false)}
          alListo={async (archivo) => {
            const problema = await alEditar(Math.min(actual, fotos.length - 1), archivo);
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
              <button type="button" onClick={() => setZoom((z) => Math.max(1, z - 0.5))} className="grid size-10 place-items-center rounded-full bg-white/10" aria-label="Alejar">
                <ZoomOut className="size-5" />
              </button>
              <span className="w-12 text-center text-sm tabular-nums">{Math.round(zoom * 100)}%</span>
              <button type="button" onClick={() => setZoom((z) => Math.min(4, z + 0.5))} className="grid size-10 place-items-center rounded-full bg-white/10" aria-label="Acercar">
                <ZoomIn className="size-5" />
              </button>
              <button type="button" onClick={() => setGiro((g) => (g + 90) % 360)} className="grid size-10 place-items-center rounded-full bg-white/10" aria-label="Girar">
                <RotateCw className="size-5" />
              </button>
              <button type="button" onClick={() => setAbierta(false)} className="ml-auto grid size-10 place-items-center rounded-full bg-white/10" aria-label="Cerrar">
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
