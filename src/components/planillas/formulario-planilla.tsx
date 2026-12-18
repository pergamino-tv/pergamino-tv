"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { AlertTriangle, CheckCircle2, CircleAlert, Sparkles } from "lucide-react";
import { contextoPlanilla, guardarPlanilla } from "@/app/(app)/planillas/acciones";
import { CampoFecha, CampoHora } from "@/components/campo-fecha";
import { SelectorEmpleado, type ValorEmpleado } from "@/components/planillas/selector-empleado";
import { VisorFoto } from "@/components/planillas/visor-foto";
import { clasesBoton, claseCampo, claseEtiqueta, Tarjeta } from "@/components/ui";
import type { LecturaPlanilla } from "@/lib/ia/leer-planilla";
import {
  AYUDA_MODO,
  buscarEmpleado,
  buscarMovilSeguro,
  calcularKm,
  horasPorPersona,
  minutosEntre,
  NOMBRE_BLOQUE,
  NOMBRE_MODO,
  normalizarHora,
  normalizarKm,
  normalizarMochila,
  revisarPlanilla,
  textoDuracion,
  textoExtra,
  textoHoras,
  TIPOS_BLOQUE,
  type ContextoRevision,
  type ModoPlanilla,
  type PlanillaEntrada,
  type TipoBloque,
} from "@/lib/planillas";
import type { NombreEmpleado, Planilla } from "@/lib/tipos";

// ---------------------------------------------------------------------------
// Estado del formulario (todo como texto, como se escribe)
// ---------------------------------------------------------------------------

type BloqueForm = {
  usado: boolean;
  hora_entrada: string;
  hora_salida: string;
  km_inicio: string;
  km_fin: string;
  destinos: string;
  camarografo: string;
  /** Empleado de la lista ("" = solo el nombre escrito, sin vincular). */
  empleado_id: string;
};

export type FormPlanilla = {
  ubicacion_id: string;
  fecha: string;
  cliente: string;
  patente_planilla: string;
  /** Número de mochila (el del redondel); se guarda en `movil_planilla`. */
  mochila: string;
  chofer_id: string;
  modo: ModoPlanilla;
  tarifa_km: string;
  observaciones: string;
  bloques: Record<TipoBloque, BloqueForm>;
};

export type MovilElegible = { id: string; codigo: string; patente: string | null; dominio: string | null };

const bloqueVacio = (): BloqueForm => ({
  usado: false,
  hora_entrada: "",
  hora_salida: "",
  km_inicio: "",
  km_fin: "",
  destinos: "",
  camarografo: "",
  empleado_id: "",
});

const miles = (n: number) => n.toLocaleString("es-AR");
/** El estilo de campo sin color de fondo ni borde (cada campo pone el suyo según su estado). */
const BASE_CAMPO = claseCampo.replace("bg-white", "").replace("ring-1 ring-zinc-200", "");

