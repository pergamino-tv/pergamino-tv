"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, Crop, Hash, ImagePlus, LoaderCircle, Star, Trash2, X } from "lucide-react";
import {
  borrarFotoProducto,
  hacerFotoPrincipal,
  marcarFotoDeSerie,
  reemplazarFotoProducto,
  subirFotoProducto,
} from "@/app/(app)/productos/acciones";
import { EditorFoto } from "@/components/editor-foto";
import { IconoCategoria } from "@/components/icono-categoria";
import { ACEPTA_FOTOS, fotoConMiniatura } from "@/lib/imagen-cliente";
import type { FotoProducto } from "@/lib/tipos";
import { idAlAzar } from "@/lib/id";

/* eslint-disable @next/next/no-img-element -- fotos privadas con enlaces temporales de Supabase */

// ---------------------------------------------------------------------------
// Subida
// ---------------------------------------------------------------------------

/** Foto ya achicada en el navegador, lista para subir. */
export type FotoLista = { clave: string; foto: Blob; miniatura: Blob; vista: string; serie: boolean };

export async function subirFoto(productoId: string, f: Pick<FotoLista, "foto" | "miniatura" | "serie">) {
  const datos = new FormData();
  datos.set("producto_id", productoId);
  datos.set("foto", new File([f.foto], "foto.jpg", { type: "image/jpeg" }));
  datos.set("miniatura", new File([f.miniatura], "miniatura.jpg", { type: "image/jpeg" }));
  if (f.serie) datos.set("serie", "1");
  return subirFotoProducto(datos);
}

/** Botón que abre la cámara o la galería (en el celular) o el explorador de archivos (en la compu). */
function BotonElegir({
  alElegir,
  texto,
  deshabilitado,
}: {
  alElegir: (archivos: File[]) => void;
  texto: string;
  deshabilitado?: boolean;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        disabled={deshabilitado}
        onClick={() => entrada.current?.click()}
        className="flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-zinc-300 text-sm font-semibold text-zinc-600 transition hover:border-zinc-400 hover:bg-zinc-50 disabled:opacity-60"
      >
        <ImagePlus className="size-7 text-zinc-400" strokeWidth={1.8} aria-hidden />
        {texto}
      </button>
      <input
        ref={entrada}
        type="file"
        accept={ACEPTA_FOTOS}
        multiple
        hidden
        onChange={(ev) => {
          const archivos = [...(ev.target.files ?? [])];
          ev.target.value = "";
          if (archivos.length) alElegir(archivos);
        }}
      />
    </>
  );
}

/** Achica las fotos elegidas de a una (las de iPhone tardan un poco más). */
async function preparar(
  archivos: File[],
  alListar: (f: FotoLista) => void | Promise<void>,
  alFallar: (mensaje: string) => void,
) {
  for (const archivo of archivos) {
    let lista: FotoLista;
    try {
      const { foto, miniatura } = await fotoConMiniatura(archivo);
      lista = { clave: idAlAzar(), foto, miniatura, vista: URL.createObjectURL(miniatura), serie: false };
    } catch (e) {
      alFallar(e instanceof Error ? e.message : "No se pudo abrir una de las fotos.");
      continue;
    }
    await alListar(lista);
  }
}

function Cargando({ texto }: { texto: string }) {
  return (
    <div className="flex aspect-square flex-col items-center justify-center gap-2 rounded-2xl bg-zinc-100 text-xs text-zinc-500">
      <LoaderCircle className="size-6 animate-spin" aria-hidden />
      {texto}
    </div>
  );
}

function Aviso({ children }: { children: React.ReactNode }) {
  return <p role="alert" className="rounded-2xl bg-marca-50 px-4 py-3 text-sm text-marca-700">{children}</p>;
}

// ---------------------------------------------------------------------------
// Alta: fotos elegidas que se suben después de crear el equipo
// ---------------------------------------------------------------------------

