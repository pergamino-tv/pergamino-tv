"use client";

import { useActionState, useState } from "react";
import { CircleDot, Gauge, Trash2, Wrench } from "lucide-react";
import { borrarMantenimiento, guardarMantenimiento, type EstadoMantenimiento } from "@/app/(app)/ubicaciones/acciones";
import { CampoFecha } from "@/components/campo-fecha";
import { clasesBoton, claseCampo, claseEtiqueta, Tarjeta } from "@/components/ui";
import { AYUDA_MANTENIMIENTO, NOMBRE_MANTENIMIENTO, TIPOS_MANTENIMIENTO, type Mantenimiento, type TipoMantenimiento } from "@/lib/mantenimiento";

const ICONO: Record<TipoMantenimiento, typeof Gauge> = { service: Gauge, neumaticos: CircleDot, reparacion: Wrench };

const miles = (n: number) => n.toLocaleString("es-AR");

function Campo({ etiqueta, ayuda, children }: { etiqueta: string; ayuda?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className={claseEtiqueta}>{etiqueta}</span>
      {children}
      {ayuda && <span className="mt-1 block text-xs text-zinc-500">{ayuda}</span>}
    </label>
  );
}

function MensajeError({ estado }: { estado: EstadoMantenimiento }) {
  if (!estado.error) return null;
  return (
    <p role="alert" className="rounded-2xl bg-marca-50 px-4 py-3 text-sm text-marca-700">
      {estado.error}
    </p>
  );
}

/** Alta o edición de un service, cambio de cubiertas o reparación de un móvil. */
export function FormularioMantenimiento({
  idMovil,
  registro,
  tipoInicial = "service",
  marcarHecho = false,
  hoy,
  kmPlanilla,
}: {
  idMovil: string;
  registro?: Mantenimiento;
  tipoInicial?: TipoMantenimiento;
  /** Viene de "Marcar hecho": el pendiente se abre ya como hecho hoy. */
  marcarHecho?: boolean;
  hoy: string;
  /** El último km de las planillas (de ayuda para el campo de km). */
  kmPlanilla: number | null;
}) {
  const [estado, accion, guardando] = useActionState(guardarMantenimiento, {});
  const [tipo, setTipo] = useState<TipoMantenimiento>(registro?.tipo ?? tipoInicial);
  const [pendiente, setPendiente] = useState(registro ? !registro.fecha && !marcarHecho : false);
  const fechaInicial = registro?.fecha ? registro.fecha.slice(0, 10) : marcarHecho || !registro ? hoy : "";

  return (
    <form action={accion} className="space-y-4">
      <input type="hidden" name="ubicacion_id" value={idMovil} />
      {registro && <input type="hidden" name="id" value={registro.id} />}

      <Tarjeta className="space-y-4 p-5 lg:p-6">
        <fieldset>
          <legend className={claseEtiqueta}>Qué se hizo</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {TIPOS_MANTENIMIENTO.map((t) => {
              const Icono = ICONO[t];
              return (
                <label
                  key={t}
                  className="flex cursor-pointer items-start gap-3 rounded-2xl bg-white/60 p-3 ring-1 ring-zinc-200 transition has-checked:bg-zinc-900 has-checked:text-white has-checked:ring-zinc-900 has-focus-visible:ring-2"
                >
                  <input type="radio" name="tipo" value={t} checked={tipo === t} onChange={() => setTipo(t)} className="sr-only" />
                  <Icono className="mt-0.5 size-5 shrink-0" aria-hidden />
                  <span className="min-w-0">
                    <span className="block font-semibold">{NOMBRE_MANTENIMIENTO[t]}</span>
                    <span className="block text-xs opacity-70">{AYUDA_MANTENIMIENTO[t]}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <label className="flex items-center gap-3 text-[15px]">
          <input type="checkbox" name="pendiente" checked={pendiente} onChange={(e) => setPendiente(e.target.checked)} className="size-5 shrink-0 accent-marca-600" />
          <span>
            Todavía no se hizo <span className="text-sm text-zinc-500">(queda como pendiente)</span>
          </span>
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          {!pendiente && (
            <div>
              <Campo etiqueta="Fecha">
                <CampoFecha name="fecha" defaultValue={fechaInicial} max={hoy} required className={claseCampo} />
              </Campo>
              <label className="mt-2 flex items-center gap-2 text-sm text-zinc-600">
                <input type="checkbox" name="solo_mes" defaultChecked={registro?.solo_mes ?? false} className="size-4 shrink-0 accent-marca-600" />
                Solo sé el mes
              </label>
            </div>
          )}
          <Campo etiqueta="Kilometraje" ayuda={kmPlanilla != null ? `Última planilla: ${miles(kmPlanilla)} km` : "Opcional"}>
            <input
              name="km"
              inputMode="numeric"
              defaultValue={registro?.km != null ? miles(registro.km) : ""}
              placeholder="Ej. 120.000"
              maxLength={12}
              autoComplete="off"
              className={claseCampo}
            />
          </Campo>
        </div>

        <Campo etiqueta={pendiente ? "Qué falta hacer" : "Qué se hizo"}>
          <textarea
            name="descripcion"
            rows={4}
            maxLength={2000}
            required
            defaultValue={registro?.descripcion ?? ""}
            placeholder={
              tipo === "service" ? "Aceite, filtro de aceite, aire y combustible…" : tipo === "neumaticos" ? "Rotación y alineación, 2 cubiertas nuevas…" : "Pastillas de freno, batería, luz de stop…"
            }
            className={`${claseCampo} h-auto py-3`}
          />
        </Campo>
      </Tarjeta>

      {tipo === "service" && !pendiente && (
        <Tarjeta className="space-y-4 p-5 lg:p-6">
          <div>
            <h2 className="text-lg font-bold tracking-tight">Próximo service</h2>
            <p className="text-sm text-zinc-500">Si lo completás, reemplaza el próximo service del móvil y avisamos 4 semanas antes.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo etiqueta="A los (km)" ayuda="Ej. 130.000">
              <input name="proximo_km" inputMode="numeric" maxLength={12} autoComplete="off" className={claseCampo} />
            </Campo>
            <Campo etiqueta="O antes del" ayuda="Si también se hace por tiempo (opcional).">
              <CampoFecha name="proxima_fecha" min={hoy} className={claseCampo} />
            </Campo>
          </div>
        </Tarjeta>
      )}

      <MensajeError estado={estado} />
      <button type="submit" disabled={guardando} className={clasesBoton("rojo", true)}>
        {guardando ? "Guardando…" : registro ? "Guardar cambios" : "Guardar"}
      </button>
    </form>
  );
}

export function BotonBorrarMantenimiento({ idMovil, id }: { idMovil: string; id: string }) {
  const [estado, accion, borrando] = useActionState(borrarMantenimiento, {});
  return (
    <form
      action={accion}
      onSubmit={(ev) => {
        if (!confirm("¿Borrar este registro? No se puede deshacer.")) ev.preventDefault();
      }}
      className="mt-4 space-y-3"
    >
      <input type="hidden" name="ubicacion_id" value={idMovil} />
      <input type="hidden" name="id" value={id} />
      <MensajeError estado={estado} />
      <button type="submit" disabled={borrando} className={`${clasesBoton("blanco", true)} text-marca-600`}>
        <Trash2 className="size-5" aria-hidden />
        {borrando ? "Borrando…" : "Borrar"}
      </button>
    </form>
  );
}
