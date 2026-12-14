"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { CircleAlert, CircleCheck, FileSpreadsheet, LoaderCircle, Upload } from "lucide-react";
import { clasesBoton, claseCampo, claseEtiqueta, Tarjeta } from "@/components/ui";
import type { AccionImportacion, FilaPlan } from "@/lib/importacion/tabla";
import { analizarArchivo, confirmarImportacion, type Analisis } from "./acciones";

type AnalisisOk = Extract<Analisis, { ok: true }>;

const ACCIONES: { valor: AccionImportacion; texto: string; clase: string }[] = [
  { valor: "nuevo", texto: "Nuevos", clase: "bg-emerald-50 text-emerald-800" },
  { valor: "actualizar", texto: "Se actualizan", clase: "bg-sky-50 text-sky-800" },
  { valor: "sin_cambios", texto: "Sin cambios", clase: "bg-zinc-100 text-zinc-700" },
  { valor: "error", texto: "Con errores", clase: "bg-marca-50 text-marca-700" },
];
const ETIQUETA: Record<AccionImportacion, string> = { nuevo: "Nuevo", actualizar: "Se actualiza", sin_cambios: "Sin cambios", error: "Error" };
const VISIBLES = 400;

export function Importador({ ubicaciones }: { ubicaciones: { id: string; codigo: string }[] }) {
  const entrada = useRef<HTMLInputElement>(null);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [ubicacion, setUbicacion] = useState("");
  const [actualizar, setActualizar] = useState(true);
  const [analisis, setAnalisis] = useState<AnalisisOk | null>(null);
  const [filtro, setFiltro] = useState<AccionImportacion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState<string | null>(null);
  const [analizando, iniciarAnalisis] = useTransition();
  const [guardando, iniciarGuardado] = useTransition();

  function analizar(f: File | null, ubic: string, act: boolean) {
    if (!f) return;
    const datos = new FormData();
    datos.set("archivo", f);
    datos.set("ubicacion", ubic);
    datos.set("actualizar", act ? "1" : "0");
    setError(null);
    setListo(null);
    iniciarAnalisis(async () => {
      const r = await analizarArchivo(datos);
      if (!r.ok) {
        setAnalisis(null);
        setError(r.error);
        return;
      }
      setAnalisis(r);
      setFiltro(r.plan.resumen.error ? "error" : null);
    });
  }

  function guardar() {
    if (!analisis) return;
    setError(null);
    iniciarGuardado(async () => {
      const r = await confirmarImportacion(analisis.entradas, ubicacion || null, actualizar);
      if ("error" in r) return setError(r.error);
      setListo(r.ok);
      setAnalisis(null);
      setArchivo(null);
    });
  }

  const resumen = analisis?.plan.resumen;
  const filas = analisis ? analisis.plan.filas.filter((f) => !filtro || f.accion === filtro) : [];
  const aGuardar = resumen ? resumen.nuevo + resumen.actualizar : 0;

  return (
    <div className="space-y-4">
      {listo && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-3xl bg-emerald-50 p-5 text-emerald-900">
          <CircleCheck className="size-6 shrink-0" aria-hidden />
          <p className="flex-1 font-semibold">{listo}</p>
          <Link href="/productos" className={clasesBoton("negro")}>
            Ver el inventario
          </Link>
        </div>
      )}

      <Tarjeta className="space-y-4 p-5 lg:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => entrada.current?.click()} className={clasesBoton("negro")} disabled={analizando || guardando}>
            <Upload className="size-[18px]" aria-hidden />
            {archivo ? "Elegir otro archivo" : "Elegir archivo"}
          </button>
          {archivo && (
            <span className="inline-flex min-w-0 items-center gap-2 text-sm text-zinc-600">
              <FileSpreadsheet className="size-4 shrink-0" aria-hidden />
              <span className="truncate">{archivo.name}</span>
            </span>
          )}
          {analizando && <LoaderCircle className="size-5 animate-spin text-zinc-400" aria-label="Revisando" />}
          <input
            ref={entrada}
            type="file"
            accept=".xlsx,.xls,.csv,.ods,.txt"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              e.target.value = "";
              setArchivo(f);
              analizar(f, ubicacion, actualizar);
            }}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className={claseEtiqueta}>Los que no dicen ubicación van a…</span>
            <select
              value={ubicacion}
              onChange={(e) => {
                setUbicacion(e.target.value);
                analizar(archivo, e.target.value, actualizar);
              }}
              className={claseCampo}
            >
              <option value="">Ninguna (quedan con error)</option>
              {ubicaciones.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.codigo}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-start gap-3 self-end pb-2 text-[15px]">
            <input
              type="checkbox"
              checked={actualizar}
              onChange={(e) => {
                setActualizar(e.target.checked);
                analizar(archivo, ubicacion, e.target.checked);
              }}
              className="mt-0.5 size-5 shrink-0 accent-marca-600"
            />
            <span>
              Completar los datos de los que ya existen
              <span className="block text-xs text-zinc-500">Marca, modelo, N° de serie, estado y notas. Nunca se borran datos ni se mueven equipos.</span>
            </span>
          </label>
        </div>

        <details className="text-sm text-zinc-600">
          <summary className="cursor-pointer font-semibold text-zinc-800">¿Qué columnas tiene que tener?</summary>
          <div className="mt-2 space-y-2">
            <p>
              La primera fila con títulos. Se reconocen: <b>SKU</b> (o Código), <b>Categoría</b> (nombre o prefijo), <b>Marca</b>, <b>Modelo</b>,{" "}
              <b>Descripción</b>, <b>N° de serie</b>, <b>Estado</b>, <b>Ubicación</b> (Auto 01, Mov 02, Oficina o la patente) y <b>Notas</b>.
            </p>
            <p>Sin SKU se asigna el siguiente de la categoría. También sirve el Excel de inventario con una hoja por móvil.</p>
            <p className="flex flex-wrap gap-x-4 gap-y-1">
              <a href="/api/productos/exportar?modelo=1" className="font-semibold text-marca-600 hover:text-marca-700" download>
                Descargar planilla modelo
              </a>
              <a href="/api/productos/exportar" className="font-semibold text-marca-600 hover:text-marca-700" download>
                Exportar el inventario actual (para completarlo y volver a subirlo)
              </a>
            </p>
          </div>
        </details>
      </Tarjeta>

      {error && (
        <p role="alert" className="flex items-start gap-2 rounded-2xl bg-marca-50 px-4 py-3 text-sm text-marca-700">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {error}
        </p>
      )}

      {analisis && resumen && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {ACCIONES.map((a) => (
              <button
                key={a.valor}
                type="button"
                onClick={() => setFiltro(filtro === a.valor ? null : a.valor)}
                aria-pressed={filtro === a.valor}
                className={`rounded-3xl p-4 text-left ring-2 transition ${a.clase} ${filtro === a.valor ? "ring-zinc-900" : "ring-transparent"}`}
              >
                <span className="block text-3xl font-bold tabular-nums">{resumen[a.valor]}</span>
                <span className="text-sm font-semibold">{a.texto}</span>
              </button>
            ))}
          </div>

          {(analisis.avisos.length > 0 || analisis.plan.categoriasNuevas.length > 0) && (
            <Tarjeta className="space-y-1 p-5 text-sm text-zinc-600">
              {analisis.plan.categoriasNuevas.length > 0 && (
                <p>
                  Se crean las categorías <b>{analisis.plan.categoriasNuevas.join(", ")}</b> (después podés ponerles nombre en Ajustes → Categorías).
                </p>
              )}
              {analisis.avisos.slice(0, 20).map((a) => (
                <p key={a}>· {a}</p>
              ))}
            </Tarjeta>
          )}

          <Tarjeta className="p-4 lg:p-6">
            <p className="mb-2 text-sm text-zinc-500">
              {filtro ? `${filas.length} ${ETIQUETA[filtro].toLowerCase()}` : `${filas.length} filas`}
              {filas.length > VISIBLES && ` · se muestran las primeras ${VISIBLES}`}
              {filtro && (
                <button type="button" onClick={() => setFiltro(null)} className="ml-2 font-semibold text-marca-600">
                  Ver todas
                </button>
              )}
            </p>
            <ul className="divide-y divide-zinc-100">
              {filas.slice(0, VISIBLES).map((f) => (
                <FilaVistaPrevia key={`${f.hoja}-${f.fila}`} f={f} />
              ))}
            </ul>
          </Tarjeta>

          <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-10 space-y-2 md:bottom-4">
            <button type="button" onClick={guardar} disabled={guardando || analizando || aGuardar === 0} className={`${clasesBoton("rojo", true)} shadow-lg`}>
              {guardando
                ? "Guardando…"
                : aGuardar === 0
                  ? "No hay nada para guardar"
                  : `Guardar: ${[resumen.nuevo && `${resumen.nuevo} nuevos`, resumen.actualizar && `${resumen.actualizar} actualizaciones`].filter(Boolean).join(" y ")}`}
            </button>
            {resumen.error > 0 && aGuardar > 0 && (
              <p className="text-center text-xs text-zinc-500">Las filas con errores no se cargan: corregilas en el archivo y volvé a subirlo.</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function FilaVistaPrevia({ f }: { f: FilaPlan }) {
  const clase = ACCIONES.find((a) => a.valor === f.accion)!.clase;
  return (
    <li className="flex flex-wrap items-start gap-x-4 gap-y-1 py-3 text-sm">
      <span className="w-24 shrink-0 text-xs text-zinc-500" title={f.hoja}>
        Fila {f.fila}
      </span>
      <span className="w-28 shrink-0 font-mono font-semibold">{f.sku ?? "—"}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate">{f.nombre || "—"}</span>
        {f.cambios.length > 0 && <span className="block text-xs text-sky-800">Cambia: {f.cambios.join(", ")}</span>}
        {f.errores.map((e) => (
          <span key={e} className="block text-xs text-marca-700">
            {e}
          </span>
        ))}
        {f.avisos.map((a) => (
          <span key={a} className="block text-xs text-zinc-500">
            {a}
          </span>
        ))}
      </span>
      <span className="w-20 shrink-0 text-zinc-500">{f.ubicacion ?? "—"}</span>
      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${clase}`}>{ETIQUETA[f.accion]}</span>
    </li>
  );
}
