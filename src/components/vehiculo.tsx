import Link from "next/link";
import { Pencil } from "lucide-react";
import { Tarjeta } from "@/components/ui";
import { formatearFechaSola } from "@/lib/formato";
import type { Vehiculo } from "@/lib/tipos";
import { diasHasta, nivel, textoDias, type Nivel } from "@/lib/vencimientos";

const COLOR: Record<Nivel, string> = {
  vencido: "bg-marca-50 text-marca-700 ring-marca-100",
  pronto: "bg-amber-50 text-amber-800 ring-amber-100",
  ok: "bg-zinc-50 text-zinc-700 ring-zinc-100",
};

/** Un vencimiento con su fecha y cuánto falta, en rojo, ámbar o gris. */
export function CajaVencimiento({ titulo, fecha, hoy }: { titulo: string; fecha: string | null | undefined; hoy: string }) {
  if (!fecha) {
    return (
      <div className="rounded-2xl bg-zinc-50 p-3 ring-1 ring-zinc-100">
        <p className="text-xs font-semibold text-zinc-500">{titulo}</p>
        <p className="mt-0.5 text-sm text-zinc-400">Sin cargar</p>
      </div>
    );
  }
  const dias = diasHasta(fecha.slice(0, 10), hoy);
  const n = nivel(dias);
  return (
    <div className={`rounded-2xl p-3 ring-1 ${COLOR[n]}`}>
      <p className="text-xs font-semibold opacity-80">{titulo}</p>
      <p className="mt-0.5 font-bold tabular-nums">{formatearFechaSola(fecha)}</p>
      {n !== "ok" && <p className="text-xs font-semibold">{textoDias(dias)}</p>}
    </div>
  );
}

/** Datos del vehículo en su página: patente, modelo, seguro y vencimientos. */
export function FichaVehiculo({ v, hoy, editable }: { v: Vehiculo; hoy: string; editable: boolean }) {
  const modelo = [v.marca, v.modelo, v.anio].filter(Boolean).join(" ");
  const seguro = [v.seguro_compania, v.seguro_poliza && `póliza ${v.seguro_poliza}`].filter(Boolean).join(" · ");
  return (
    <Tarjeta className="mt-4 p-4 lg:mt-5 lg:p-6">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold tracking-tight">Vehículo</h2>
          <p className="text-sm text-zinc-500">
            {[v.dominio ?? "Patente completa sin cargar", modelo, seguro && `Seguro: ${seguro}`].filter(Boolean).join(" · ")}
          </p>
        </div>
        {editable && (
          <Link href={`/ubicaciones/${v.id}/editar`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-marca-600 hover:text-marca-700">
            <Pencil className="size-4" aria-hidden />
            Editar datos
          </Link>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2 lg:gap-3">
        <CajaVencimiento titulo="Seguro" fecha={v.seguro_vencimiento} hoy={hoy} />
        <CajaVencimiento titulo="VTV" fecha={v.vtv_vencimiento} hoy={hoy} />
        <CajaVencimiento titulo="Patente" fecha={v.patente_vencimiento} hoy={hoy} />
      </div>
    </Tarjeta>
  );
}
