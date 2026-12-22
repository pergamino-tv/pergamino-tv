/** Placeholders mientras carga cada pantalla. */
const gris = "animate-pulse rounded-lg bg-zinc-200/80";

export function EsqueletoEncabezado() {
  return (
    <div className="mb-5 lg:mb-7">
      <div className={`h-8 w-56 ${gris}`} />
      <div className={`mt-2 h-4 w-40 ${gris}`} />
    </div>
  );
}

export function EsqueletoLista({ filas = 8 }: { filas?: number }) {
  return (
    <div aria-busy="true" aria-label="Cargando">
      <EsqueletoEncabezado />
      <div className="rounded-3xl vidrio p-4 lg:p-6">
        <ul className="divide-y divide-zinc-900/10">
          {Array.from({ length: filas }, (_, i) => (
            <li key={i} className="flex items-center gap-3 py-3">
              <div className="size-10 animate-pulse rounded-xl bg-zinc-100" />
              <div className="flex-1 space-y-1.5">
                <div className="h-4 w-40 animate-pulse rounded bg-zinc-200" />
                <div className="h-3 w-24 animate-pulse rounded bg-zinc-100" />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function EsqueletoTarjetas() {
  return (
    <div aria-busy="true" aria-label="Cargando">
      <EsqueletoEncabezado />
      <div className="grid grid-cols-2 gap-3 overflow-hidden rounded-3xl lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-24 animate-pulse cristal lg:h-28" />
        ))}
      </div>
      <div className={`mt-8 mb-3 h-6 w-24 ${gris}`} />
      <div className="grid grid-cols-2 gap-x-3 gap-y-5 md:grid-cols-3 lg:gap-x-5 lg:gap-y-7 xl:grid-cols-4">
        {Array.from({ length: 10 }, (_, i) => (
          <div key={i} className="h-52 animate-pulse rounded-3xl vidrio" />
        ))}
      </div>
    </div>
  );
}
