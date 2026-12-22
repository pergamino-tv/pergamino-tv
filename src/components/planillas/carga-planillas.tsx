"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, CheckCircle2, ChevronLeft, Crop, ImagePlus, Loader2, RotateCcw, TriangleAlert, X } from "lucide-react";
import { descartarFotoPlanilla, subirFotoPlanilla } from "@/app/(app)/planillas/acciones";
import type { RespuestaLectura } from "@/app/api/planillas/leer/route";
import { EditorFoto } from "@/components/editor-foto";
import { FormularioPlanilla, formDesdeLectura, type MovilElegible } from "@/components/planillas/formulario-planilla";
import { clasesBoton, Tarjeta } from "@/components/ui";
import type { LecturaPlanilla } from "@/lib/ia/leer-planilla";
import { ACEPTA_FOTOS, achicarFoto } from "@/lib/imagen-cliente";
import { buscarMovil, calcularKm, fechaCorta, TIPOS_BLOQUE } from "@/lib/planillas";
import type { NombreEmpleado } from "@/lib/tipos";
import { idAlAzar } from "@/lib/id";

type Estado = "preparando" | "subiendo" | "leyendo" | "lista" | "error" | "guardada";

type Item = {
  clave: string;
  nombre: string;
  vista: string;
  archivo: File;
  estado: Estado;
  ruta?: string;
  lectura?: LecturaPlanilla | null;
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

async function pedirLectura(ruta: string): Promise<{ lectura: LecturaPlanilla | null; aviso: string | null }> {
  try {
    const r = await fetch("/api/planillas/leer", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ rutas: [ruta] }),
    });
    const datos = (await r.json()) as RespuestaLectura;
    return "lectura" in datos ? { lectura: datos.lectura, aviso: null } : { lectura: null, aviso: datos.aviso };
  } catch {
    return { lectura: null, aviso: "No se pudo leer la planilla (¿se cortó internet o venció la sesión?). Completá los datos a mano." };
  }
}