export function FotosPendientes({
  fotos,
  setFotos,
  alProcesar,
}: {
  fotos: FotoLista[];
  setFotos: React.Dispatch<React.SetStateAction<FotoLista[]>>;
  /** Cuántas se están achicando todavía (para no guardar a medias). */
  alProcesar: (cantidad: number) => void;
}) {
  const [procesando, setProcesando] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [editando, setEditando] = useState<FotoLista | null>(null);

  useEffect(() => alProcesar(procesando), [procesando, alProcesar]);

  async function elegir(archivos: File[]) {
    setError(null);
    setProcesando((n) => n + archivos.length);
    await preparar(
      archivos,
      (f) => {
        setFotos((previas) => [...previas, f]);
        setProcesando((n) => n - 1);
      },
      (mensaje) => {
        setError(mensaje);
        setProcesando((n) => n - 1);
      },
    );
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
        {fotos.map((f, i) => (
          <figure key={f.clave} className="relative">
            <img src={f.vista} alt={`Foto ${i + 1}`} className="aspect-square w-full rounded-2xl object-cover" />
            {i === 0 && <Etiqueta className="top-2 left-2">Principal</Etiqueta>}
            <button
              type="button"
              aria-label="Quitar foto"
              onClick={() => {
                URL.revokeObjectURL(f.vista);
                setFotos((previas) => previas.filter((x) => x.clave !== f.clave));
              }}
              className="absolute top-1.5 right-1.5 grid size-8 place-items-center rounded-full bg-zinc-900/70 text-white"
            >
              <X className="size-4" aria-hidden />
            </button>
            <button
              type="button"
              aria-label="Recortar o girar la foto"
              title="Recortar o girar"
              onClick={() => setEditando(f)}
              className="absolute top-1.5 right-11 grid size-8 place-items-center rounded-full bg-zinc-900/70 text-white"
            >
              <Crop className="size-4" aria-hidden />
            </button>
            <label className="mt-1.5 flex items-center gap-1.5 text-xs text-zinc-600">
              <input
                type="checkbox"
                checked={f.serie}
                onChange={(ev) => {
                  const valor = ev.target.checked;
                  setFotos((previas) => previas.map((x) => ({ ...x, serie: x.clave === f.clave ? valor : valor ? false : x.serie })));
                }}
                className="size-4 accent-marca-600"
              />
              Muestra el N° de serie
            </label>
          </figure>
        ))}
        {Array.from({ length: procesando }, (_, i) => (
          <Cargando key={`p${i}`} texto="Preparando…" />
        ))}
        <BotonElegir alElegir={elegir} texto={fotos.length ? "Agregar más" : "Agregar fotos"} />
      </div>
      {error && <Aviso>{error}</Aviso>}
      {editando && (
        <EditorFoto
          fuente={editando.foto}
          titulo="Recortar o girar la foto"
          alCancelar={() => setEditando(null)}
          alListo={async (archivo) => {
            const { foto, miniatura } = await fotoConMiniatura(archivo);
            const vista = URL.createObjectURL(miniatura);
            URL.revokeObjectURL(editando.vista);
            setFotos((previas) => previas.map((x) => (x.clave === editando.clave ? { ...x, foto, miniatura, vista } : x)));
            setEditando(null);
          }}
        />
      )}
    </div>
  );
}

