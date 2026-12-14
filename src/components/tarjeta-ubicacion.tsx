import Link from "next/link";
import {
  Building2,
  CalendarClock,
  Car,
  TriangleAlert,
  Truck,
} from "lucide-react";
import { IconoEnCaja, Insignia } from "@/components/ui";
import { formatearDia } from "@/lib/formato";
import type { UbicacionResumen } from "@/lib/tipos";
import { textoAlerta, type AlertaVehiculo } from "@/lib/vencimientos";

/** "Entraron 2 desde Oficina", "Carga inicial"… (sin la fecha). */
export function describirUltimoMovimiento(u: UbicacionResumen): string {
  if (!u.ultimo_mov_tipo) return "Sin movimientos todavía";
  if (u.ultimo_mov_tipo === "importacion")
    return "Carga inicial del inventario";
  if (u.ultimo_mov_tipo === "alta") return "Alta de un equipo";
  const n = u.ultimo_mov_cantidad ?? 1;
  const otra = u.ultimo_mov_otra_ubicacion ?? "otro lugar";
  return u.ultimo_mov_entrada
    ? `${n === 1 ? "Entró 1 equipo" : `Entraron ${n} equipos`} desde ${otra}`
    : `${n === 1 ? "Salió 1 equipo" : `Salieron ${n} equipos`} hacia ${otra}`;
}

export function iconoUbicacion(tipo: UbicacionResumen["tipo"]) {
  return tipo === "deposito" ? Building2 : tipo === "movil" ? Truck : Car;
}

export function InsigniaNoOperativos({ cantidad }: { cantidad: number }) {
  if (cantidad === 0) return null;
  return (
    <Insignia
      tono="ambar"
      title={`${cantidad} ${cantidad === 1 ? "equipo no operativo" : "equipos no operativos"}`}
    >
      <TriangleAlert className="size-3" strokeWidth={2.5} aria-hidden />
      {cantidad}
    </Insignia>
  );
}

/** Color de cada vehículo en la grilla (1 a 8 los autos, 9 y 10 los móviles, 0 la oficina). Ver vidrio.css. */
export function tonoUbicacion(u: Pick<UbicacionResumen, "tipo" | "numero">): number {
  if (u.tipo === "deposito" || u.numero == null) return 0;
  return u.tipo === "movil" ? 8 + (((u.numero - 1) % 2) + 1) : ((u.numero - 1) % 8) + 1;
}

/** Tarjeta de un móvil (o de la oficina) en la grilla de la flota. */
export function TarjetaUbicacion({
  u,
  ahora,
  alerta,
  km,
}: {
  u: UbicacionResumen;
  ahora: number;
  /** Si algún papel del vehículo (o su service) venció o vence pronto. */
  alerta?: AlertaVehiculo | null;
  /** Km actual del vehículo (de su última planilla o cargado a mano). */
  km?: number | null;
}) {
  const ultimoTraslado =
    u.ultimo_mov_tipo === "traslado"
      ? formatearDia(u.ultimo_mov_fecha, ahora)
      : "—";
  return (
    <Link
      href={`/ubicaciones/${u.id}`}
      prefetch
      data-tono={tonoUbicacion(u)}
      className="flex h-full flex-col rounded-[22px] bg-white p-4 ring-1 ring-zinc-200/80 transition duration-200 ease-out hover:z-10 hover:scale-[1.04] hover:shadow-[0_16px_32px_-14px_rgba(24,24,27,0.28)] hover:ring-zinc-300 active:scale-[0.99] motion-reduce:transition-none motion-reduce:hover:scale-100"
    >
      <div className="flex items-start gap-3">
        <IconoEnCaja icono={iconoUbicacion(u.tipo)} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[17px] leading-tight font-bold tracking-tight">
            {u.codigo}
          </p>
          <p className="truncate text-xs text-zinc-500">
            {u.patente ?? u.descripcion ?? " "}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <InsigniaNoOperativos cantidad={u.no_operativos} />
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 border-t border-zinc-100 pt-3">
        <div>
          <p className="text-xs text-zinc-500">Equipos</p>
          <p className="text-lg font-bold tabular-nums">{u.cantidad}</p>
        </div>
        <div>
          <p className="truncate text-xs text-zinc-500">Traslado</p>
          <p className="truncate text-lg font-bold">{ultimoTraslado}</p>
        </div>
      </div>
      {km != null && (
        <p className="mt-2 flex items-baseline justify-between gap-2 text-xs text-zinc-500">
          Km
          <span className="truncate text-sm font-bold text-zinc-900 tabular-nums">{km.toLocaleString("es-AR")}</span>
        </p>
      )}
      {alerta && (
        <p
          className={`mt-3 flex items-center gap-2 rounded-xl px-3 py-2 text-sm leading-tight font-bold ${
            alerta.nivel === "vencido" ? "bg-marca-600 text-white" : "bg-amber-100 text-amber-900"
          }`}
        >
          <CalendarClock className="size-[18px] shrink-0" strokeWidth={2.4} aria-hidden />
          {textoAlerta(alerta)}
        </p>
      )}
    </Link>
  );
}