/** Formulario a partir de lo que leyó la IA. Devuelve también los campos dudosos. */
export function formDesdeLectura(
  lectura: LecturaPlanilla | null,
  moviles: MovilElegible[],
  empleados: NombreEmpleado[],
): { form: FormPlanilla; dudosos: string[] } {
  const bloques = { lapegue: bloqueVacio(), camara1: bloqueVacio(), camara2: bloqueVacio() };
  if (!lectura) {
    bloques.camara1.usado = true;
    return {
      form: {
        ubicacion_id: "",
        fecha: "",
        cliente: "",
        patente_planilla: "",
        mochila: "",
        chofer_id: "",
        modo: "por_turno",
        tarifa_km: "",
        observaciones: "",
        bloques,
      },
      dudosos: [],
    };
  }
  const dudosos = [...lectura.dudosos];
  for (const tipo of TIPOS_BLOQUE) {
    const b = lectura.bloques[tipo];
    if (!b) continue;
    // La IA devuelve el nombre completo de la lista si reconoce al empleado.
    const empleado = buscarEmpleado(b.camarografo, empleados);
    if (b.camarografo && !empleado) dudosos.push(`${tipo}.camarografo`);
    bloques[tipo] = {
      usado: true,
      hora_entrada: b.hora_entrada ?? "",
      hora_salida: b.hora_salida ?? "",
      km_inicio: b.km_inicio != null ? String(b.km_inicio) : "",
      km_fin: b.km_fin != null ? String(b.km_fin) : "",
      destinos: b.destinos.join("\n"),
      camarografo: empleado?.nombre ?? b.camarografo ?? "",
      empleado_id: empleado?.id ?? "",
    };
  }
  // El móvil sale SIEMPRE de la patente (no del número de móvil escrito al lado).
  const { movil, seguro } = buscarMovilSeguro(lectura.patente, moviles);
  if (!movil || !seguro || dudosos.includes("patente")) dudosos.push("ubicacion_id");
  if (lectura.chofer && !buscarEmpleado(lectura.chofer, empleados)) dudosos.push("chofer");
  return {
    form: {
      ubicacion_id: movil?.id ?? "",
      fecha: lectura.fecha ?? "",
      cliente: lectura.cliente ?? "",
      patente_planilla: lectura.patente ?? "",
      mochila: lectura.mochila ?? "",
      chofer_id: buscarEmpleado(lectura.chofer, empleados)?.id ?? "",
      modo: "por_turno",
      tarifa_km: "",
      observaciones: lectura.observaciones ?? "",
      bloques,
    },
    dudosos,
  };
}

/** Formulario a partir de una planilla guardada (para corregirla). */
export function formDesdePlanilla(p: Planilla): FormPlanilla {
  const bloques = { lapegue: bloqueVacio(), camara1: bloqueVacio(), camara2: bloqueVacio() };
  for (const b of p.bloques) {
    bloques[b.tipo] = {
      usado: true,
      hora_entrada: b.hora_entrada ?? "",
      hora_salida: b.hora_salida ?? "",
      km_inicio: b.km_inicio != null ? String(b.km_inicio) : "",
      km_fin: b.km_fin != null ? String(b.km_fin) : "",
      destinos: b.destinos.join("\n"),
      camarografo: b.camarografo ?? "",
      empleado_id: b.empleado_id ?? "",
    };
  }
  return {
    ubicacion_id: p.ubicacion.id,
    fecha: p.fecha,
    cliente: p.cliente ?? "",
    patente_planilla: p.patente_planilla ?? "",
    mochila: p.movil_planilla ?? "",
    chofer_id: p.chofer_id ?? "",
    modo: p.modo,
    tarifa_km: p.tarifa_km != null ? String(p.tarifa_km) : "",
    observaciones: p.observaciones ?? "",
    bloques,
  };
}

const texto = (v: string) => (v.trim() ? v.trim() : null);

function aEntrada(f: FormPlanilla): PlanillaEntrada {
  return {
    ubicacion_id: f.ubicacion_id || null,
    fecha: f.fecha || null,
    cliente: texto(f.cliente),
    patente_planilla: texto(f.patente_planilla),
    movil_planilla: normalizarMochila(f.mochila),
    chofer_id: f.chofer_id || null,
    modo: f.modo,
    // El valor del km adicional ya no se carga por planilla (está protegido en Supabase).
    tarifa_km: null,
    observaciones: texto(f.observaciones),
    bloques: TIPOS_BLOQUE.filter((t) => f.bloques[t].usado).map((tipo) => {
      const b = f.bloques[tipo];
      return {
        tipo,
        hora_entrada: normalizarHora(b.hora_entrada),
        hora_salida: normalizarHora(b.hora_salida),
        km_inicio: normalizarKm(b.km_inicio),
        km_fin: normalizarKm(b.km_fin),
        destinos: b.destinos
          .split(/\n|\s\/\s/)
          .map((d) => d.trim())
          .filter(Boolean),
        camarografo: texto(b.camarografo),
        empleado_id: b.camarografo.trim() && b.empleado_id ? b.empleado_id : null,
      };
    }),
  };
}

// ---------------------------------------------------------------------------
// Formulario
// ---------------------------------------------------------------------------

