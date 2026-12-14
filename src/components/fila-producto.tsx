import Link from "next/link";
import { ChevronRight, ImageOff } from "lucide-react";
import { ESTADOS, type ProductoLista } from "@/lib/tipos";

const COLOR_ESTADO: Record<ProductoLista["estado"], string> = {
  operativo: "",
  en_reparacion: "bg-amber-100 text-amber-800",
  perdido: "bg-red-100 text-red-800",
  robado: "bg-red-100 text-red-800",
  baja: "bg-zinc-200 text-zinc-700",
};

export function InsigniaEstado({ estado }: { estado: ProductoLista["estado"] }) {
  if (estado === "operativo") return null;
  return (
    <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${COLOR_ESTADO[estado]}`}>{ESTADOS[estado]}</span>
  );
}

export function FilaProducto({
  p,
  categoria,
  ubicacion,
}: {
  p: ProductoLista;
  categoria?: string;
  ubicacion?: string;
}) {
  const detalle = [p.marca, p.modelo].filter(Boolean).join(" ") || "Sin marca ni modelo";
  return (
    <li>
      <Link href={`/productos/${p.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-zinc-50">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-400">
          <ImageOff className="size-5" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-semibold">{p.sku}</span>
            <InsigniaEstado estado={p.estado} />
          </div>
          <p className="truncate text-sm text-zinc-500">
            {[categoria, detalle, ubicacion].filter(Boolean).join(" · ")}
          </p>
          {p.numero_serie && <p className="truncate font-mono text-xs text-zinc-400">S/N {p.numero_serie}</p>}
        </div>
        <ChevronRight className="size-4 shrink-0 text-zinc-300" aria-hidden />
      </Link>
    </li>
  );
}
