"use client";

import { useRef, useState } from "react";
import { Camera, CircleAlert, CircleCheck, Crop, LoaderCircle, RefreshCw, X } from "lucide-react";
import { descartarFoto, leerFotosDocumento, subirDocumento } from "@/app/(app)/empleados/documentos";
import { EditorFoto } from "@/components/editor-foto";
import { Tarjeta } from "@/components/ui";
import {
  campoFoto,
  NOMBRE_DOCUMENTO,
  type CampoFoto,
  type FotosEmpleado,
  type LadoDocumento,
  type TipoDocumento,
} from "@/lib/documentos";
import type { DatosDocumento } from "@/lib/ia/leer-documento";
import { ACEPTA_FOTOS, achicarFoto } from "@/lib/imagen-cliente";
import { idAlAzar } from "@/lib/id";

type Foto = {
  ruta: string | null;
  /** Para mostrarla: enlace temporal o la foto local recién elegida. */
  vista: string | null;
  /** Subida en esta pantalla y todavía sin guardar. */
  nueva: boolean;
  subiendo: boolean;
  error: string | null;
};

type Lectura = { estado: "leyendo" | "ok" | "aviso"; texto: string } | null;

const LADOS: LadoDocumento[] = ["frente", "dorso"];

/**
 * Fotos del DNI y de la licencia. Al subir una, Claude la lee y completa los
 * campos del formulario (`alLeer` devuelve qué campos cambió).
 */
