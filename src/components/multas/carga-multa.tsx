"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, CheckCircle2, ChevronLeft, Crop, FileText, FileUp, Files, Loader2, RotateCcw, TriangleAlert, X } from "lucide-react";
import { descartarArchivoMulta, subirArchivoMulta } from "@/app/(app)/multas/acciones";
import type { RespuestaLecturaMulta } from "@/app/api/multas/leer/route";
import { EditorFoto } from "@/components/editor-foto";
import { EtiquetaJurisdiccion } from "@/components/multas/etiqueta-jurisdiccion";
import { FormularioMulta, type Adjunto, formDesdeLecturaMulta } from "@/components/multas/formulario-multa";
import { clasesBoton, Tarjeta } from "@/components/ui";
import { formatearFechaSola, formatearPesos } from "@/lib/formato";
import type { LecturaMulta } from "@/lib/ia/leer-multa";
import { idAlAzar } from "@/lib/id";
import { ACEPTA_FOTOS_Y_PDF, achicarFoto, esPdf } from "@/lib/imagen-cliente";
import { MAX_ARCHIVOS_POR_MULTA, normalizarActa } from "@/lib/multas";
import { buscarMovil } from "@/lib/planillas";

type Movil = { id: string; codigo: string; patente: string | null; dominio: string | null };
type Empleado = { id: string; nombre: string; activo: boolean };

type Estado = "preparando" | "subiendo" | "leyendo" | "lista" | "error" | "guardada";

/** Una multa de la carga: uno o varios archivos (frente y dorso) que la IA lee juntos. */
type Item = {
  clave: string;
  nombre: string;
  archivos: File[];
  vistas: { url: string; pdf: boolean }[];
  estado: Estado;
  rutas?: string[];
  lectura?: LecturaMulta | null;
  aviso?: string | null;
  error?: string;
  guardada?: string;
};

const LECTURAS_A_LA_VEZ = 3;

const TEXTO_ESTADO: Record<Estado, string> = {
  preparando: "Preparando…",
  subiendo: "Subiendo…",
  leyendo: "La IA la está leyendo…",
  lista: "Lista para revisar",
  error: "No se pudo subir",
  guardada: "Guardada",
};

/** El número de acta sin espacios, puntos ni guiones, para comparar. */
const claveActa = (n: string | null | undefined) => (normalizarActa(n) ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "") || null;

async function pedirLectura(rutas: string[]): Promise<{ lectura: LecturaMulta | null; aviso: string | null }> {
  try {
    const r = await fetch("/api/multas/leer", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ rutas }) });
    const datos = (await r.json()) as RespuestaLecturaMulta;
    return "lectura" in datos ? { lectura: datos.lectura, aviso: null } : { lectura: null, aviso: datos.aviso };
  } catch {
    return { lectura: null, aviso: "No se pudo leer la multa (¿se cortó internet o venció la sesión?). Completá los datos a mano." };
  }
}

/**
 * Subir una o muchas multas (fotos o PDF): la IA las lee de a varias a la vez
 * y después se revisa y corrige cada una antes de guardarla.
 */
