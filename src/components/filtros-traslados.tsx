"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, LoaderCircle, Search, X } from "lucide-react";
import { CampoFecha } from "@/components/campo-fecha";

type Valores = { ubicacion: string; equipo: string; desde: string; hasta: string };

const claseControl =
  "h-11 min-w-0 rounded-full bg-white px-4 text-[15px] ring-1 ring-zinc-200 outline-none focus:ring-2 focus:ring-zinc-900";

/** Filtros del historial de traslados: cambian la URL. */
export function FiltrosTraslados({ valores, ubicaciones }: { valores: Valores; ubicaciones: { id: string; codigo: string }[] }) {
  const router = useRouter();
  const [cargando, iniciar] = useTransition();

  function ir(cambios: Partial<Valores>) {
    const params = new URLSearchParams();
    for (const [clave, valor] of Object.entries({ ...valores, ...cambios })) if (valor) params.set(clave, valor);
    const consulta = params.toString();
    iniciar(() => router.push(consulta ? `/traslados?${consulta}` : "/traslados"));
  }

  const hayFiltros = Object.values(valores).some(Boolean);

  return (
    <div className="mb-4 flex flex-wrap items-end gap-2">
      <form
        role="search"
        className="relative w-full sm:w-64"
        onSubmit={(ev) => {
          ev.preventDefault();
          ir({ equipo: String(new FormData(ev.currentTarget).get("equipo") ?? "").trim() });
        }}
      >
        <Search className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-zinc-400" aria-hidden />
        <input
          key={valores.equipo}
          name="equipo"
          type="search"
          defaultValue={valores.equipo}
          placeholder="Equipo: SKU o N° de serie"
          autoCapitalize="none"
          autoCorrect="off"
          enterKeyHint="search"
          onBlur={(e) => e.target.value.trim() !== valores.equipo && ir({ equipo: e.target.value.trim() })}
          className={`${claseControl} w-full pl-11`}
        />
      </form>
      <span className="relative inline-flex">
        <select
          aria-label="Ubicación"
          value={valores.ubicacion}
          onChange={(e) => ir({ ubicacion: e.target.value })}
          className={`${claseControl} appearance-none pr-10`}
        >
          <option value="">Todos los lugares</option>
          {ubicaciones.map((u) => (
            <option key={u.id} value={u.id}>
              {u.codigo}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-zinc-500" aria-hidden />
      </span>
      <div className="flex items-center gap-2 text-sm text-zinc-500">
        <span>Desde</span>
        <CampoFecha value={valores.desde} max={valores.hasta || undefined} onChange={(desde) => ir({ desde })} className={`${claseControl} w-full text-zinc-900`} ancho="w-40" aria-label="Desde" />
      </div>
      <div className="flex items-center gap-2 text-sm text-zinc-500">
        <span>Hasta</span>
        <CampoFecha value={valores.hasta} min={valores.desde || undefined} onChange={(hasta) => ir({ hasta })} className={`${claseControl} w-full text-zinc-900`} ancho="w-40" aria-label="Hasta" />
      </div>
      {hayFiltros && (
        <button
          type="button"
          onClick={() => iniciar(() => router.push("/traslados"))}
          className="inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold text-marca-600 hover:bg-marca-50"
        >
          <X className="size-4" aria-hidden />
          Limpiar
        </button>
      )}
      {cargando && <LoaderCircle className="mb-3 size-5 animate-spin text-zinc-400" aria-label="Cargando" />}
    </div>
  );
}