export function DocumentosEmpleado({
  carpeta: carpetaInicial,
  rutas,
  enlaces,
  alLeer,
}: {
  carpeta?: string;
  rutas?: Partial<FotosEmpleado>;
  enlaces?: Record<string, string>;
  alLeer: (tipo: TipoDocumento, datos: DatosDocumento) => string[];
}) {
  const carpeta = useRef<string | null>(carpetaInicial ?? null);
  const [fotos, setFotos] = useState<Record<CampoFoto, Foto>>(() => {
    const inicial = (campo: CampoFoto): Foto => {
      const ruta = rutas?.[campo] ?? null;
      return { ruta, vista: ruta ? (enlaces?.[ruta] ?? null) : null, nueva: false, subiendo: false, error: null };
    };
    return {
      dni_frente: inicial("dni_frente"),
      dni_dorso: inicial("dni_dorso"),
      licencia_frente: inicial("licencia_frente"),
      licencia_dorso: inicial("licencia_dorso"),
    };
  });
  // Copia al día para leer el estado dentro de las funciones asíncronas.
  const actuales = useRef(fotos);
  const [lecturas, setLecturas] = useState<Record<TipoDocumento, Lectura>>({ dni: null, licencia: null });
  const [editando, setEditando] = useState<{ tipo: TipoDocumento; lado: LadoDocumento } | null>(null);

  const cambiar = (campo: CampoFoto, parche: Partial<Foto>) => {
    actuales.current = { ...actuales.current, [campo]: { ...actuales.current[campo], ...parche } };
    setFotos(actuales.current);
  };

  async function leer(tipo: TipoDocumento) {
    const rutasTipo = LADOS.flatMap((lado) => {
      const ruta = actuales.current[campoFoto(tipo, lado)].ruta;
      return ruta ? [{ lado, ruta }] : [];
    });
    if (rutasTipo.length === 0) return;
    setLecturas((l) => ({ ...l, [tipo]: { estado: "leyendo", texto: `Leyendo ${tipo === "dni" ? "el DNI" : "la licencia"}…` } }));
    try {
      const r = await leerFotosDocumento(tipo, rutasTipo);
      if ("aviso" in r) {
        setLecturas((l) => ({ ...l, [tipo]: { estado: "aviso", texto: r.aviso } }));
        return;
      }
      const cambios = alLeer(tipo, r.datos);
      const texto = cambios.length
        ? `Completamos ${unir(cambios)} desde la foto. Revisalos antes de guardar.`
        : "Leímos la foto: los datos coinciden con los del formulario.";
      setLecturas((l) => ({ ...l, [tipo]: { estado: "ok", texto } }));
    } catch {
      setLecturas((l) => ({ ...l, [tipo]: { estado: "aviso", texto: "No se pudo leer la foto. Probá de nuevo." } }));
    }
  }

  /** `releer`: que la IA lea de nuevo los datos (al editar una foto, solo si antes no se pudo). */
  async function elegir(tipo: TipoDocumento, lado: LadoDocumento, archivo: File, releer = true) {
    const campo = campoFoto(tipo, lado);
    const anterior = actuales.current[campo];
    let vistaLocal: string | null = null;
    try {
      cambiar(campo, { subiendo: true, error: null });
      const jpeg = await achicarFoto(archivo);
      vistaLocal = URL.createObjectURL(jpeg);
      cambiar(campo, { vista: vistaLocal });

      carpeta.current ??= idAlAzar();
      const datos = new FormData();
      datos.set("tipo", tipo);
      datos.set("lado", lado);
      datos.set("carpeta", carpeta.current);
      datos.set("archivo", new File([jpeg], `${campo}.jpg`, { type: "image/jpeg" }));
      const r = await subirDocumento(datos);
      if ("error" in r) {
        URL.revokeObjectURL(vistaLocal);
        cambiar(campo, { vista: anterior.vista, subiendo: false, error: r.error });
        return;
      }
      if (anterior.nueva && anterior.ruta) void descartarFoto(anterior.ruta);
      cambiar(campo, { ruta: r.ruta, nueva: true, subiendo: false });
    } catch (e) {
      if (vistaLocal) URL.revokeObjectURL(vistaLocal);
      cambiar(campo, {
        vista: anterior.vista,
        subiendo: false,
        error: e instanceof Error && e.message.startsWith("No se pudo") ? e.message : "No se pudo subir la foto. Probá de nuevo.",
      });
      return;
    }
    if (releer) await leer(tipo);
  }

  function quitar(campo: CampoFoto) {
    const foto = actuales.current[campo];
    if (foto.nueva && foto.ruta) void descartarFoto(foto.ruta);
    cambiar(campo, { ruta: null, vista: null, nueva: false, error: null });
  }

  return (
    <Tarjeta className="space-y-5 p-5 lg:p-6">
      <div>
        <h2 className="text-lg font-bold tracking-tight">Documentos</h2>
        <p className="text-sm text-zinc-500">Sacale una foto al DNI y a la licencia y completamos los datos solos.</p>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
      {(["dni", "licencia"] as const).map((tipo) => (
        <div key={tipo}>
          <p className="mb-2 text-sm font-semibold text-zinc-500">{tipo === "dni" ? "DNI" : "Licencia de conducir"}</p>
          <div className="grid grid-cols-2 gap-3">
            {LADOS.map((lado) => {
              const campo = campoFoto(tipo, lado);
              return (
                <Ranura
                  key={campo}
                  campo={campo}
                  titulo={`${lado === "frente" ? "Frente" : "Dorso"} ${tipo === "dni" ? "del DNI" : "de la licencia"}`}
                  foto={fotos[campo]}
                  alElegir={(archivo) => void elegir(tipo, lado, archivo)}
                  alQuitar={() => quitar(campo)}
                  alEditar={() => setEditando({ tipo, lado })}
                />
              );
            })}
          </div>
          <EstadoLectura lectura={lecturas[tipo]} tipo={tipo} />
        </div>
      ))}
      </div>
      {editando && fotos[campoFoto(editando.tipo, editando.lado)].vista && (
        <EditorFoto
          fuente={fotos[campoFoto(editando.tipo, editando.lado)].vista!}
          titulo={`Recortar o girar ${editando.tipo === "dni" ? "el DNI" : "la licencia"} (${editando.lado})`}
          boton="Usar esta foto"
          alCancelar={() => setEditando(null)}
          alListo={(archivo) => {
            const { tipo, lado } = editando;
            setEditando(null);
            // Se vuelve a leer solo si la lectura anterior no salió bien.
            void elegir(tipo, lado, archivo, lecturas[tipo]?.estado !== "ok");
          }}
        />
      )}
    </Tarjeta>
  );
}

function unir(partes: string[]): string {
  return partes.length <= 1 ? partes.join("") : `${partes.slice(0, -1).join(", ")} y ${partes.at(-1)}`;
}

