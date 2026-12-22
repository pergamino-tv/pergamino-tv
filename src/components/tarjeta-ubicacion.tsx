import Link from "next/link";
import { Building2 } from "lucide-react";
import { FurgonVolumen } from "@/components/furgon";
import { Insignia } from "@/components/ui";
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

export function InsigniaNoOperativos({ cantidad }: { cantidad: number }) {
  if (cantidad === 0) return null;
  return (
    <Insignia
      tono="ambar"
      title={`${cantidad} ${cantidad === 1 ? "equipo no operativo" : "equipos no operativos"}`}
    >
      {cantidad} fuera de uso
    </Insignia>
  );
}

/** Tarjeta de un móvil (o de la oficina) en la grilla de la flota: la patente bien grande. */
export function TarjetaUbicacion({
  u,
  ahora,
  alerta,
  km,
  modelo,
}: {
  u: UbicacionResumen;
  ahora: number;
  /** Si algún papel del vehículo (o su service) venció o vence pronto. */
  alerta?: AlertaVehiculo | null;
  /** Km actual del vehículo (de su última planilla o cargado a mano). */
  km?: number | null;
  /** "Renault Kangoo 2019" */
  modelo?: string;
}) {
  const ultimoTraslado = u.ultimo_mov_tipo === "traslado" ? formatearDia(u.ultimo_mov_fecha, ahora) : null;
  const vencido = alerta?.nivel === "vencido";
  return (
    // Una carpeta de vidrio: el móvil asoma por atrás y se ve esmerilado a través del frente.
    <Link
      href={`/ubicaciones/${u.id}`}
      prefetch
      className="group relative isolate flex h-full flex-col rounded-3xl pt-1 transition-transform md:pt-4 lg:pt-7 duration-300 ease-out hover:-translate-y-1 motion-reduce:transition-none"
    >
      <span className="absolute top-0 right-1.5 -z-10 w-[56%] transition-transform duration-500 ease-out group-hover:-translate-y-1 group-hover:translate-x-1 motion-reduce:transition-none md:w-[58%] lg:right-3 lg:w-[58%]">
        {u.tipo === "deposito" ? <Building2 className="ml-auto size-24 fill-champan text-vino" strokeWidth={1} aria-hidden /> : <FurgonVolumen className="w-full" />}
      </span>
      <span className="vidrio-directo w-fit max-w-[60%] truncate rounded-t-[16px] py-2 pr-7 pl-4 text-[15px] leading-5 font-semibold [clip-path:polygon(0_0,calc(100%-18px)_0,100%_100%,0_100%)] lg:pl-5 lg:text-[17px]">
        {u.codigo}
      </span>
      <span className="vidrio-directo flex flex-1 flex-col overflow-hidden rounded-3xl rounded-tl-none">
        <span className="flex flex-wrap items-end justify-between gap-2 px-4 pt-4 lg:px-5 lg:pt-5">
          <span className="chapa shrink-0 text-[56px] lg:text-[72px]">{u.patente ?? u.cantidad}</span>
          <InsigniaNoOperativos cantidad={u.no_operativos} />
        </span>
        <span className="truncate px-4 pt-1 text-[13px] text-zinc-700 lg:px-5 lg:text-sm">{modelo || u.descripcion || " "}</span>
        <span className="mt-auto flex flex-wrap justify-between gap-x-3 px-4 pt-3 pb-4 text-[13px] text-zinc-700 tabular-nums lg:px-5 lg:text-sm">
          {km != null && (
            <span>
              <b className="text-zinc-900">{km.toLocaleString("es-AR")}</b> km
            </span>
          )}
          <span>
            <b className="text-zinc-900">{u.cantidad}</b> {u.cantidad === 1 ? "equipo" : "equipos"}
          </span>
          {ultimoTraslado && <span className="basis-full">Último traslado: {ultimoTraslado}</span>}
        </span>
        {alerta && (
          <span
            className={`flex items-center gap-2.5 px-4 py-3 text-[13px] leading-tight font-semibold lg:px-5 lg:text-sm ${
              vencido ? "bg-vino/90 text-white" : "border-t border-white/70 text-amber-900"
            }`}
          >
            <span className={`marquita ${vencido ? "bg-marca-500" : "bg-amber-400"}`} aria-hidden />
            {textoAlerta(alerta)}
          </span>
        )}
      </span>
    </Link>
  );
}
