"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { AlertTriangle, CheckCircle2, ExternalLink, FileText, Sparkles, Trash2, Undo2, UserCheck, X } from "lucide-react";
import { descartarArchivoMulta, guardarMulta, proponerResponsableMulta, subirArchivoMulta, type EntradaMulta } from "@/app/(app)/multas/acciones";
import { BotonAgregarFoto, VisorFoto } from "@/components/planillas/visor-foto";
import { clasesBoton, claseCampo, claseEtiqueta, Tarjeta } from "@/components/ui";
import type { LecturaMulta } from "@/lib/ia/leer-multa";
import { ACEPTA_FOTOS_Y_PDF, achicarFoto, esPdf } from "@/lib/imagen-cliente";
import { ESTADOS_MULTA, JURISDICCIONES, MAX_ARCHIVOS_POR_MULTA, NOMBRE_ESTADO_MULTA, NOMBRE_JURISDICCION, type EstadoMulta, type Propuesta } from "@/lib/multas";
import { buscarMovil } from "@/lib/planillas";
import type { JurisdiccionMulta, Multa } from "@/lib/tipos";

export type FormMulta = {
  ubicacion_id: string;
  dominio: string;
  fecha: string;
  hora: string;
  numero_acta: string;
  /** "" = todavía sin elegir. */
  jurisdiccion: JurisdiccionMulta | "";
  organismo: string;
  lugar: string;
  infraccion: string;
  monto: string;
  vencimiento: string;
  /** Ids de los empleados responsables (puede haber más de uno). */
  responsables: string[];
  estado: EstadoMulta;
  notas: string;
};

type Movil = { id: string; codigo: string; patente: string | null; dominio: string | null };
type Empleado = { id: string; nombre: string; activo: boolean };

const BASE_CAMPO = claseCampo.replace("cristal", "").replace("ring-1 ring-zinc-300", "");

export function formDesdeLecturaMulta(l: LecturaMulta | null, moviles: Movil[]): { form: FormMulta; dudosos: string[] } {
  const movil = l ? buscarMovil(l.dominio, moviles) : null;
  const dudosos = [...(l?.dudosos ?? [])];
  if (l && (!movil || dudosos.includes("dominio"))) dudosos.push("ubicacion_id");
  return {
    form: {
      ubicacion_id: movil?.id ?? "",
      dominio: l?.dominio ?? "",
      fecha: l?.fecha ?? "",
      hora: l?.hora ?? "",
      numero_acta: l?.numero_acta ?? "",
      jurisdiccion: l?.jurisdiccion ?? "",
      organismo: l?.organismo ?? "",
      lugar: l?.lugar ?? "",
      infraccion: l?.infraccion ?? "",
      monto: l?.monto != null ? String(l.monto).replace(".", ",") : "",
      vencimiento: l?.vencimiento ?? "",
      responsables: [],
      estado: "pendiente",
      notas: "",
    },
    dudosos,
  };
}

export function formDesdeMulta(m: Multa): FormMulta {
  return {
    ubicacion_id: m.ubicacion?.id ?? "",
    dominio: m.dominio ?? "",
    fecha: m.fecha,
    hora: m.hora ?? "",
    numero_acta: m.numero_acta ?? "",
    jurisdiccion: m.jurisdiccion,
    organismo: m.organismo ?? "",
    lugar: m.lugar ?? "",
    infraccion: m.infraccion ?? "",
    monto: m.monto != null ? String(m.monto).replace(".", ",") : "",
    vencimiento: m.vencimiento ?? "",
    responsables: m.responsables.map((r) => r.id),
    estado: m.estado,
    notas: m.notas ?? "",
  };
}

const texto = (v: string) => (v.trim() ? v.trim() : null);

/** "45.300,50" → 45300.5 */
function leerMonto(v: string): number | null | undefined {
  const t = v.replace(/[$\s]/g, "");
  if (!t) return null;
  const n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t.replace(/\.(?=\d{3}(\D|$))/g, ""));
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

/** Datos de la multa y quién manejaba, con el archivo al lado. */
export type Adjunto = { url: string | null; pdf: boolean; ruta: string; nueva?: boolean };

