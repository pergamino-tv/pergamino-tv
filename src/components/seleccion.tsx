"use client";

import { useState } from "react";
import { Check } from "lucide-react";

/** Casilla para elegir un renglón (no navega al tocarla). */
export function Casilla({ marcada, alCambiar, etiqueta }: { marcada: boolean; alCambiar: (v: boolean) => void; etiqueta: string }) {
  return (
    <label className="grid size-11 shrink-0 cursor-pointer place-items-center" onClick={(e) => e.stopPropagation()}>
      <input type="checkbox" checked={marcada} onChange={(e) => alCambiar(e.target.checked)} className="peer sr-only" aria-label={etiqueta} />
      <span
        className={`grid size-6 place-items-center rounded-lg ring-1 transition peer-focus-visible:ring-2 peer-focus-visible:ring-zinc-900 ${
          marcada ? "bg-marca-600 text-white ring-marca-600" : "bg-white/60 text-transparent ring-zinc-300 hover:ring-zinc-400"
        }`}
        aria-hidden
      >
        <Check className="size-4" strokeWidth={3} />
      </span>
    </label>
  );
}

/** Las elegidas de una lista, para borrarlas juntas. */
export function useSeleccion(ids: string[]) {
  const [elegidas, setElegidas] = useState<Set<string>>(() => new Set());
  // Si la lista cambia (filtros, borradas), quedan elegidas solo las que siguen.
  const visibles = new Set(ids);
  const actuales = [...elegidas].filter((id) => visibles.has(id));
  return {
    elegidas: actuales,
    esta: (id: string) => elegidas.has(id) && visibles.has(id),
    cambiar: (id: string, v: boolean) =>
      setElegidas((s) => {
        const n = new Set(s);
        if (v) n.add(id);
        else n.delete(id);
        return n;
      }),
    todas: actuales.length > 0 && actuales.length === ids.length,
    elegirTodas: (v: boolean) => setElegidas(v ? new Set(ids) : new Set()),
    limpiar: () => setElegidas(new Set()),
  };
}
