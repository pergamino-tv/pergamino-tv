"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, LoaderCircle, Search, X } from "lucide-react";
import { ESTADOS, type EstadoProducto } from "@/lib/tipos";

type Valores = { q: string; categoria: string; ubicacion: string; estado: string };

const claseFiltro =
  "h-11 min-w-0 max-w-full appearance-none rounded-full bg-white pr-10 pl-4 text-[15px] ring-1 ring-zinc-200 outline-none focus:ring-2 focus:ring-zinc-900";

function Selector(props: React.ComponentProps<"select">) {
  return (
    <span className="relative inline-flex max-w-full shrink-0">
      <select {...props} className={claseFiltro} />
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-zinc-500" aria-hidden />
    </span>
  );
}

/** Buscador y filtros del inventario: cambian la URL (se puede compartir el enlace). */
export function FiltrosInventario({
  valores,
  categorias,
  ubicaciones,
}: {
  valores: Valores;
  categorias: { prefijo: string; nombre: string }[];
  ubicaciones: { id: string; codigo: string }[];
}) {
  const router = useRouter();
  const [cargando, iniciar] = useTransition();

  function ir(cambios: Partial<Valores>) {
    const nuevos = { ...valores, ...cambios };
    const params = new URLSearchParams();
    for (const [clave, valor] of Object.entries(nuevos)) if (valor) params.set(clave, valor);
    const consulta = params.toString();
    iniciar(() => router.push(consulta ? `/productos?${consulta}` : "/productos"));
  }

  const hayFiltros = Boolean(valores.q || valores.categoria || valores.ubicacion || valores.estado);

  return (
    <div className="space-y-3">
      <form
        role="search"
        className="relative max-w-2xl"
        onSubmit={(ev) => {
          ev.preventDefault();
          const q = String(new FormData(ev.currentTarget).get("q") ?? "").trim();
          ir({ q });
        }}
      >
        <Search className="pointer-events-none absolute top-1/2 left-5 size-5 -translate-y-1/2 text-zinc-400" aria-hidden />
        <input
          key={valores.q}
          name="q"
          type="search"
          defaultValue={valores.q}
          placeholder="CAM-03, cámara, Sony, N° de serie…"
          autoCapitalize="none"
          autoCorrect="off"
          enterKeyHint="search"
          className="h-14 w-full rounded-full bg-white pr-12 pl-13 text-[17px] ring-1 ring-zinc-200 outline-none placeholder:text-zinc-400 focus:ring-2 focus:ring-zinc-900"
        />
        {cargando && <LoaderCircle className="absolute top-1/2 right-5 size-5 -translate-y-1/2 animate-spin text-zinc-400" aria-label="Buscando" />}
      </form>

      {/* En el celular, una sola fila que se desliza de costado. */}
      <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        <Selector aria-label="Categoría" value={valores.categoria} onChange={(e) => ir({ categoria: e.target.value })}>
          <option value="">Todas las categorías</option>
          {categorias.map((c) => (
            <option key={c.prefijo} value={c.prefijo}>
              {c.nombre === c.prefijo ? c.prefijo : `${c.nombre} (${c.prefijo})`}
            </option>
          ))}
        </Selector>
        <Selector aria-label="Ubicación" value={valores.ubicacion} onChange={(e) => ir({ ubicacion: e.target.value })}>
          <option value="">Todas las ubicaciones</option>
          {ubicaciones.map((u) => (
            <option key={u.id} value={u.id}>
              {u.codigo}
            </option>
          ))}
        </Selector>
        <Selector aria-label="Estado" value={valores.estado} onChange={(e) => ir({ estado: e.target.value })}>
          <option value="">Cualquier estado</option>
          {(Object.keys(ESTADOS) as EstadoProducto[]).map((e) => (
            <option key={e} value={e}>
              {ESTADOS[e]}
            </option>
          ))}
        </Selector>
        {hayFiltros && (
          <button
            type="button"
            onClick={() => iniciar(() => router.push("/productos"))}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold text-marca-600 hover:bg-marca-50"
          >
            <X className="size-4" aria-hidden />
            Limpiar
          </button>
        )}
      </div>
    </div>
  );
}