/** Subir fotos de planillas, que la IA las lea y revisarlas una por una. */
export function CargaPlanillas({
  moviles,
  empleados,
  puedeCrearEmpleados,
  cubiertos,
  hoy,
}: {
  moviles: MovilElegible[];
  empleados: NombreEmpleado[];
  puedeCrearEmpleados: boolean;
  cubiertos: number;
  hoy: string;
}) {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [activa, setActiva] = useState<string | null>(null);
  const [editando, setEditando] = useState<string | null>(null);
  const cola = useRef<Promise<void>>(Promise.resolve());
  const leyendo = useRef(0);
  const esperando = useRef<(() => void)[]>([]);
  // Las vistas previas (blob:) no se liberan al salir de la página: Next la deja escondida, con las planillas sin
  // guardar, y al volver tienen que seguir viéndose. Se liberan al quitar cada una (el resto, al cerrar la pestaña).

  const actualizar = (clave: string, cambio: Partial<Item>) =>
    setItems((lista) => lista.map((i) => (i.clave === clave ? { ...i, ...cambio } : i)));

  async function leerConTurno(clave: string, ruta: string) {
    if (leyendo.current >= LECTURAS_A_LA_VEZ) await new Promise<void>((r) => esperando.current.push(r));
    leyendo.current++;
    try {
      actualizar(clave, { estado: "leyendo" });
      const { lectura, aviso } = await pedirLectura(ruta);
      actualizar(clave, { estado: "lista", lectura, aviso });
    } finally {
      leyendo.current--;
      esperando.current.shift()?.();
    }
  }

  /** Achica y sube una foto (de a una, en orden); la lectura sigue en paralelo. */
  function procesar(item: Item) {
    cola.current = cola.current.then(async () => {
      try {
        actualizar(item.clave, { estado: "preparando", error: undefined });
        const jpeg = await achicarFoto(item.archivo, 2000, 0.85);
        actualizar(item.clave, { estado: "subiendo" });
        const datos = new FormData();
        datos.set("archivo", new File([jpeg], "planilla.jpg", { type: "image/jpeg" }));
        const r = await subirFotoPlanilla(datos);
        if ("error" in r) return actualizar(item.clave, { estado: "error", error: r.error });
        actualizar(item.clave, { ruta: r.ruta, estado: "leyendo" });
        void leerConTurno(item.clave, r.ruta);
      } catch (e) {
        actualizar(item.clave, { estado: "error", error: e instanceof Error ? e.message : "No se pudo procesar la foto." });
      }
    });
  }

  function agregar(archivos: FileList | null) {
    if (!archivos?.length) return;
    const nuevos: Item[] = [...archivos].map((archivo) => {
      const vista = URL.createObjectURL(archivo);
      return { clave: idAlAzar(), nombre: archivo.name, vista, archivo, estado: "preparando" };
    });
    setItems((lista) => [...lista, ...nuevos]);
    nuevos.forEach(procesar);
  }

  function quitar(clave: string) {
    const item = items.find((i) => i.clave === clave);
    if (item) URL.revokeObjectURL(item.vista);
    // La foto ya subida no queda guardada en ningún lado: se borra.
    if (item?.ruta && item.estado !== "guardada") void descartarFotoPlanilla(item.ruta);
    setItems((lista) => lista.filter((i) => i.clave !== clave));
    if (activa === clave) setActiva(null);
  }

  /** La foto editada reemplaza a la anterior: se vuelve a subir y (desde la lista) a leer. */
  function cambiarFoto(item: Item, archivo: File, leerDeNuevo: boolean): Promise<string | void> | void {
    const vista = URL.createObjectURL(archivo);
    const vieja = item.ruta;
    if (leerDeNuevo) {
      const nuevo: Item = { ...item, archivo, vista, ruta: undefined, lectura: undefined, aviso: null, estado: "preparando" };
      setItems((lista) => lista.map((i) => (i.clave === item.clave ? nuevo : i)));
      if (vieja) void descartarFotoPlanilla(vieja);
      procesar(nuevo);
      return;
    }
    return (async () => {
      const jpeg = await achicarFoto(archivo, 2000, 0.85);
      const datos = new FormData();
      datos.set("archivo", new File([jpeg], "planilla.jpg", { type: "image/jpeg" }));
      const r = await subirFotoPlanilla(datos);
      if ("error" in r) return r.error;
      actualizar(item.clave, { archivo, vista, ruta: r.ruta });
      if (vieja) void descartarFotoPlanilla(vieja);
    })();
  }

  function alGuardar(clave: string, id: string) {
    actualizar(clave, { estado: "guardada", guardada: id });
    router.refresh();
    const siguiente = items.find((i) => i.clave !== clave && i.estado === "lista");
    setActiva(siguiente?.clave ?? null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const item = items.find((i) => i.clave === activa);
  if (item && item.ruta) {
    const { form, dudosos } = formDesdeLectura(item.lectura ?? null, moviles, empleados);
    const posicion = items.indexOf(item) + 1;
    return (
      <div>
        <div className="mb-4 flex items-center justify-between gap-3">
          <button type="button" onClick={() => setActiva(null)} className="-ml-1 inline-flex items-center gap-1 text-[15px] font-semibold text-zinc-700 hover:text-zinc-900">
            <ChevronLeft className="size-5" aria-hidden />
            Todas las fotos
          </button>
          {items.length > 1 && (
            <span className="text-sm text-zinc-500">
              Planilla {posicion} de {items.length}
            </span>
          )}
        </div>
        <FormularioPlanilla
          key={item.clave}
          inicial={form}
          dudosos={dudosos}
          lectura={item.lectura}
          aviso={item.aviso}
          moviles={moviles}
          empleados={empleados}
          puedeCrearEmpleados={puedeCrearEmpleados}
          cubiertos={cubiertos}
          hoy={hoy}
          fotos={[item.vista]}
          rutas={[item.ruta]}
          alGuardar={(id) => alGuardar(item.clave, id)}
          alDescartar={() => quitar(item.clave)}
          alEditarFoto={(_, archivo) => Promise.resolve(cambiarFoto(item, archivo, false))}
        />
      </div>
    );
  }

  const pendientes = items.filter((i) => i.estado === "lista").length;
  const enEdicion = items.find((i) => i.clave === editando);
  const guardadas = items.filter((i) => i.estado === "guardada").length;

  return (
    <div className="space-y-5">
      <Tarjeta className="p-5 lg:p-6">
        <p className="text-sm text-zinc-600">
          Sacale una foto a cada planilla (derecha, con buena luz y entera) o elegí varias de la galería. La IA las lee y después revisás cada una antes de
          guardarla: <b>no se guarda nada sin tu confirmación</b>.
        </p>
        <div className="mt-4 flex flex-wrap gap-2.5">
          <label className={`${clasesBoton("negro")} cursor-pointer`}>
            <Camera className="size-[18px]" aria-hidden />
            Sacar foto
            <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { agregar(e.target.files); e.target.value = ""; }} />
          </label>
          <label className={`${clasesBoton("blanco")} cursor-pointer`}>
            <ImagePlus className="size-[18px]" aria-hidden />
            Elegir fotos
            <input type="file" accept={ACEPTA_FOTOS} multiple className="sr-only" onChange={(e) => { agregar(e.target.files); e.target.value = ""; }} />
          </label>
        </div>
      </Tarjeta>

      {items.length > 0 && (
        <>
          <p className="text-sm text-zinc-500">
            {items.length} {items.length === 1 ? "foto" : "fotos"}
            {pendientes > 0 && ` · ${pendientes} para revisar`}
            {guardadas > 0 && ` · ${guardadas} ${guardadas === 1 ? "guardada" : "guardadas"}`}
          </p>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((i) => (
              <li key={i.clave}>
                <TarjetaFoto
                  item={i}
                  moviles={moviles}
                  cubiertos={cubiertos}
                  alRevisar={() => setActiva(i.clave)}
                  alQuitar={() => quitar(i.clave)}
                  alReintentar={() => procesar(i)}
                  alEditar={() => setEditando(i.clave)}
                />
              </li>
            ))}
          </ul>
        </>
      )}

      {enEdicion && (
        <EditorFoto
          fuente={enEdicion.archivo}
          titulo="Recortar o girar la planilla"
          boton="Usar esta foto"
          alCancelar={() => setEditando(null)}
          alListo={(archivo) => {
            setEditando(null);
            cambiarFoto(enEdicion, archivo, true);
          }}
        />
      )}
    </div>
  );
}