function Etiqueta({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <span className={`absolute inline-flex items-center gap-1 rounded-full bg-zinc-900/75 px-2 py-0.5 text-[11px] font-semibold text-white ${className}`}>
      {children}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Edición: fotos ya guardadas (agregar, borrar, principal, N° de serie)
// ---------------------------------------------------------------------------

export function AdministrarFotos({ productoId, fotos }: { productoId: string; fotos: FotoProducto[] }) {
  const router = useRouter();
  const [subiendo, setSubiendo] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [ocupada, setOcupada] = useState<string | null>(null);
  const [editando, setEditando] = useState<FotoProducto | null>(null);
  const [, iniciar] = useTransition();

  async function elegir(archivos: File[]) {
    setError(null);
    setSubiendo((n) => n + archivos.length);
    let fallas = 0;
    await preparar(
      archivos,
      async (f) => {
        const r = await subirFoto(productoId, f);
        URL.revokeObjectURL(f.vista);
        if ("error" in r) {
          fallas++;
          setError(r.error);
        }
        setSubiendo((n) => n - 1);
      },
      (mensaje) => {
        fallas++;
        setError(mensaje);
        setSubiendo((n) => n - 1);
      },
    );
    if (fallas < archivos.length) router.refresh();
  }

  function accion(fotoId: string, hacer: () => Promise<{ ok: true } | { error: string }>) {
    setError(null);
    setOcupada(fotoId);
    iniciar(async () => {
      const r = await hacer();
      if ("error" in r) setError(r.error);
      setOcupada(null);
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {fotos.map((f, i) => (
          <figure key={f.id} className={ocupada === f.id ? "opacity-50" : ""}>
            <a href={f.url ?? undefined} target="_blank" rel="noreferrer" className="relative block">
              {f.miniatura ? (
                <img src={f.miniatura} alt={`Foto ${i + 1}`} className="aspect-square w-full rounded-2xl bg-zinc-100 object-cover" />
              ) : (
                <div className="aspect-square rounded-2xl bg-zinc-100" />
              )}
              {i === 0 && <Etiqueta className="top-2 left-2">Principal</Etiqueta>}
              {f.es_numero_serie && <Etiqueta className="bottom-2 left-2">N° de serie</Etiqueta>}
            </a>
            <div className="mt-1.5 flex gap-1.5">
              {i > 0 && (
                <BotonFoto
                  titulo="Hacer principal"
                  onClick={() => accion(f.id, () => hacerFotoPrincipal(f.id))}
                  icono={<Star className="size-4" aria-hidden />}
                />
              )}
              <BotonFoto
                titulo={f.es_numero_serie ? "Ya no es la del N° de serie" : "Marcar como la del N° de serie"}
                activo={f.es_numero_serie}
                onClick={() => accion(f.id, () => marcarFotoDeSerie(f.id, !f.es_numero_serie))}
                icono={<Hash className="size-4" aria-hidden />}
              />
              {f.url && (
                <BotonFoto titulo="Recortar o girar la foto" onClick={() => setEditando(f)} icono={<Crop className="size-4" aria-hidden />} />
              )}
              <BotonFoto
                titulo="Borrar foto"
                peligro
                onClick={() => {
                  if (confirm("¿Borrar esta foto?")) accion(f.id, () => borrarFotoProducto(f.id));
                }}
                icono={<Trash2 className="size-4" aria-hidden />}
              />
            </div>
          </figure>
        ))}
        {Array.from({ length: subiendo }, (_, i) => (
          <Cargando key={`s${i}`} texto="Subiendo…" />
        ))}
        <BotonElegir alElegir={elegir} texto="Agregar fotos" />
      </div>
      {error && <Aviso>{error}</Aviso>}
      {editando?.url && (
        <EditorFoto
          fuente={editando.url}
          titulo="Recortar o girar la foto"
          boton="Guardar"
          alCancelar={() => setEditando(null)}
          alListo={async (archivo) => {
            const { foto, miniatura } = await fotoConMiniatura(archivo);
            const datos = new FormData();
            datos.set("foto_id", editando.id);
            datos.set("foto", new File([foto], "foto.jpg", { type: "image/jpeg" }));
            datos.set("miniatura", new File([miniatura], "miniatura.jpg", { type: "image/jpeg" }));
            const r = await reemplazarFotoProducto(datos);
            if ("error" in r) return r.error;
            setEditando(null);
            router.refresh();
          }}
        />
      )}
      <p className="text-xs text-zinc-500">
        La principal es la que se ve en las listas. Marcá con <Hash className="inline size-3" aria-label="#" /> la foto donde se lee el N° de serie.
      </p>
    </div>
  );
}

function BotonFoto({
  titulo,
  icono,
  onClick,
  activo = false,
  peligro = false,
}: {
  titulo: string;
  icono: React.ReactNode;
  onClick: () => void;
  activo?: boolean;
  peligro?: boolean;
}) {
  return (
    <button
      type="button"
      title={titulo}
      aria-label={titulo}
      aria-pressed={activo || undefined}
      onClick={onClick}
      className={`grid h-9 flex-1 place-items-center rounded-xl ring-1 transition ${
        activo
          ? "bg-zinc-900 text-white ring-zinc-900"
          : peligro
            ? "bg-white text-marca-600 ring-zinc-200 hover:bg-marca-50"
            : "bg-white text-zinc-700 ring-zinc-200 hover:bg-zinc-50"
      }`}
    >
      {icono}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Ficha: galería para mirar
// ---------------------------------------------------------------------------

export function GaleriaFotos({
  fotos,
  prefijo,
  agregar,
}: {
  fotos: FotoProducto[];
  prefijo: string;
  /** Enlace para cargar fotos (solo administradores). */
  agregar?: string;
}) {
  const [elegida, setElegida] = useState(0);
  const foto = fotos[Math.min(elegida, fotos.length - 1)];

  if (!foto) {
    return (
      <div className="grid aspect-[16/9] place-items-center rounded-3xl bg-zinc-200/80 text-zinc-500 sm:aspect-[2/1]">
        <div className="flex flex-col items-center gap-2 text-sm">
          <IconoCategoria prefijo={prefijo} className="size-9 text-zinc-400" strokeWidth={1.6} aria-hidden />
          Sin fotos todavía
          {agregar && (
            <Link href={agregar} className="mt-1 inline-flex items-center gap-1.5 font-semibold text-marca-600 hover:text-marca-700">
              <Camera className="size-4" aria-hidden />
              Agregar fotos
            </Link>
          )}
        </div>
      </div>
    );
  }

  return (
    <div>
      <a
        href={foto.url ?? undefined}
        target="_blank"
        rel="noreferrer"
        className="relative block overflow-hidden rounded-3xl bg-zinc-900"
        title="Abrir en tamaño completo"
      >
        <img
          src={foto.url ?? foto.miniatura ?? undefined}
          alt="Foto del equipo"
          className="aspect-[4/3] w-full object-contain sm:aspect-[16/10]"
        />
        {foto.es_numero_serie && <Etiqueta className="bottom-3 left-3">Foto del N° de serie</Etiqueta>}
      </a>
      {fotos.length > 1 && (
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {fotos.map((f, i) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setElegida(i)}
              aria-label={`Ver foto ${i + 1}`}
              aria-current={i === elegida || undefined}
              className={`size-16 shrink-0 overflow-hidden rounded-xl ring-2 transition sm:size-20 ${
                i === elegida ? "ring-zinc-900" : "ring-transparent opacity-75 hover:opacity-100"
              }`}
            >
              {f.miniatura && <img src={f.miniatura} alt="" className="size-full object-cover" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