function EstadoLectura({ lectura, tipo }: { lectura: Lectura; tipo: TipoDocumento }) {
  if (!lectura) return null;
  const { estado, texto } = lectura;
  const Icono = estado === "leyendo" ? LoaderCircle : estado === "ok" ? CircleCheck : CircleAlert;
  const color = estado === "leyendo" ? "text-zinc-600" : estado === "ok" ? "text-emerald-700" : "text-amber-700";
  return (
    <p role="status" aria-label={`Lectura de ${NOMBRE_DOCUMENTO[tipo]}`} className={`mt-2 flex items-start gap-2 text-sm ${color}`}>
      <Icono className={`mt-0.5 size-4 shrink-0 ${estado === "leyendo" ? "animate-spin" : ""}`} aria-hidden />
      {texto}
    </p>
  );
}

function Ranura({
  campo,
  titulo,
  foto,
  alElegir,
  alQuitar,
  alEditar,
}: {
  campo: CampoFoto;
  titulo: string;
  foto: Foto;
  alElegir: (archivo: File) => void;
  alQuitar: () => void;
  alEditar: () => void;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  const abrir = () => entrada.current?.click();
  const tieneFoto = Boolean(foto.ruta || foto.vista);

  return (
    <div>
      {/* La ruta viaja con el formulario al guardar. */}
      <input type="hidden" name={campo} value={foto.ruta ?? ""} />
      <input
        ref={entrada}
        type="file"
        accept={ACEPTA_FOTOS}
        className="hidden"
        onChange={(e) => {
          const archivo = e.target.files?.[0];
          e.target.value = "";
          if (archivo) alElegir(archivo);
        }}
      />
      <div className="relative aspect-[1.586] overflow-hidden rounded-2xl bg-zinc-100 ring-1 ring-zinc-200">
        {tieneFoto && foto.vista ? (
          <a href={foto.vista} target="_blank" rel="noreferrer" aria-label={`Ver ${titulo}`} className="block size-full">
            {/* eslint-disable-next-line @next/next/no-img-element -- enlaces temporales de Supabase */}
            <img src={foto.vista} alt={titulo} className="size-full object-cover" />
          </a>
        ) : tieneFoto ? (
          <div className="grid size-full place-items-center text-xs text-zinc-500">Foto guardada</div>
        ) : (
          <button
            type="button"
            onClick={abrir}
            className="flex size-full flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-zinc-300 text-zinc-500 transition hover:border-zinc-400 hover:text-zinc-700"
          >
            <Camera className="size-6" aria-hidden />
            <span className="px-2 text-center text-xs font-semibold">{titulo}</span>
          </button>
        )}

        {foto.subiendo && (
          <div className="absolute inset-0 grid place-items-center bg-white/70 text-sm font-semibold text-zinc-700">
            <span className="flex items-center gap-2">
              <LoaderCircle className="size-4 animate-spin" aria-hidden /> Subiendo…
            </span>
          </div>
        )}

        {tieneFoto && !foto.subiendo && (
          <div className="absolute right-2 bottom-2 flex gap-1.5">
            {foto.vista && (
              <button
                type="button"
                onClick={alEditar}
                aria-label={`Recortar o girar ${titulo}`}
                title="Recortar o girar"
                className="grid size-9 place-items-center rounded-full bg-white/95 text-zinc-800 shadow ring-1 ring-zinc-200"
              >
                <Crop className="size-4" aria-hidden />
              </button>
            )}
            <button
              type="button"
              onClick={abrir}
              aria-label={`Cambiar ${titulo}`}
              className="grid size-9 place-items-center rounded-full bg-white/95 text-zinc-800 shadow ring-1 ring-zinc-200"
            >
              <RefreshCw className="size-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={alQuitar}
              aria-label={`Quitar ${titulo}`}
              className="grid size-9 place-items-center rounded-full bg-white/95 text-marca-600 shadow ring-1 ring-zinc-200"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
        )}
      </div>
      {foto.error && <p className="mt-1.5 text-xs text-marca-700">{foto.error}</p>}
    </div>
  );
}