export function FormularioMulta({
  inicial,
  dudosos: dudososIniciales = [],
  lectura,
  aviso,
  moviles,
  empleados,
  hoy,
  adjuntos: adjuntosIniciales,
  id,
  planillaInicial,
  alGuardar,
  alDescartar,
  alCambiarArchivo,
  alQuitarArchivo,
}: {
  inicial: FormMulta;
  dudosos?: string[];
  lectura?: LecturaMulta | null;
  aviso?: string | null;
  moviles: Movil[];
  empleados: Empleado[];
  hoy: string;
  /** Fotos y PDF de la multa: cómo verlos (`url`) y dónde están guardados (`ruta`). */
  adjuntos: Adjunto[];
  id?: string;
  planillaInicial?: string | null;
  alGuardar: (id: string) => void;
  alDescartar?: () => void;
  /** Se agregó un archivo o (con `reemplaza`, la ruta anterior) se editó una foto. */
  alCambiarArchivo?: (adjunto: Adjunto & { url: string }, archivo: File, reemplaza?: string) => void;
  alQuitarArchivo?: (ruta: string) => void;
}) {
  const [f, setF] = useState(inicial);
  const [adjuntos, setAdjuntos] = useState(adjuntosIniciales);
  const [subiendo, setSubiendo] = useState(false);
  /** Archivos ya guardados que se sacaron: se borran recién al guardar, y hasta ahí se puede deshacer. */
  const [quitados, setQuitados] = useState<{ adjunto: Adjunto; lugar: number }[]>([]);
  const [tocados, setTocados] = useState<Set<string>>(() => new Set());
  const [resultado, setResultado] = useState<{ clave: string; propuesta: Propuesta | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const dudosos = useMemo(() => new Set(dudososIniciales), [dudososIniciales]);

  const hora = /^\d{2}:\d{2}$/.test(f.hora) ? f.hora : null;
  const clave = `${f.ubicacion_id}|${f.fecha}|${hora ?? ""}`;
  const propuesta = resultado?.clave === clave ? resultado.propuesta : null;
  const buscando = resultado?.clave !== clave;
  useEffect(() => {
    if (!f.ubicacion_id || !/^\d{4}-\d{2}-\d{2}$/.test(f.fecha)) return;
    let vigente = true;
    proponerResponsableMulta(f.ubicacion_id, f.fecha, hora).then((p) => {
      if (!vigente) return;
      setResultado({ clave: `${f.ubicacion_id}|${f.fecha}|${hora ?? ""}`, propuesta: p });
      // Si todavía no se eligió a nadie: los empleados del turno (chofer y camarógrafo
      // son responsables los dos); sin turno, solo si hay uno solo para elegir.
      const empleadosPropuestos = (p?.candidatos ?? []).flatMap((c) => (c.empleado_id ? [c.empleado_id] : []));
      const propuestos = p?.bloque || empleadosPropuestos.length === 1 ? empleadosPropuestos : [];
      if (propuestos.length) setF((v) => (v.responsables.length || id ? v : { ...v, responsables: propuestos }));
    });
    return () => {
      vigente = false;
    };
  }, [f.ubicacion_id, f.fecha, hora, id]);

  function cambiar(campo: Exclude<keyof FormMulta, "responsables">, valor: string) {
    setF((v) => ({ ...v, [campo]: valor }));
    setTocados((t) => new Set(t).add(campo));
  }

  function responsable(idEmpleado: string, poner: boolean) {
    setF((v) => ({
      ...v,
      responsables: poner ? (v.responsables.includes(idEmpleado) ? v.responsables : [...v.responsables, idEmpleado]) : v.responsables.filter((x) => x !== idEmpleado),
    }));
    setTocados((t) => new Set(t).add("responsables"));
  }

  function clase(campo: string, extra = "") {
    const amarillo = dudosos.has(campo) && !tocados.has(campo);
    return `${BASE_CAMPO} ${amarillo ? "bg-amber-50 ring-2 ring-amber-400" : "cristal ring-1 ring-zinc-200"} ${extra}`;
  }

  function guardar() {
    setError(null);
    if (!f.fecha) return setError("Falta la fecha de la infracción.");
    if (f.fecha > hoy) return setError("La fecha de la infracción no puede ser posterior a hoy.");
    if (!f.ubicacion_id) return setError("Elegí el móvil.");
    if (!f.jurisdiccion) return setError("Elegí si la multa es de CABA o de Provincia.");
    const monto = leerMonto(f.monto);
    if (monto === undefined) return setError("El monto no es válido.");
    const entrada: EntradaMulta = {
      ubicacion_id: f.ubicacion_id || null,
      dominio: texto(f.dominio)?.toUpperCase().replace(/[\s.-]/g, "") ?? null,
      fecha: f.fecha,
      hora,
      numero_acta: texto(f.numero_acta),
      jurisdiccion: f.jurisdiccion,
      organismo: texto(f.organismo),
      lugar: texto(f.lugar),
      infraccion: texto(f.infraccion),
      monto,
      vencimiento: f.vencimiento || null,
      planilla_id: propuesta?.planilla?.id ?? planillaInicial ?? null,
      responsables: f.responsables,
      estado: f.estado,
      notas: texto(f.notas),
    };
    iniciar(async () => {
      const r = await guardarMulta(entrada, { id, archivos: adjuntos.map((a) => a.ruta), lectura: id ? undefined : (lectura ?? undefined) });
      if ("id" in r) alGuardar(r.id);
      else setError(r.error);
    });
  }

  const conFoto = adjuntos.filter((a): a is Adjunto & { url: string } => !a.pdf && Boolean(a.url));
  const fotos = conFoto.map((a) => a.url);
  const pdfs = adjuntos.filter((a): a is Adjunto & { url: string } => a.pdf && Boolean(a.url));

  /** La foto editada reemplaza a la anterior (queda guardada al guardar la multa). */
  async function editarFoto(indice: number, archivo: File): Promise<string | void> {
    const vieja = conFoto[indice];
    if (!vieja) return "No se encontró la foto.";
    const jpeg = await achicarFoto(archivo, 2000, 0.85);
    const datos = new FormData();
    datos.set("archivo", new File([jpeg], "multa.jpg", { type: "image/jpeg" }));
    const r = await subirArchivoMulta(datos);
    if ("error" in r) return r.error;
    const editada = { url: URL.createObjectURL(jpeg), pdf: false, ruta: r.ruta, nueva: true };
    setAdjuntos((lista) => lista.map((a) => (a.ruta === vieja.ruta ? editada : a)));
    alCambiarArchivo?.(editada, archivo, vieja.ruta);
    // Una foto que todavía no estaba guardada en la multa se borra ya; la guardada, al guardar.
    if (!id || vieja.nueva) void descartarArchivoMulta(vieja.ruta);
  }

  /** Suma fotos o PDF a la multa (quedan guardados al guardar la multa). */
  async function agregarArchivos(archivos: File[]): Promise<string | void> {
    const lugar = MAX_ARCHIVOS_POR_MULTA - adjuntos.length;
    if (archivos.length > lugar) {
      return lugar > 0 ? `Podés agregar ${lugar} más: cada multa lleva hasta ${MAX_ARCHIVOS_POR_MULTA} archivos.` : `Esta multa ya tiene ${MAX_ARCHIVOS_POR_MULTA} archivos, que es el máximo.`;
    }
    setSubiendo(true);
    try {
      for (const archivo of archivos) {
        const pdf = esPdf(archivo);
        const contenido = pdf ? new Blob([await archivo.arrayBuffer()], { type: "application/pdf" }) : await achicarFoto(archivo, 2000, 0.85);
        if (contenido.size > 4 * 1024 * 1024) return `"${archivo.name}" es demasiado pesado (máximo 4 MB).`;
        const datos = new FormData();
        datos.set("archivo", new File([contenido], pdf ? "multa.pdf" : "multa.jpg", { type: pdf ? "application/pdf" : "image/jpeg" }));
        const r = await subirArchivoMulta(datos);
        if ("error" in r) return r.error;
        const adjunto = { url: URL.createObjectURL(contenido), pdf, ruta: r.ruta, nueva: true };
        setAdjuntos((lista) => [...lista, adjunto]);
        alCambiarArchivo?.(adjunto, archivo);
      }
    } catch (e) {
      return e instanceof Error ? e.message : "No se pudo agregar la foto. Probá de nuevo.";
    } finally {
      setSubiendo(false);
    }
  }

  function quitar(adjunto: Adjunto) {
    const lugar = adjuntos.indexOf(adjunto);
    setAdjuntos((lista) => lista.filter((a) => a !== adjunto));
    if (id && !adjunto.nueva) return setQuitados((lista) => [...lista, { adjunto, lugar }]);
    // Todavía no estaba guardado en ninguna multa: se borra ya.
    void descartarArchivoMulta(adjunto.ruta);
    if (adjunto.url?.startsWith("blob:")) URL.revokeObjectURL(adjunto.url);
    alQuitarArchivo?.(adjunto.ruta);
  }

  function deshacerQuitar() {
    const ultimo = quitados.at(-1);
    if (!ultimo) return;
    setAdjuntos((lista) => [...lista.slice(0, ultimo.lugar), ultimo.adjunto, ...lista.slice(ultimo.lugar)]);
    setQuitados((lista) => lista.slice(0, -1));
  }
  const cambioArchivos = adjuntos.some((a) => a.nueva) || adjuntosIniciales.some((a) => !adjuntos.some((b) => b.ruta === a.ruta));
  // Al cargar una multa nueva tiene que quedar al menos un archivo (para sacarla entera está "Descartar").
  const puedeQuitar = !subiendo && !pendiente && (Boolean(id) || adjuntos.length > 1);
  const agregar = { acepta: ACEPTA_FOTOS_Y_PDF, alAgregar: agregarArchivos };
  const elegidos = f.responsables.map((idE) => empleados.find((e) => e.id === idE) ?? { id: idE, nombre: "Empleado", activo: false });
  const paraAgregar = empleados.filter((e) => e.activo && !f.responsables.includes(e.id));

  const campo = (nombre: Exclude<keyof FormMulta, "responsables">, etiqueta: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label htmlFor={`mu-${nombre}`} className={claseEtiqueta}>
        {etiqueta}
      </label>
      <input id={`mu-${nombre}`} value={f[nombre]} onChange={(e) => cambiar(nombre, e.target.value)} className={clase(nombre)} {...props} />
    </div>
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start lg:gap-6">
      <div className="space-y-3 lg:sticky lg:top-24">
        {pdfs.map((p, i) => (
          <div key={p.url} className="overflow-hidden rounded-3xl vidrio">
            <iframe src={p.url} title={`PDF de la multa ${i + 1}`} className="hidden h-[70vh] w-full lg:block" />
            <div className="flex items-center justify-between gap-2 pr-3">
              <a href={p.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 px-4 py-3 text-sm font-semibold text-marca-700">
                <FileText className="size-4" aria-hidden />
                Abrir el PDF{pdfs.length > 1 ? ` ${i + 1}` : ""}
                <ExternalLink className="size-3.5" aria-hidden />
              </a>
              {puedeQuitar && (
                <button
                  type="button"
                  onClick={() => quitar(p)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-2xl cristal px-3 text-xs font-semibold text-marca-700 ring-1 ring-zinc-200"
                >
                  <Trash2 className="size-3.5" aria-hidden />
                  Quitar PDF
                </button>
              )}
            </div>
          </div>
        ))}
        {fotos.length > 0 || pdfs.length === 0 ? (
          <VisorFoto fotos={fotos} alEditar={editarFoto} agregar={agregar} alQuitar={puedeQuitar ? (n) => quitar(conFoto[n]) : undefined} />
        ) : (
          <div className="flex flex-wrap justify-end gap-2">
            <BotonAgregarFoto {...agregar} />
          </div>
        )}
        {id && (quitados.length > 0 || cambioArchivos) && (
          <div role="status" className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
            {quitados.length > 0 ? (
              <>
                Falta guardar: al tocar <b>Guardar cambios</b>, {quitados.length === 1 ? "lo que quitaste se borra" : `los ${quitados.length} archivos que quitaste se borran`} para siempre.
                <button type="button" onClick={deshacerQuitar} disabled={pendiente} className="mt-2 flex items-center gap-1.5 font-semibold underline">
                  <Undo2 className="size-4" aria-hidden />
                  Deshacer
                </button>
              </>
            ) : (
              <>
                Falta guardar: tocá <b>Guardar cambios</b> para que el cambio en las fotos quede en la multa.
              </>
            )}
          </div>
        )}
      </div>

      <div className="space-y-4">
        {aviso && (
          <p className="flex gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            {aviso}
          </p>
        )}
        {!aviso && lectura && (
          <p className="flex gap-2 rounded-2xl cristal px-4 py-3 text-sm text-zinc-600">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-marca-600" aria-hidden />
            <span>
              La IA completó los datos. Comparalos con la multa
              {dudososIniciales.length > 0 && (
                <>
                  ; lo que está en <span className="rounded bg-amber-100 px-1 font-semibold text-amber-900">amarillo</span> no lo pudo leer con seguridad
                </>
              )}
              .
            </span>
          </p>
        )}

        <Tarjeta className="p-4 lg:p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="mu-movil" className={claseEtiqueta}>
                Móvil
              </label>
              <select id="mu-movil" value={f.ubicacion_id} onChange={(e) => cambiar("ubicacion_id", e.target.value)} className={clase("ubicacion_id")}>
                <option value="">Elegí el móvil…</option>
                {moviles.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.codigo}
                    {m.patente ? ` · ${m.patente}` : ""}
                    {m.dominio ? ` · ${m.dominio}` : ""}
                  </option>
                ))}
              </select>
              {f.dominio && <p className="mt-1.5 text-xs text-zinc-500">En la multa: dominio {f.dominio}</p>}
            </div>
            <div>
              <label htmlFor="mu-jurisdiccion" className={claseEtiqueta}>
                De dónde es
              </label>
              <select
                id="mu-jurisdiccion"
                value={f.jurisdiccion}
                onChange={(e) => cambiar("jurisdiccion", e.target.value as FormMulta["jurisdiccion"])}
                className={clase("jurisdiccion")}
              >
                {!f.jurisdiccion && <option value="">Elegí CABA o Provincia…</option>}
                {JURISDICCIONES.map((j) => (
                  <option key={j} value={j}>
                    {NOMBRE_JURISDICCION[j]}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">{campo("numero_acta", "N° de acta", { maxLength: 60, autoComplete: "off" })}</div>
            {campo("fecha", "Fecha de la infracción", { type: "date", max: hoy })}
            {campo("hora", "Hora", { type: "time" })}
            <div className="sm:col-span-2">{campo("infraccion", "Infracción", { maxLength: 300 })}</div>
            {campo("lugar", "Lugar", { maxLength: 200 })}
            {campo("organismo", "La labró", { maxLength: 120, placeholder: "Municipio, provincia…" })}
            {campo("monto", "Monto a pagar", { inputMode: "decimal", placeholder: "$" })}
            {campo("vencimiento", "Vence el pago", { type: "date" })}
          </div>
        </Tarjeta>

        <Tarjeta className="p-4 lg:p-5">
          <h2 className="text-base font-bold tracking-tight">¿Quién manejaba?</h2>
          {!f.ubicacion_id || !f.fecha ? (
            <p className="mt-1 text-sm text-zinc-500">Elegí el móvil y la fecha para buscarlo en las planillas.</p>
          ) : buscando ? (
            <p className="mt-1 text-sm text-zinc-500">Buscando en las planillas…</p>
          ) : propuesta ? (
            <>
              <p className={`mt-1 flex gap-2 text-sm ${propuesta.enHorario ? "text-zinc-600" : "text-amber-800"}`}>
                {propuesta.enHorario ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden /> : <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />}
                <span>
                  {propuesta.explicacion}
                  {propuesta.planilla && (
                    <>
                      {" "}
                      <a href={`/planillas/${propuesta.planilla.id}`} target="_blank" rel="noreferrer" className="font-semibold text-marca-700 underline">
                        Ver la planilla
                      </a>
                    </>
                  )}
                </span>
              </p>
              {propuesta.candidatos.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {propuesta.candidatos.map((c) => {
                    const elegido = c.empleado_id != null && f.responsables.includes(c.empleado_id);
                    return (
                      <li key={c.empleado_id ?? c.nombre}>
                        <button
                          type="button"
                          disabled={!c.empleado_id}
                          aria-pressed={elegido}
                          onClick={() => c.empleado_id && responsable(c.empleado_id, !elegido)}
                          className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left ring-1 transition ${
                            elegido ? "bg-vino text-white ring-vino" : "cristal ring-zinc-200 hover:bg-zinc-50 disabled:opacity-70 disabled:hover:bg-white"
                          }`}
                        >
                          <UserCheck className={`size-5 shrink-0 ${elegido ? "text-white" : "text-zinc-400"}`} aria-hidden />
                          <span className="min-w-0 flex-1">
                            <span className="block font-semibold">{c.nombre}</span>
                            <span className={`block text-xs ${elegido ? "text-white/75" : "text-zinc-500"}`}>
                              {c.motivo}
                              {!c.empleado_id && " · no está cargado como empleado"}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          ) : null}

          <div className="mt-4">
            <p className={claseEtiqueta}>{elegidos.length > 1 ? "Responsables" : "Responsable"}</p>
            {elegidos.length > 0 ? (
              <ul className="mb-2.5 flex flex-wrap gap-2">
                {elegidos.map((e) => (
                  <li key={e.id} className="flex items-center gap-1 rounded-2xl bg-vino py-1 pr-1 pl-3.5 text-sm font-semibold text-white">
                    {e.nombre}
                    {!e.activo && <span className="font-normal text-white/60"> (inactivo)</span>}
                    <button
                      type="button"
                      onClick={() => responsable(e.id, false)}
                      className="grid size-7 place-items-center rounded-xl text-white/70 hover:bg-white/15 hover:text-white"
                      aria-label={`Sacar a ${e.nombre}`}
                    >
                      <X className="size-4" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mb-2.5 text-sm font-semibold text-amber-800">Sin asignar</p>
            )}
            <label htmlFor="mu-agregar" className="sr-only">
              Agregar responsable
            </label>
            <select
              id="mu-agregar"
              value=""
              onChange={(e) => e.target.value && responsable(e.target.value, true)}
              className={clase("responsables")}
            >
              <option value="">{elegidos.length ? "Agregar otro responsable…" : "Elegir responsable…"}</option>
              {paraAgregar.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nombre}
                </option>
              ))}
            </select>
            {elegidos.length > 1 && <p className="mt-1.5 text-xs text-zinc-500">La multa queda a nombre de los {elegidos.length}.</p>}
          </div>
        </Tarjeta>

        <Tarjeta className="p-4 lg:p-5">
          <p className={claseEtiqueta}>Estado</p>
          <div className="flex flex-wrap gap-2">
            {ESTADOS_MULTA.map((e) => (
              <button
                key={e}
                type="button"
                aria-pressed={f.estado === e}
                onClick={() => cambiar("estado", e)}
                className={`h-10 rounded-2xl px-4 text-sm font-semibold ring-1 transition ${f.estado === e ? "bg-vino text-white ring-vino" : "cristal text-zinc-700 ring-zinc-200 hover:bg-zinc-50"}`}
              >
                {NOMBRE_ESTADO_MULTA[e]}
              </button>
            ))}
          </div>
          <label htmlFor="mu-notas" className={`${claseEtiqueta} mt-4`}>
            Notas
          </label>
          <textarea id="mu-notas" rows={2} value={f.notas} onChange={(e) => cambiar("notas", e.target.value)} className={clase("notas", "h-auto py-3")} maxLength={2000} />
        </Tarjeta>

        {error && (
          <p role="alert" className="rounded-2xl bg-marca-50 px-4 py-3 text-sm font-semibold text-marca-800">
            {error}
          </p>
        )}

        <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-10 flex gap-2.5 rounded-2xl bg-zinc-100/80 py-2 backdrop-blur md:bottom-4">
          {alDescartar && (
            <button type="button" onClick={alDescartar} className={clasesBoton("blanco")} disabled={pendiente}>
              Descartar
            </button>
          )}
          <button type="button" onClick={guardar} className={`${clasesBoton("negro")} flex-1`} disabled={pendiente || subiendo}>
            {pendiente ? "Guardando…" : subiendo ? "Subiendo la foto…" : id ? "Guardar cambios" : "Guardar multa"}
          </button>
        </div>
      </div>
    </div>
  );
}
