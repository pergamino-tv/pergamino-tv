import { NOMBRE_JURISDICCION } from "@/lib/multas";
import type { JurisdiccionMulta } from "@/lib/tipos";

/** De dónde es la multa: CABA en claro, Provincia en vino, para distinguirlas de un vistazo. */
export function EtiquetaJurisdiccion({ de }: { de: JurisdiccionMulta }) {
  return (
    <span
      className={`inline-flex h-6 shrink-0 items-center rounded-lg px-2 text-xs font-bold whitespace-nowrap ${de === "provincia" ? "bg-vino text-white" : "bg-white/70 text-zinc-800 ring-1 ring-zinc-300"}`}
    >
      {NOMBRE_JURISDICCION[de]}
    </span>
  );
}
