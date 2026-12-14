"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { AlertTriangle, CheckCircle2, ExternalLink, FileText, Sparkles, UserCheck } from "lucide-react";
import { guardarMulta, proponerResponsableMulta, type EntradaMulta } from "@/app/(app)/multas/acciones";
import { VisorFoto } from "@/components/planillas/visor-foto";
import { clasesBoton, claseCampo, claseEtiqueta, Tarjeta } from "@/components/ui";
import type { LecturaMulta } from "@/lib/ia/leer-multa";
import { ESTADOS_MULTA, NOMBRE_ESTADO_MULTA, type EstadoMulta, type Propuesta } from "@/lib/multas";
import { buscarMovil } from "@/lib/planillas";
import type { Multa } from "@/lib/tipos";

export type FormMulta = {
  ubicacion_id: string;
  dominio: string;
  fecha: string;
  hora: string;
  numero_acta: string;
  organismo: string;
  lugar: string;
  infraccion: string;
  monto: string;
  vencimiento: string;
  empleado_id: string;
  estado: EstadoMulta;
  notas: string;
};

type Movil = { id: string; codigo: string; patente: string | null; dominio: string | null };
type Empleado = { id: string; nombre: string; activo: boolean };

const BASE_CAMPO = claseCampo.replace("bg-white", "").replace("ring-1 ring-zinc-200", "");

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
      organismo: l?.organismo ?? "",
      lugar: l?.lugar ?? "",
      infraccion: l?.infraccion ?? "",
      monto: l?.monto != null ? String(l.monto).replace(".", ",") : "",
      vencimiento: l?.vencimiento ?? "",
      empleado_id: "",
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
    organismo: m.organismo ?? "",
    lugar: m.lugar ?? "",
    infraccion: m.infraccion ?? "",
    monto: m.monto != null ? String(m.monto).replace(".", ",") : "",
    vencimiento: m.vencimiento ?? "",
    empleado_id: m.empleado_id ?? "",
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
export function FormularioMulta({
  inicial,
  dudosos: dudososIniciales = [],
  lectura,
  aviso,
  moviles,
  empleados,
  hoy,
  archivos,
  rutas,
  id,
  planillaInicial,
  alGuardar,
  alDescartar,
}: {
  inicial: FormMulta;
  dudosos?: string[];
  lectura?: LecturaMulta | null;
  aviso?: string | null;
  moviles: Movil[];
  empleados: Empleado[];
  hoy: string;
  archivos: { url: string; pdf: boolean }[];
  rutas: string[];
  id?: string;
  planillaInicial?: string | null;
  alGuardar: (id: string) => void;
  alDescartar?: () => void;
}) {
  const [f, setF] = useState(inicial);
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
      // Si todavía no se eligió a nadie, se propone el primero que es empleado.
      const primero = p?.candidatos.find((c) => c.empleado_id);
      if (primero?.empleado_id) setF((v) => (v.empleado_id || id ? v : { ...v, empleado_id: primero.empleado_id! }));
    });
    return () => {
      vigente = false;
    };
  }, [f.ubicacion_id, f.fecha, hora, id]);

  function cambiar(campo: keyof FormMulta, valor: string) {
    setF((v) => ({ ...v, [campo]: valor }));
    setTocados((t) => new Set(t).add(campo));
  }

  function clase(campo: string, extra = "") {
    const amarillo = dudosos.has(campo) && !tocados.has(campo);
    return `${BASE_CAMPO} ${amarillo ? "bg-amber-50 ring-2 ring-amber-400" : "bg-white ring-1 ring-zinc-200"} ${extra}`;
  }

  function guardar() {
    setError(null);
    if (!f.fecha) return setError("Falta la fecha de la infracción.");
    if (f.fecha > hoy) return setError("La fecha de la infracción no puede ser posterior a hoy.");
    if (!f.ubicacion_id) return setError("Elegí el móvil.");
    const monto = leerMonto(f.monto);
    if (monto === undefined) return setError("El monto no es válido.");
    const entrada: EntradaMulta = {
      ubicacion_id: f.ubicacion_id || null,
      dominio: texto(f.dominio)?.toUpperCase().replace(/[\s.-]/g, "") ?? null,
      fecha: f.fecha,
      hora,
      numero_acta: texto(f.numero_acta),
      organismo: texto(f.organismo),
      lugar: texto(f.lugar),
      infraccion: texto(f.infraccion),
      monto,
      vencimiento: f.vencimiento || null,
      planilla_id: propuesta?.planilla?.id ?? planillaInicial ?? null,
      empleado_id: f.empleado_id || null,
      estado: f.estado,
      notas: texto(f.notas),
    };
    iniciar(async () => {
      const r = await guardarMulta(entrada, { id, archivos: rutas, lectura: id ? undefined : (lectura ?? undefined) });
      if ("id" in r) alGuardar(r.id);
      else setError(r.error);
    });
  }

  const fotos = archivos.filter((a) => !a.pdf).map((a) => a.url);
  const pdfs = archivos.filter((a) => a.pdf);
  const responsable = empleados.find((e) => e.id === f.empleado_id);

  const campo = (nombre: keyof FormMulta, etiqueta: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label htmlFor={`mu-${nombre}`} className={claseEtiqueta}>
        {etiqueta}
      </label>
      <input id={`mu-${nombre}`} value={f[nombre]} onChange={(e) => cambiar(nombre, e.target.value)} className={clase(nombre)} {...props} />
    </div>
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start lg:gap-6">
      <div className="space-y-3 lg:sticky lg:top-6">
        {pdfs.map((p, i) => (
          <div key={p.url} className="overflow-hidden rounded-3xl bg-white">
            <iframe src={p.url} title={`PDF de la multa ${i + 1}`} className="hidden h-[70vh] w-full lg:block" />
            <a href={p.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 px-4 py-3 text-sm font-semibold text-marca-700">
              <FileText className="size-4" aria-hidden />
              Abrir el PDF{pdfs.length > 1 ? ` ${i + 1}` : ""}
              <ExternalLink className="size-3.5" aria-hidden />
            </a>
          </div>
        ))}
        {(fotos.length > 0 || pdfs.length === 0) && <VisorFoto fotos={fotos} />}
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
            {campo("numero_acta", "N° de acta", { maxLength: 60, autoComplete: "off" })}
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
                    const elegido = c.empleado_id != null && c.empleado_id === f.empleado_id;
                    return (
                      <li key={c.empleado_id ?? c.nombre}>
                        <button
                          type="button"
                          disabled={!c.empleado_id}
                          onClick={() => c.empleado_id && cambiar("empleado_id", c.empleado_id)}
                          className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left ring-1 transition ${
                            elegido ? "bg-zinc-900 text-white ring-zinc-900" : "bg-white ring-zinc-200 hover:bg-zinc-50 disabled:opacity-70 disabled:hover:bg-white"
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
            <label htmlFor="mu-empleado" className={claseEtiqueta}>
              Responsable
            </label>
            <select id="mu-empleado" value={f.empleado_id} onChange={(e) => cambiar("empleado_id", e.target.value)} className={clase("empleado_id")}>
              <option value="">Sin asignar</option>
              {empleados
                .filter((e) => e.activo || e.id === f.empleado_id)
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nombre}
                    {e.activo ? "" : " (inactivo)"}
                  </option>
                ))}
            </select>
            {responsable && <p className="mt-1.5 text-xs text-zinc-500">Se asigna a {responsable.nombre}.</p>}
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
                className={`h-10 rounded-full px-4 text-sm font-semibold ring-1 transition ${f.estado === e ? "bg-zinc-900 text-white ring-zinc-900" : "bg-white text-zinc-700 ring-zinc-200 hover:bg-zinc-50"}`}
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

        <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-10 flex gap-2.5 rounded-full bg-zinc-100/80 py-2 backdrop-blur md:bottom-4">
          {alDescartar && (
            <button type="button" onClick={alDescartar} className={clasesBoton("blanco")} disabled={pendiente}>
              Descartar
            </button>
          )}
          <button type="button" onClick={guardar} className={`${clasesBoton("rojo")} flex-1`} disabled={pendiente}>
            {pendiente ? "Guardando…" : id ? "Guardar cambios" : "Guardar multa"}
          </button>
        </div>
      </div>
    </div>
  );
}