export function CargaMulta({
  moviles,
  empleados,
  hoy,
  actasCargadas,
}: {
  moviles: Movil[];
  empleados: Empleado[];
  hoy: string;
  /** Números de acta que ya están en el sistema (para avisar si se repite). */
  actasCargadas: string[];
}) {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [activa, setActiva] = useState<string | null>(null);
  const [editando, setEditando] = useState<{ clave: string; indice: number } | null>(null);
  const cola = useRef<Promise<void>>(Promise.resolve());
  const leyendo = useRef(0);
  const esperando = useRef<(() => void)[]>([]);
  const yaCargadas = new Set(actasCargadas.map(claveActa).filter(Boolean));

  // Las vistas previas (blob:) no se liberan al salir de la página: Next la deja escondida, con las multas sin
  // guardar, y al volver tienen que seguir viéndose. Se liberan al quitar cada multa (el resto, al cerrar la pestaña).

  const actualizar = (clave: string, cambio: Partial<Item>) => setItems((lista) => lista.map((i) => (i.clave === clave ? { ...i, ...cambio } : i)));

  async function leerConTurno(clave: string, rutas: string[]) {
    if (leyendo.current >= LECTURAS_A_LA_VEZ) await new Promise<void>((r) => esperando.current.push(r));
    leyendo.current++;
    try {
      actualizar(clave, { estado: "leyendo" });
      const { lectura, aviso } = await pedirLectura(rutas);
      actualizar(clave, { estado: "lista", lectura, aviso });
    } finally {
      leyendo.current--;
      esperando.current.shift()?.();
    }
  }

  /** Achica y sube los archivos de una multa (de a uno, en orden); la lectura sigue en paralelo. */
  function procesar(item: Item) {
    cola.current = cola.current.then(async () => {
      try {
        actualizar(item.clave, { estado: "preparando", error: undefined });
        const rutas: string[] = [];
        const listas: Item["vistas"] = [];
        for (const archivo of item.archivos) {
          const pdf = esPdf(archivo);
          const contenido = pdf ? archivo : await achicarFoto(archivo, 2000, 0.85);
          if (contenido.size > 4 * 1024 * 1024) return actualizar(item.clave, { estado: "error", error: "El PDF es demasiado pesado (máximo 4 MB)." });
          actualizar(item.clave, { estado: "subiendo" });
          const datos = new FormData();
          datos.set("archivo", new File([contenido], pdf ? "multa.pdf" : "multa.jpg", { type: pdf ? "application/pdf" : "image/jpeg" }));
          const r = await subirArchivoMulta(datos);
          if ("error" in r) return actualizar(item.clave, { estado: "error", error: r.error });
          rutas.push(r.ruta);
          // El PDF se copia a memoria: si después se mueve o se borra de la compu, se sigue viendo.
          // La vista previa sale del JPEG ya convertido (las fotos HEIC del iPhone no se ven en todos los navegadores).
          const url = URL.createObjectURL(pdf ? new Blob([await archivo.arrayBuffer()], { type: "application/pdf" }) : contenido);
          listas.push({ url, pdf });
        }
        item.vistas.forEach((v) => URL.revokeObjectURL(v.url));
        actualizar(item.clave, { rutas, vistas: listas, estado: "leyendo" });
        void leerConTurno(item.clave, rutas);
      } catch (e) {
        actualizar(item.clave, { estado: "error", error: e instanceof Error ? e.message : "No se pudo procesar el archivo." });
      }
    });
  }

  function nuevoItem(archivos: File[]): Item {
    const vistasItem = archivos.map((a) => {
      const url = URL.createObjectURL(a);
      return { url, pdf: esPdf(a) };
    });
    return { clave: idAlAzar(), nombre: archivos.map((a) => a.name).join(", "), archivos, vistas: vistasItem, estado: "preparando" };
  }

  /** `juntas`: todos los archivos son de la misma multa (frente y dorso). Si no, uno por multa. */
  function agregar(lista: FileList | null, juntas = false) {
    if (!lista?.length) return;
    const archivos = [...lista];
    const nuevos = juntas ? [nuevoItem(archivos.slice(0, MAX_ARCHIVOS_POR_MULTA))] : archivos.map((a) => nuevoItem([a]));
    setItems((actual) => [...actual, ...nuevos]);
    nuevos.forEach(procesar);
  }

  function quitar(clave: string) {
    const item = items.find((i) => i.clave === clave);
    item?.vistas.forEach((v) => URL.revokeObjectURL(v.url));
    // Los archivos ya subidos no quedan en ninguna multa: se borran.
    if (item && item.estado !== "guardada") item.rutas?.forEach((r) => void descartarArchivoMulta(r));
    setItems((lista) => lista.filter((i) => i.clave !== clave));
    if (activa === clave) setActiva(null);
  }

  /** Foto editada desde la lista: reemplaza a la original y la multa se vuelve a subir y a leer. */
  function cambiarFoto(item: Item, indice: number, archivo: File) {
    const archivos = item.archivos.map((a, i) => (i === indice ? archivo : a));
    const url = URL.createObjectURL(archivo);
    const nuevo: Item = { ...item, archivos, vistas: item.vistas.map((v, i) => (i === indice ? { url, pdf: false } : v)), rutas: undefined, lectura: undefined, aviso: null, estado: "preparando" };
    item.rutas?.forEach((r) => void descartarArchivoMulta(r));
    setItems((lista) => lista.map((i) => (i.clave === item.clave ? nuevo : i)));
    procesar(nuevo);
  }

  /** Foto agregada o editada mientras se revisa: queda en la multa aunque se vuelva a la lista antes de guardar. */
  function cambiarArchivo(clave: string, adjunto: Adjunto & { url: string }, archivo: File, reemplaza?: string) {
    const vista = { url: adjunto.url, pdf: adjunto.pdf };
    setItems((lista) =>
      lista.map((i) => {
        if (i.clave !== clave || !i.rutas) return i;
        const n = reemplaza ? i.rutas.indexOf(reemplaza) : i.rutas.length;
        if (n < 0) return i;
        const poner = <T,>(arreglo: T[], valor: T) => [...arreglo.slice(0, n), valor, ...arreglo.slice(n + 1)];
        return { ...i, archivos: poner(i.archivos, archivo), vistas: poner(i.vistas, vista), rutas: poner(i.rutas, adjunto.ruta) };
      }),
    );
  }

  function quitarArchivo(clave: string, ruta: string) {
    setItems((lista) =>
      lista.map((i) => {
        const n = i.clave === clave && i.rutas ? i.rutas.indexOf(ruta) : -1;
        if (n < 0) return i;
        const sin = <T,>(arreglo: T[]) => arreglo.filter((_, k) => k !== n);
        return { ...i, archivos: sin(i.archivos), vistas: sin(i.vistas), rutas: sin(i.rutas!) };
      }),
    );
  }

  function alGuardar(clave: string, id: string) {
    actualizar(clave, { estado: "guardada", guardada: id });
    router.refresh();
    const siguiente = items.find((i) => i.clave !== clave && i.estado === "lista");
    setActiva(siguiente?.clave ?? null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Avisos de repetidas: ya cargadas en el sistema o dos veces en esta carga.
  const cuantasPorActa = new Map<string, number>();
  for (const i of items) {
    const c = claveActa(i.lectura?.numero_acta);
    if (c && i.estado !== "guardada") cuantasPorActa.set(c, (cuantasPorActa.get(c) ?? 0) + 1);
  }
  const repetida = (i: Item): string | null => {
    const c = claveActa(i.lectura?.numero_acta);
    if (!c || i.estado === "guardada") return null;
    if (yaCargadas.has(c)) return "Ya está cargada";
    if ((cuantasPorActa.get(c) ?? 0) > 1) return "Repetida en esta carga";
    return null;
  };

  const item = items.find((i) => i.clave === activa);
  if (item && item.rutas) {
    const { form, dudosos } = formDesdeLecturaMulta(item.lectura ?? null, moviles);
    const posicion = items.indexOf(item) + 1;
    const aviso = [repetida(item) && `Ojo: ${repetida(item)!.toLowerCase()} (acta ${item.lectura?.numero_acta}).`, item.aviso].filter(Boolean).join(" ") || null;
    return (
      <div>
        <div className="mb-4 flex items-center justify-between gap-3">
          <button type="button" onClick={() => setActiva(null)} className="-ml-1 inline-flex items-center gap-1 text-[15px] font-semibold text-zinc-700 hover:text-zinc-900">
            <ChevronLeft className="size-5" aria-hidden />
            Todas las multas
          </button>
          {items.length > 1 && (
            <span className="text-sm text-zinc-500">
              Multa {posicion} de {items.length}
            </span>
          )}
        </div>
        <FormularioMulta
          key={item.clave}
          inicial={form}
          dudosos={dudosos}
          lectura={item.lectura}
          aviso={aviso}
          moviles={moviles}
          empleados={empleados}
          hoy={hoy}
          adjuntos={item.vistas.map((v, i) => ({ ...v, ruta: item.rutas![i], nueva: true }))}
          alGuardar={(id) => alGuardar(item.clave, id)}
          alDescartar={() => quitar(item.clave)}
          alCambiarArchivo={(adjunto, archivo, reemplaza) => cambiarArchivo(item.clave, adjunto, archivo, reemplaza)}
          alQuitarArchivo={(ruta) => quitarArchivo(item.clave, ruta)}
        />
      </div>
    );
  }

  const pendientes = items.filter((i) => i.estado === "lista").length;
  const guardadas = items.filter((i) => i.estado === "guardada").length;
  const enProceso = items.filter((i) => i.estado === "preparando" || i.estado === "subiendo" || i.estado === "leyendo").length;
  const primera = items.find((i) => i.estado === "lista");

  return (
    <div className="space-y-5">
      <Tarjeta className="p-5 lg:p-6">
        <p className="text-sm text-zinc-600">
          Elegí todas las multas juntas: fotos o PDF, <b>uno por multa</b>. La IA las lee, busca en las planillas quién manejaba y después revisás y corregís cada
          una antes de guardarla: <b>no se guarda nada sin tu confirmación</b>.
        </p>
        <div className="mt-4 flex flex-wrap gap-2.5">
          <label className={`${clasesBoton("negro")} cursor-pointer`}>
            <FileUp className="size-[18px]" aria-hidden />
            Elegir multas
            <input
              type="file"
              accept={ACEPTA_FOTOS_Y_PDF}
              multiple
              className="sr-only"
              onChange={(e) => {
                agregar(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          <label className={`${clasesBoton("blanco")} cursor-pointer`}>
            <Camera className="size-[18px]" aria-hidden />
            Sacar foto
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              onChange={(e) => {
                agregar(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          <label className={`${clasesBoton("blanco")} cursor-pointer`}>
            <Files className="size-[18px]" aria-hidden />
            Una multa con varias fotos
            <input
              type="file"
              accept={ACEPTA_FOTOS_Y_PDF}
              multiple
              className="sr-only"
              onChange={(e) => {
                agregar(e.target.files, true);
                e.target.value = "";
              }}
            />
          </label>
        </div>
        <p className="mt-2 text-xs text-zinc-500">&ldquo;Una multa con varias fotos&rdquo;: para el frente y el dorso de la misma multa (hasta {MAX_ARCHIVOS_POR_MULTA}).</p>
      </Tarjeta>

      {items.length > 0 && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-zinc-500">
              {items.length} {items.length === 1 ? "multa" : "multas"}
              {enProceso > 0 && ` · ${enProceso} leyéndose`}
              {pendientes > 0 && ` · ${pendientes} para revisar`}
              {guardadas > 0 && ` · ${guardadas} ${guardadas === 1 ? "guardada" : "guardadas"}`}
            </p>
            {primera && (
              <button type="button" onClick={() => setActiva(primera.clave)} className={`${clasesBoton("negro")} h-10 px-4 text-sm`}>
                Revisar {pendientes === 1 ? "la que falta" : `las ${pendientes} que faltan`}
              </button>
            )}
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((i) => (
              <li key={i.clave}>
                <TarjetaMulta
                  item={i}
                  moviles={moviles}
                  repetida={repetida(i)}
                  alRevisar={() => setActiva(i.clave)}
                  alQuitar={() => quitar(i.clave)}
                  alReintentar={() => procesar(i)}
                  alEditar={() => {
                    const indice = i.archivos.findIndex((a) => !esPdf(a));
                    if (indice >= 0) setEditando({ clave: i.clave, indice });
                  }}
                />
              </li>
            ))}
          </ul>
        </>
      )}
      {editando && (() => {
        const enEdicion = items.find((x) => x.clave === editando.clave);
        const original = enEdicion?.archivos[editando.indice];
        if (!enEdicion || !original) return null;
        return (
          <EditorFoto
            fuente={original}
            titulo="Recortar o girar la multa"
            boton="Usar esta foto"
            alCancelar={() => setEditando(null)}
            alListo={(archivo) => {
              setEditando(null);
              cambiarFoto(enEdicion, editando.indice, archivo);
            }}
          />
        );
      })()}
    </div>
  );
}

function TarjetaMulta({
  item,
  moviles,
  repetida,
  alRevisar,
  alQuitar,
  alReintentar,
  alEditar,
}: {
  item: Item;
  moviles: Movil[];
  repetida: string | null;
  alRevisar: () => void;
  alQuitar: () => void;
  alReintentar: () => void;
  alEditar: () => void;
}) {
  const l = item.lectura;
  const movil = l ? buscarMovil(l.dominio, moviles) : null;
  const ocupado = item.estado === "preparando" || item.estado === "subiendo" || item.estado === "leyendo";
  const portada = item.vistas[0];

  return (
    <Tarjeta className="flex h-full gap-3 p-3">
      {portada?.pdf ? (
        <span className="grid h-28 w-20 shrink-0 place-items-center rounded-2xl bg-zinc-100 text-zinc-500">
          <FileText className="size-8" aria-hidden />
          <span className="sr-only">PDF</span>
        </span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={portada?.url} alt="" className="h-28 w-20 shrink-0 rounded-2xl bg-zinc-100 object-cover" />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-2">
          <p className="truncate text-[15px] font-semibold">
            {l
              ? [l.fecha ? formatearFechaSola(l.fecha) : "Sin fecha", movil?.codigo ?? (l.dominio ? `Patente ${l.dominio}` : "Sin patente")].join(" · ")
              : item.nombre}
          </p>
          {item.estado !== "guardada" && (
            <button
              type="button"
              onClick={alQuitar}
              className="-mt-1 -mr-1 grid size-8 shrink-0 place-items-center rounded-xl text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              aria-label="Quitar"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        <p
          className={`mt-0.5 flex items-center gap-1.5 text-sm ${item.estado === "error" ? "text-marca-700" : item.estado === "guardada" ? "text-emerald-700" : "text-zinc-500"}`}
        >
          {ocupado && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
          {item.estado === "error" && <TriangleAlert className="size-3.5" aria-hidden />}
          {item.estado === "guardada" && <CheckCircle2 className="size-3.5" aria-hidden />}
          {item.estado === "error" ? item.error : TEXTO_ESTADO[item.estado]}
          {item.vistas.length > 1 && <span className="text-xs text-zinc-400">· {item.vistas.length} archivos</span>}
        </p>
        {l && item.estado !== "error" && (
          <>
            {l.infraccion && <p className="mt-0.5 line-clamp-1 text-xs text-zinc-600">{l.infraccion}</p>}
            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-zinc-500">
              {l.jurisdiccion && <EtiquetaJurisdiccion de={l.jurisdiccion} />}
              {l.monto != null && <span className="font-semibold text-zinc-800 tabular-nums">{formatearPesos(l.monto)}</span>}
              {l.dudosos.length > 0 && <span className="rounded bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-900">{l.dudosos.length} a revisar</span>}
              {repetida && <span className="rounded bg-marca-50 px-1.5 py-0.5 font-semibold text-marca-700">{repetida}</span>}
            </p>
          </>
        )}
        {item.aviso && item.estado === "lista" && <p className="mt-0.5 line-clamp-2 text-xs text-amber-800">{item.aviso}</p>}
        <div className="mt-auto flex flex-wrap gap-2 pt-2">
          {item.estado === "lista" && (
            <button type="button" onClick={alRevisar} className={`${clasesBoton("negro")} h-9 px-4 text-sm`}>
              Revisar y guardar
            </button>
          )}
          {(item.estado === "lista" || item.estado === "error") && item.archivos.some((a) => !esPdf(a)) && (
            <button type="button" onClick={alEditar} className={`${clasesBoton("blanco")} h-9 px-3 text-sm`}>
              <Crop className="size-4" aria-hidden />
              Editar foto
            </button>
          )}
          {item.estado === "error" && (
            <button type="button" onClick={alReintentar} className={`${clasesBoton("blanco")} h-9 px-4 text-sm`}>
              <RotateCcw className="size-4" aria-hidden />
              Reintentar
            </button>
          )}
          {item.estado === "guardada" && item.guardada && (
            <Link href={`/multas/${item.guardada}`} className={`${clasesBoton("blanco")} h-9 px-4 text-sm`}>
              Ver multa
            </Link>
          )}
        </div>
      </div>
    </Tarjeta>
  );
}
