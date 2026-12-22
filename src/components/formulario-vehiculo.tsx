"use client";

import { useActionState } from "react";
import { guardarVehiculo, type EstadoVehiculo } from "@/app/(app)/ubicaciones/acciones";
import { CampoFecha } from "@/components/campo-fecha";
import { clasesBoton, claseCampo, claseEtiqueta, Tarjeta } from "@/components/ui";
import { formatearFechaSola } from "@/lib/formato";
import type { Vehiculo } from "@/lib/tipos";

function Campo({ etiqueta, ayuda, children }: { etiqueta: string; ayuda?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className={claseEtiqueta}>{etiqueta}</span>
      {children}
      {ayuda && <span className="mt-1 block text-xs text-zinc-500">{ayuda}</span>}
    </label>
  );
}

function Mensaje({ estado }: { estado: EstadoVehiculo }) {
  if (estado.error) return <p role="alert" className="rounded-2xl bg-marca-50 px-4 py-3 text-sm text-marca-700">{estado.error}</p>;
  if (estado.ok) return <p role="status" className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{estado.ok}</p>;
  return null;
}

export function FormularioVehiculo({ v }: { v: Vehiculo }) {
  const [estado, accion, pendiente] = useActionState(guardarVehiculo, {});
  return (
    <form action={accion} className="space-y-4">
      <input type="hidden" name="id" value={v.id} />
      <Tarjeta className="space-y-4 p-5 lg:p-6">
        <h2 className="text-lg font-bold tracking-tight">Vehículo</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Patente completa" ayuda="La del vehículo, ej. AB 123 CD.">
            <input name="dominio" defaultValue={v.dominio ?? ""} maxLength={20} autoCapitalize="characters" autoComplete="off" className={`${claseCampo} uppercase`} />
          </Campo>
          <Campo etiqueta="Identificador corto" ayuda={`Lo que se ve al lado de ${v.codigo} (ej. 419, PE).`}>
            <input name="patente" defaultValue={v.patente ?? ""} maxLength={12} autoCapitalize="characters" autoComplete="off" className={`${claseCampo} uppercase`} />
          </Campo>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo etiqueta="Marca">
            <input name="marca" defaultValue={v.marca ?? ""} maxLength={60} autoComplete="off" className={claseCampo} />
          </Campo>
          <Campo etiqueta="Modelo">
            <input name="modelo" defaultValue={v.modelo ?? ""} maxLength={60} autoComplete="off" className={claseCampo} />
          </Campo>
          <Campo etiqueta="Año">
            <input name="anio" type="number" inputMode="numeric" min={1950} max={2100} defaultValue={v.anio ?? ""} className={claseCampo} />
          </Campo>
        </div>
      </Tarjeta>

      <Tarjeta className="space-y-4 p-5 lg:p-6">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Vencimientos</h2>
          <p className="text-sm text-zinc-500">Te avisamos en el panel cuando falten 4 semanas o menos.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo etiqueta="Compañía de seguro">
            <input name="seguro_compania" defaultValue={v.seguro_compania ?? ""} maxLength={80} autoComplete="off" className={claseCampo} />
          </Campo>
          <Campo etiqueta="N° de póliza">
            <input name="seguro_poliza" defaultValue={v.seguro_poliza ?? ""} maxLength={60} autoComplete="off" className={claseCampo} />
          </Campo>
          <Campo etiqueta="El seguro vence">
            <CampoFecha name="seguro_vencimiento" defaultValue={v.seguro_vencimiento} className={claseCampo} />
          </Campo>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo etiqueta="La VTV vence">
            <CampoFecha name="vtv_vencimiento" defaultValue={v.vtv_vencimiento} className={claseCampo} />
          </Campo>
          <Campo etiqueta="La patente vence" ayuda="Próxima cuota del impuesto automotor.">
            <CampoFecha name="patente_vencimiento" defaultValue={v.patente_vencimiento} className={claseCampo} />
          </Campo>
        </div>
      </Tarjeta>

      <Tarjeta id="service" className="scroll-mt-24 space-y-4 p-5 lg:p-6">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Km y próximo service</h2>
          <p className="text-sm text-zinc-500">
            Comparamos el km actual con el del próximo service y avisamos 4 semanas antes. Al registrar un service se actualiza solo.
          </p>
        </div>
        {"km_actual" in v && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo
              etiqueta="Km actual"
              ayuda={
                v.km_actual != null && v.km_actual_fecha
                  ? `${v.km_actual_origen === "manual" ? "Cargado a mano el" : "De la planilla del"} ${formatearFechaSola(v.km_actual_fecha)}. Se actualiza solo con cada planilla.`
                  : "Se actualiza solo con cada planilla. Si el móvil no tiene planillas, cargalo a mano."
              }
            >
              <input
                name="km_actual"
                inputMode="numeric"
                defaultValue={v.km_actual != null ? v.km_actual.toLocaleString("es-AR") : ""}
                placeholder="Ej. 106.193"
                maxLength={12}
                autoComplete="off"
                className={claseCampo}
              />
              <input type="hidden" name="km_actual_previo" value={v.km_actual ?? ""} />
              <input type="hidden" name="km_actual_origen_previo" value={v.km_actual_origen ?? ""} />
            </Campo>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="A los (km)" ayuda="Ej. 120.000">
            <input
              name="service_proximo_km"
              inputMode="numeric"
              defaultValue={v.service_proximo_km != null ? v.service_proximo_km.toLocaleString("es-AR") : ""}
              maxLength={12}
              autoComplete="off"
              className={claseCampo}
            />
          </Campo>
          <Campo etiqueta="O antes del" ayuda="Si también se hace por tiempo (opcional).">
            <CampoFecha name="service_proxima_fecha" defaultValue={v.service_proxima_fecha} className={claseCampo} />
          </Campo>
        </div>
      </Tarjeta>

      <Tarjeta className="p-5 lg:p-6">
        <Campo etiqueta="Notas">
          <textarea
            name="notas"
            rows={3}
            maxLength={1000}
            defaultValue={v.notas ?? ""}
            placeholder="Service, cubiertas, quién lo maneja habitualmente…"
            className={`${claseCampo} h-auto py-3`}
          />
        </Campo>
      </Tarjeta>

      <Mensaje estado={estado} />
      <button type="submit" disabled={pendiente} className={clasesBoton("negro", true)}>
        {pendiente ? "Guardando…" : "Guardar"}
      </button>
    </form>
  );
}