function TarjetaFoto({
  item,
  moviles,
  cubiertos,
  alRevisar,
  alQuitar,
  alReintentar,
  alEditar,
}: {
  item: Item;
  moviles: MovilElegible[];
  cubiertos: number;
  alRevisar: () => void;
  alQuitar: () => void;
  alReintentar: () => void;
  alEditar: () => void;
}) {
  const l = item.lectura;
  const bloques = l ? TIPOS_BLOQUE.map((t) => (l.bloques[t] ? { tipo: t, ...l.bloques[t]! } : null)).filter((b) => b !== null) : [];
  const km = l ? calcularKm(bloques, cubiertos) : null;
  const movil = l ? buscarMovil(l.patente, moviles) : null;
  const ocupado = item.estado === "preparando" || item.estado === "subiendo" || item.estado === "leyendo";

  return (
    <Tarjeta className="flex h-full gap-3 p-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={item.vista} alt="" className="h-28 w-20 shrink-0 rounded-2xl bg-zinc-100 object-cover" />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-2">
          <p className="truncate text-[15px] font-semibold">
            {l ? [l.fecha ? fechaCorta(l.fecha) : "Sin fecha", movil?.codigo ?? (l.patente ? `Patente ${l.patente}` : null)].filter(Boolean).join(" · ") : item.nombre}
          </p>
          {item.estado !== "guardada" && (
            <button type="button" onClick={alQuitar} className="-mt-1 -mr-1 grid size-8 shrink-0 place-items-center rounded-xl text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700" aria-label="Quitar">
              <X className="size-4" />
            </button>
          )}
        </div>
        <p className={`mt-0.5 flex items-center gap-1.5 text-sm ${item.estado === "error" ? "text-marca-700" : item.estado === "guardada" ? "text-emerald-700" : "text-zinc-500"}`}>
          {ocupado && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
          {item.estado === "error" && <TriangleAlert className="size-3.5" aria-hidden />}
          {item.estado === "guardada" && <CheckCircle2 className="size-3.5" aria-hidden />}
          {item.estado === "error" ? item.error : TEXTO_ESTADO[item.estado]}
        </p>
        {km && item.estado !== "error" && (
          <p className="mt-0.5 text-xs text-zinc-500">
            {km.total.toLocaleString("es-AR")} km · {bloques.length} {bloques.length === 1 ? "turno" : "turnos"}
            {l && l.dudosos.length > 0 && <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-900">{l.dudosos.length} a revisar</span>}
          </p>
        )}
        {item.aviso && item.estado === "lista" && <p className="mt-0.5 line-clamp-2 text-xs text-amber-800">{item.aviso}</p>}
        <div className="mt-auto flex flex-wrap gap-2 pt-2">
          {item.estado === "lista" && (
            <button type="button" onClick={alRevisar} className={`${clasesBoton("negro")} h-9 px-4 text-sm`}>
              Revisar y guardar
            </button>
          )}
          {(item.estado === "lista" || item.estado === "error") && (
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
            <Link href={`/planillas/${item.guardada}`} className={`${clasesBoton("blanco")} h-9 px-4 text-sm`}>
              Ver planilla
            </Link>
          )}
        </div>
      </div>
    </Tarjeta>
  );
}