export function FormularioPlanilla({
  inicial,
  dudosos: dudososIniciales = [],
  lectura,
  aviso,
  moviles,
  empleados,
  puedeCrearEmpleados = false,
  cubiertos,
  hoy,
  fotos,
  rutas,
  id,
  alGuardar,
  alDescartar,
  alEditarFoto,
}: {
  inicial: FormPlanilla;
  dudosos?: string[];
  /** Lo que leyó la IA (se guarda con la planilla y sirve para comparar). */
  lectura?: LecturaPlanilla | null;
  /** Mensaje si la IA no pudo leerla. */
  aviso?: string | null;
  moviles: MovilElegible[];
  empleados: NombreEmpleado[];
  /** Si puede dar de alta un empleado que no está en la lista (administradores). */
  puedeCrearEmpleados?: boolean;
  cubiertos: number;
  hoy: string;
  /** URLs para ver las fotos. */
  fotos: string[];
  /** Rutas de las fotos en Storage (se guardan con la planilla). */
  rutas: string[];
  /** Si viene, se corrige una planilla guardada. */
  id?: string;
  alGuardar: (id: string) => void;
  alDescartar?: () => void;
  /** Recortar o girar la foto antes de guardar (devuelve un texto si falló). */
  alEditarFoto?: (indice: number, archivo: File) => Promise<string | null | void>;
}) {
  const [f, setF] = useState(inicial);
  const [tocados, setTocados] = useState<Set<string>>(() => new Set());
  const [contexto, setContexto] = useState<{ anterior: { fecha: string; km: number } | null; existente: string | null }>({
    anterior: null,
    existente: null,
  });
  const [confirmaDuplicado, setConfirmaDuplicado] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const dudosos = useMemo(() => new Set(dudososIniciales), [dudososIniciales]);
  // Empleados creados desde acá: se ven enseguida, antes de que se recargue la lista.
  const [nuevos, setNuevos] = useState<NombreEmpleado[]>([]);
  const lista = useMemo(
    () =>
      [...empleados, ...nuevos.filter((n) => !empleados.some((e) => e.id === n.id))].sort((a, b) =>
        a.nombre.localeCompare(b.nombre, "es"),
      ),
    [empleados, nuevos],
  );
  const sumarEmpleado = (e: NombreEmpleado) => setNuevos((v) => [...v, e]);
  // El chofer que leyó la IA (si no es de la lista, se muestra para elegirlo o crearlo).
  const [choferEscrito, setChoferEscrito] = useState(lectura?.chofer ?? "");

  // Km de la planilla anterior y si ya hay otra ese día.
  useEffect(() => {
    if (!f.ubicacion_id || !/^\d{4}-\d{2}-\d{2}$/.test(f.fecha)) return;
    let vigente = true;
    contextoPlanilla(f.ubicacion_id, f.fecha, id).then((c) => {
      if (vigente) setContexto(c);
    });
    return () => {
      vigente = false;
    };
  }, [f.ubicacion_id, f.fecha, id]);

  const entrada = aEntrada(f);
  const escritos: ContextoRevision["escritos"] = {};
  if (lectura) {
    for (const t of TIPOS_BLOQUE) {
      const b = lectura.bloques[t];
      if (b) escritos[t] = { total: b.km_total_escrito, exceso: b.km_exceso_escrito };
    }
  }
  const tieneContexto = Boolean(f.ubicacion_id && f.fecha);
  const avisos = revisarPlanilla(entrada, {
    hoy,
    cubiertos,
    anterior: tieneContexto ? contexto.anterior : null,
    existente: tieneContexto && Boolean(contexto.existente),
    escritos,
  });
  const errores = avisos.filter((a) => a.nivel === "error");
  const camposError = new Set(errores.map((a) => a.campo).filter(Boolean));
  const camposAviso = new Set(avisos.filter((a) => a.nivel === "aviso").map((a) => a.campo).filter(Boolean));
  const km = calcularKm(entrada.bloques, f.modo, cubiertos);
  const horas = horasPorPersona(entrada.bloques, (id) => empleados.find((e) => e.id === id)?.nombre);
  const extraTotal = horas.reduce((s, h) => s + h.extra, 0);
  const hayDuplicado = tieneContexto && Boolean(contexto.existente);

  function cambiar(campo: keyof Omit<FormPlanilla, "bloques">, valor: string) {
    setF((v) => ({ ...v, [campo]: valor }));
    setTocados((t) => new Set(t).add(campo));
  }
  function cambiarBloque(tipo: TipoBloque, campo: keyof BloqueForm, valor: string | boolean) {
    setF((v) => ({ ...v, bloques: { ...v.bloques, [tipo]: { ...v.bloques[tipo], [campo]: valor } } }));
    setTocados((t) => new Set(t).add(`${tipo}.${campo}`));
  }
  function elegirCamarografo(tipo: TipoBloque, { empleadoId, texto }: ValorEmpleado) {
    setF((v) => ({ ...v, bloques: { ...v.bloques, [tipo]: { ...v.bloques[tipo], camarografo: texto, empleado_id: empleadoId } } }));
    setTocados((t) => new Set(t).add(`${tipo}.camarografo`));
  }
  function elegirChofer({ empleadoId, texto }: ValorEmpleado) {
    setF((v) => ({ ...v, chofer_id: empleadoId }));
    setChoferEscrito(texto);
    setTocados((t) => new Set(t).add("chofer"));
  }

  /** Clase del campo: rojo si tiene un error, amarillo si hay que mirarlo. */
  function clase(campo: string, extra = "") {
    const amarillo = (dudosos.has(campo) && !tocados.has(campo)) || camposAviso.has(campo);
    const estado = camposError.has(campo)
      ? "bg-marca-50/40 ring-2 ring-marca-500"
      : amarillo
        ? "bg-amber-50 ring-2 ring-amber-400"
        : "bg-white ring-1 ring-zinc-200";
    return `${BASE_CAMPO} ${estado} ${extra}`;
  }

  function guardar() {
    setError(null);
    if (errores.length) return setError(errores[0].texto);
    if (hayDuplicado && !confirmaDuplicado) return setError("Confirmá que es una segunda planilla del mismo día.");
    if (id && !motivo.trim()) return setError("Contá brevemente qué corregiste.");
    iniciar(async () => {
      const r = await guardarPlanilla(entrada, {
        id,
        fotos: rutas,
        duplicado: confirmaDuplicado,
        motivo: id ? motivo.trim() : undefined,
        lectura: id ? undefined : (lectura ?? undefined),
      });
      if ("id" in r) return alGuardar(r.id);
      if ("duplicada" in r) {
        setContexto((c) => ({ ...c, existente: r.duplicada ?? "otra" }));
        return setError("Ya hay una planilla de este móvil para este día. Si es otra planilla, confirmalo abajo.");
      }
      setError(r.error);
    });
  }

  const autos = moviles.filter((m) => m.codigo.startsWith("Auto"));
  const otros = moviles.filter((m) => !m.codigo.startsWith("Auto"));
  const hayDudosos = dudososIniciales.length > 0;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start lg:gap-6">
      <div className="lg:sticky lg:top-6">
        <VisorFoto fotos={fotos} alEditar={alEditarFoto} />
      </div>

      <div className="space-y-4">
        {aviso && (
          <p className="flex gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            {aviso}
          </p>
        )}
        {!aviso && lectura && (
          <p className="flex gap-2 rounded-2xl bg-white px-4 py-3 text-sm text-zinc-600">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-marca-600" aria-hidden />
            <span>
              La IA completó los datos. Comparalos con la foto
              {hayDudosos && (
                <>
                  ; los campos en <span className="rounded bg-amber-100 px-1 font-semibold text-amber-900">amarillo</span> son los que
                  no pudo leer con seguridad
                </>
              )}
              .
            </span>
          </p>
        )}

        {/* Encabezado de la planilla */}
        <Tarjeta className="p-4 lg:p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <div className="flex gap-2">
                <div className="min-w-0 flex-1">
                  <label htmlFor="pl-movil" className={claseEtiqueta}>
                    Móvil
                  </label>
                  <select id="pl-movil" value={f.ubicacion_id} onChange={(e) => cambiar("ubicacion_id", e.target.value)} className={clase("ubicacion_id")}>
                    <option value="">Elegí el móvil…</option>
                    <optgroup label="Autos">
                      {autos.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.codigo}
                          {m.patente ? ` · ${m.patente}` : ""}
                        </option>
                      ))}
                    </optgroup>
                    {otros.length > 0 && (
                      <optgroup label="Móviles">
                        {otros.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.codigo}
                            {m.patente ? ` · ${m.patente}` : ""}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>
                <div className="w-24 shrink-0">
                  <label htmlFor="pl-mochila" className={claseEtiqueta}>
                    Mochila
                  </label>
                  <input
                    id="pl-mochila"
                    value={f.mochila}
                    onChange={(e) => cambiar("mochila", e.target.value.replace(/\D/g, "").slice(0, 4))}
                    className={clase("mochila", "text-center tabular-nums")}
                    inputMode="numeric"
                    placeholder="N°"
                    autoComplete="off"
                  />
                </div>
              </div>
              {f.patente_planilla && <p className="mt-1.5 text-xs text-zinc-500">En la planilla: patente {f.patente_planilla}</p>}
            </div>
            <div>
              <label htmlFor="pl-fecha" className={claseEtiqueta}>
                Fecha
              </label>
              <CampoFecha id="pl-fecha" max={hoy} value={f.fecha} onChange={(fecha) => cambiar("fecha", fecha)} className={clase("fecha")} />
            </div>
            <div>
              <label htmlFor="pl-cliente" className={claseEtiqueta}>
                Servicio para
              </label>
              <input id="pl-cliente" value={f.cliente} onChange={(e) => cambiar("cliente", e.target.value)} className={clase("cliente")} placeholder="Cliente" maxLength={200} />
            </div>
            <div>
              <label htmlFor="pl-chofer" className={claseEtiqueta}>
                Chofer <span className="font-normal text-zinc-400">(opcional)</span>
              </label>
              <SelectorEmpleado
                id="pl-chofer"
                empleados={lista}
                valor={{ empleadoId: f.chofer_id, texto: f.chofer_id ? "" : choferEscrito }}
                escrito={lectura?.chofer}
                onChange={elegirChofer}
                puedeCrear={puedeCrearEmpleados}
                alCrear={sumarEmpleado}
                className={clase("chofer")}
                placeholder="Sin dato"
                sinVincular={false}
              />
            </div>
          </div>

          <fieldset className="mt-4">
            <legend className={claseEtiqueta}>Cómo se calculan los km excedidos</legend>
            <div className="grid grid-cols-2 gap-1 rounded-2xl bg-zinc-100 p-1">
              {(["por_turno", "todo_junto"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => cambiar("modo", m)}
                  aria-pressed={f.modo === m}
                  className={`h-10 rounded-xl text-sm font-semibold transition ${f.modo === m ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-500 hover:text-zinc-800"}`}
                >
                  {NOMBRE_MODO[m]}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-zinc-500">
              {AYUDA_MODO[f.modo]} Cubiertos: {cubiertos} km{f.modo === "por_turno" ? " por turno" : ""}.
            </p>
          </fieldset>
        </Tarjeta>

        {/* Turnos */}
        {TIPOS_BLOQUE.map((tipo) => {
          const b = f.bloques[tipo];
          const calc = km.bloques.find((x) => x.tipo === tipo);
          const escrito = escritos[tipo];
          const duracion = minutosEntre(normalizarHora(b.hora_entrada), normalizarHora(b.hora_salida));
          return (
            <Tarjeta key={tipo} className="p-4 lg:p-5">
              <label className="flex cursor-pointer items-center justify-between gap-3">
                <span className="text-base font-bold tracking-tight">{NOMBRE_BLOQUE[tipo]}</span>
                <span className="flex items-center gap-2 text-sm text-zinc-500">
                  {b.usado ? "Se usó" : "No se usó"}
                  <input
                    type="checkbox"
                    checked={b.usado}
                    onChange={(e) => cambiarBloque(tipo, "usado", e.target.checked)}
                    className="peer sr-only"
                  />
                  <span className="relative h-6 w-11 rounded-full bg-zinc-300 transition peer-checked:bg-zinc-900 peer-focus-visible:ring-2 peer-focus-visible:ring-zinc-900 peer-focus-visible:ring-offset-2 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-5" />
                </span>
              </label>

              {b.usado && (
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor={`${tipo}-he`} className={claseEtiqueta}>
                      Hora entrada
                    </label>
                    <CampoHora id={`${tipo}-he`} value={b.hora_entrada} onChange={(hora) => cambiarBloque(tipo, "hora_entrada", hora)} className={clase(`${tipo}.hora_entrada`)} />
                  </div>
                  <div>
                    <label htmlFor={`${tipo}-hs`} className={claseEtiqueta}>
                      Hora salida
                    </label>
                    <CampoHora id={`${tipo}-hs`} value={b.hora_salida} onChange={(hora) => cambiarBloque(tipo, "hora_salida", hora)} className={clase(`${tipo}.hora_salida`)} />
                  </div>
                  <div>
                    <label htmlFor={`${tipo}-ki`} className={claseEtiqueta}>
                      KM inicio
                    </label>
                    <input id={`${tipo}-ki`} inputMode="numeric" autoComplete="off" value={b.km_inicio} onChange={(e) => cambiarBloque(tipo, "km_inicio", e.target.value)} className={clase(`${tipo}.km_inicio`, "tabular-nums")} placeholder="139497" />
                  </div>
                  <div>
                    <label htmlFor={`${tipo}-kf`} className={claseEtiqueta}>
                      KM fin
                    </label>
                    <input id={`${tipo}-kf`} inputMode="numeric" autoComplete="off" value={b.km_fin} onChange={(e) => cambiarBloque(tipo, "km_fin", e.target.value)} className={clase(`${tipo}.km_fin`, "tabular-nums")} placeholder="139620" />
                  </div>

                  <div className="col-span-2 flex flex-wrap items-center gap-x-5 gap-y-1 rounded-2xl bg-zinc-50 px-4 py-3 text-sm">
                    <span>
                      <span className="text-zinc-500">KM TOT </span>
                      <b className="tabular-nums">{calc?.total != null ? miles(calc.total) : "—"}</b>
                    </span>
                    {f.modo === "por_turno" && (
                      <span>
                        <span className="text-zinc-500">KM EXC {cubiertos} </span>
                        <b className={`tabular-nums ${calc?.exceso ? "text-marca-700" : ""}`}>{calc?.exceso != null ? miles(calc.exceso) : "—"}</b>
                      </span>
                    )}
                    {duracion != null && <span className="text-zinc-500">{textoDuracion(duracion)}</span>}
                    {escrito && (escrito.total != null || escrito.exceso != null) && (
                      <span className="text-xs text-zinc-400">
                        En la planilla: {escrito.total ?? "—"} / {escrito.exceso ?? "—"}
                      </span>
                    )}
                  </div>

                  <div className="col-span-2">
                    <label htmlFor={`${tipo}-cam`} className={claseEtiqueta}>
                      Camarógrafo
                    </label>
                    <SelectorEmpleado
                      id={`${tipo}-cam`}
                      empleados={lista}
                      valor={{ empleadoId: b.empleado_id, texto: b.camarografo }}
                      escrito={lectura?.bloques[tipo]?.camarografo}
                      onChange={(v) => elegirCamarografo(tipo, v)}
                      puedeCrear={puedeCrearEmpleados}
                      alCrear={sumarEmpleado}
                      className={clase(`${tipo}.camarografo`)}
                      placeholder="Elegí el camarógrafo…"
                    />
                  </div>
                  <div className="col-span-2">
                    <label htmlFor={`${tipo}-dest`} className={claseEtiqueta}>
                      Destinos <span className="font-normal text-zinc-400">(uno por renglón)</span>
                    </label>
                    <textarea
                      id={`${tipo}-dest`}
                      rows={Math.min(6, Math.max(2, b.destinos.split("\n").length))}
                      value={b.destinos}
                      onChange={(e) => cambiarBloque(tipo, "destinos", e.target.value)}
                      className={clase(`${tipo}.destinos`, "h-auto py-3 leading-relaxed")}
                    />
                  </div>
                </div>
              )}
            </Tarjeta>
          );
        })}

        {/* Observaciones y totales */}
        <Tarjeta className="p-4 lg:p-5">
          <label htmlFor="pl-obs" className={claseEtiqueta}>
            Observaciones
          </label>
          <textarea id="pl-obs" rows={2} value={f.observaciones} onChange={(e) => cambiar("observaciones", e.target.value)} className={clase("observaciones", "h-auto py-3")} maxLength={2000} />

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl bg-zinc-50 px-4 py-3">
              <p className="text-xs text-zinc-500">Km del día</p>
              <p className="text-2xl font-bold tabular-nums">{miles(km.total)}</p>
            </div>
            <div className={`rounded-2xl px-4 py-3 ${km.exceso ? "bg-marca-50 text-marca-800" : "bg-zinc-50"}`}>
              <p className="text-xs opacity-70">Km excedidos</p>
              <p className="text-2xl font-bold tabular-nums">{miles(km.exceso)}</p>
            </div>
            <div className={`col-span-2 rounded-2xl px-4 py-3 sm:col-span-1 ${extraTotal ? "bg-amber-100 text-amber-950" : "bg-zinc-50"}`}>
              <p className="text-xs opacity-70">Horas extra (más de 8 h)</p>
              <p className="text-2xl font-bold tabular-nums">{extraTotal ? textoExtra(extraTotal) : "0"}</p>
              {horas
                .filter((h) => h.extra)
                .map((h) => (
                  <p key={h.clave} className="truncate text-xs">
                    {h.nombre}: {textoHoras(h.minutos)}
                  </p>
                ))}
            </div>
          </div>
        </Tarjeta>

        {/* Controles y guardar */}
        {avisos.length > 0 && (
          <ul className="space-y-1.5">
            {avisos.map((a, i) => (
              <li
                key={i}
                className={`flex gap-2 rounded-2xl px-4 py-2.5 text-sm ${a.nivel === "error" ? "bg-marca-50 text-marca-800" : "bg-amber-50 text-amber-900"}`}
              >
                {a.nivel === "error" ? <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> : <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />}
                {a.texto}
              </li>
            ))}
          </ul>
        )}
        {avisos.length === 0 && (
          <p className="flex items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
            <CheckCircle2 className="size-4" aria-hidden />
            Las cuentas dan bien.
          </p>
        )}

        {hayDuplicado && (
          <label className="flex cursor-pointer gap-3 rounded-2xl bg-white px-4 py-3 text-sm ring-1 ring-amber-300">
            <input type="checkbox" checked={confirmaDuplicado} onChange={(e) => setConfirmaDuplicado(e.target.checked)} className="mt-0.5 size-4 accent-zinc-900" />
            <span>
              <b>Ya hay una planilla de este móvil para este día.</b> Es otra planilla distinta: guardarla igual.
              {contexto.existente && contexto.existente !== "otra" && (
                <>
                  {" "}
                  <a href={`/planillas/${contexto.existente}`} target="_blank" rel="noreferrer" className="font-semibold text-marca-700 underline">
                    Ver la que ya está
                  </a>
                </>
              )}
            </span>
          </label>
        )}

        {id && (
          <div>
            <label htmlFor="pl-motivo" className={claseEtiqueta}>
              ¿Qué corregiste?
            </label>
            <input id="pl-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} className={claseCampo} maxLength={500} placeholder="Ej.: el km final estaba mal leído" />
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-2xl bg-marca-50 px-4 py-3 text-sm font-semibold text-marca-800">
            {error}
          </p>
        )}

        <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-10 flex gap-2.5 rounded-full bg-zinc-100/80 py-2 backdrop-blur md:bottom-4">
          {alDescartar && (
            <button type="button" onClick={alDescartar} className={clasesBoton("blanco")} disabled={pendiente}>
              Descartar
            </button>
          )}
          <button type="button" onClick={guardar} className={`${clasesBoton("rojo")} flex-1`} disabled={pendiente || errores.length > 0}>
            {pendiente ? "Guardando…" : id ? "Guardar corrección" : "Confirmar y guardar"}
          </button>
        </div>
      </div>
    </div>
  );
}
