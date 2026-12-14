"use client";

import { startTransition, useActionState, useState } from "react";
import { Trash2 } from "lucide-react";
import { iconoCategoria } from "@/components/icono-categoria";
import { clasesBoton, claseCampo, claseEtiqueta, IconoEnCaja } from "@/components/ui";
import { borrarCategoria, crearCategoria, guardarCategoria, type EstadoCategoria } from "./acciones";

function Mensaje({ estado }: { estado: EstadoCategoria }) {
  if (estado.error) return <p role="alert" className="text-sm text-marca-700">{estado.error}</p>;
  if (estado.ok) return <p role="status" className="text-sm text-emerald-700">{estado.ok}</p>;
  return null;
}

export function NuevaCategoria() {
  const [estado, accion, pendiente] = useActionState(crearCategoria, {});
  return (
    <form action={accion} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[10rem_1fr_auto] sm:items-end">
        <label className="block">
          <span className={claseEtiqueta}>Prefijo del SKU</span>
          <input
            name="prefijo"
            required
            maxLength={10}
            pattern="[A-Za-z0-9]+"
            placeholder="DRON"
            autoCapitalize="characters"
            autoComplete="off"
            className={`${claseCampo} font-mono uppercase placeholder:normal-case`}
          />
        </label>
        <label className="block">
          <span className={claseEtiqueta}>Nombre</span>
          <input name="nombre" required maxLength={60} placeholder="Drone" autoComplete="off" className={claseCampo} />
        </label>
        <button type="submit" disabled={pendiente} className={`${clasesBoton("negro")} h-12`}>
          {pendiente ? "Agregando…" : "Agregar"}
        </button>
      </div>
      <Mensaje estado={estado} />
    </form>
  );
}

export function FilaCategoria({
  prefijo,
  nombre,
  orden,
  cantidad,
}: {
  prefijo: string;
  nombre: string;
  orden: number;
  cantidad: number;
}) {
  const [estado, guardar, guardando] = useActionState(guardarCategoria, {});
  const [estadoBorrar, borrar, borrando] = useActionState(borrarCategoria, {});
  const [cambiado, setCambiado] = useState(false);

  return (
    <li className="py-3">
      <form
        action={(datos) => {
          guardar(datos);
          setCambiado(false);
        }}
        onChange={() => setCambiado(true)}
        className="flex flex-wrap items-center gap-3"
      >
        <input type="hidden" name="prefijo" value={prefijo} />
        <IconoEnCaja icono={iconoCategoria(prefijo)} />
        <span className="w-20 shrink-0 font-mono text-sm font-semibold">{prefijo}</span>
        <label className="min-w-40 flex-1">
          <span className="sr-only">Nombre de {prefijo}</span>
          <input name="nombre" defaultValue={nombre} required maxLength={60} className={`${claseCampo} h-10`} />
        </label>
        <label className="w-20">
          <span className="sr-only">Orden de {prefijo}</span>
          <input name="orden" type="number" min={0} max={9999} defaultValue={orden} title="Orden en las listas" className={`${claseCampo} h-10 px-3 tabular-nums`} />
        </label>
        <span className="w-20 text-right text-sm text-zinc-500 tabular-nums">
          {cantidad} {cantidad === 1 ? "equipo" : "equipos"}
        </span>
        {cambiado || guardando ? (
          <button type="submit" disabled={guardando} className={`${clasesBoton("negro")} h-10 px-4`}>
            {guardando ? "…" : "Guardar"}
          </button>
        ) : cantidad === 0 ? (
          <button
            type="button"
            disabled={borrando}
            onClick={() => {
              if (!confirm(`¿Borrar la categoría ${prefijo}?`)) return;
              const datos = new FormData();
              datos.set("prefijo", prefijo);
              startTransition(() => borrar(datos));
            }}
            aria-label={`Borrar ${prefijo}`}
            title="Borrar (no tiene equipos)"
            className="grid size-10 place-items-center rounded-full text-marca-600 hover:bg-marca-50"
          >
            <Trash2 className="size-[18px]" aria-hidden />
          </button>
        ) : (
          <span className="size-10" aria-hidden />
        )}
      </form>
      <div className="mt-1 pl-[3.25rem]">
        <Mensaje estado={estado} />
        <Mensaje estado={estadoBorrar} />
      </div>
    </li>
  );
}
