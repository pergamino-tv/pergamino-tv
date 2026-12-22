import Link from "next/link";
import { ChevronRight, ClipboardCheck, IdCard, ReceiptText, ShieldCheck, TrafficCone, Wrench, type LucideIcon } from "lucide-react";
import { Insignia } from "@/components/ui";
import { formatearFechaSola } from "@/lib/formato";
import { NOMBRE_VENCIMIENTO, textoDias, type TipoVencimiento, type Vencimiento } from "@/lib/vencimientos";

const ICONO: Record<TipoVencimiento, LucideIcon> = {
  seguro: ShieldCheck,
  vtv: ClipboardCheck,
  patente: ReceiptText,
  service: Wrench,
  licencia: IdCard,
  multa: TrafficCone,
};

const TONO = {
  vencido: "bg-marca-50 text-marca-700",
  pronto: "bg-amber-50 text-amber-800",
  ok: "bg-zinc-100 text-zinc-700",
  nada: "bg-zinc-100 text-zinc-400",
};

export function ListaVencimientos({ items }: { items: Vencimiento[] }) {
  return (
    <ul className="divide-y divide-zinc-900/10">
      {items.map((v) => {
        const Icono = ICONO[v.tipo];
        return (
          <li key={v.clave}>
            <Link href={v.href} className="flex items-center gap-3 py-3.5">
              <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${TONO[v.nivel ?? "nada"]}`}>
                <Icono className="size-[18px]" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">
                  {NOMBRE_VENCIMIENTO[v.tipo]} · {v.quien}
                </span>
                <span className="block text-sm text-zinc-500">
                  {[
                    v.fecha ? `${v.aproximada ? "≈ " : ""}${formatearFechaSola(v.fecha)} · ${textoDias(v.dias!)}` : !v.detalle ? "Fecha sin cargar" : null,
                    v.detalle,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              {v.nivel === "vencido" && <Insignia tono="rojo">Vencido</Insignia>}
              {v.nivel === "pronto" && <Insignia tono="ambar">Pronto</Insignia>}
              <ChevronRight className="size-4 shrink-0 text-zinc-300" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
