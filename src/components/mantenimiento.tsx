import Link from "next/link";
import { CircleDot, Gauge, Pencil, Plus, Wrench } from "lucide-react";
import { Insignia, Tarjeta } from "@/components/ui";
import { formatearFechaSola } from "@/lib/formato";
import {
  NOMBRE_MANTENIMIENTO,
  ordenarMantenimientos,
  textoFechaMantenimiento,
  ultimoDe,
  type EstadoService,
  type KmVehiculo,
  type Mantenimiento,
  type TipoMantenimiento,
} from "@/lib/mantenimiento";
import { textoDias, type Nivel } from "@/lib/vencimientos";

const miles = (n: number) => n.toLocaleString("es-AR");

const COLOR: Record<Nivel | "nada", string> = {
  vencido: "bg-marca-50 text-marca-700 ring-marca-100",
  pronto: "bg-amber-50 text-amber-800 ring-amber-100",
  ok: "bg-zinc-50 text-zinc-700 ring-zinc-100",
  nada: "bg-zinc-50 text-zinc-500 ring-zinc-100",
};

const TONO_TIPO: Record<TipoMantenimiento, "negro" | "gris" | "contorno"> = {
  service: "negro",
  neumaticos: "contorno",
  reparacion: "gris",
};

/** "120.000 km", "15/03/2027" o "120.000 km o el 15/03/2027". */
export function textoProximo(servicio: EstadoService): string {
  return [servicio.proximoKm != null && `${miles(servicio.proximoKm)} km`, servicio.proximaFecha && formatearFechaSola(servicio.proximaFecha)]
    .filter(Boolean)
    .join(" o el ");
}

/** "Faltan 13.807 km · ≈ 20/03/2027 a este ritmo", "Pasado por 2.314 km"… */
export function detalleProximo(servicio: EstadoService): string {
  return [
    servicio.faltanKm != null &&
      (servicio.faltanKm > 0 ? `Faltan ${miles(servicio.faltanKm)} km` : servicio.faltanKm === 0 ? "Ya llegó" : `Pasado por ${miles(-servicio.faltanKm)} km`),
    servicio.proximoKm != null && servicio.faltanKm == null && "Sin km actual para comparar",
    servicio.estimada && servicio.fecha && `≈ ${formatearFechaSola(servicio.fecha)} a este ritmo`,
    servicio.dias != null && servicio.nivel !== "ok" && textoDias(servicio.dias).replace("Vence", "Toca").replace("Venció", "Tocaba"),
  ]
    .filter(Boolean)
    .join(" · ");
}

function Caja({ titulo, tono = "nada", children }: { titulo: string; tono?: Nivel | "nada"; children: React.ReactNode }) {
  return (
    <div className={`rounded-2xl p-3 ring-1 ${COLOR[tono]}`}>
      <p className="text-xs font-semibold opacity-80">{titulo}</p>
      {children}
    </div>
  );
}

/** Mantenimiento del móvil en su página: próximo service, último, km, pendientes e historial. */
export function FichaMantenimiento({
  idMovil,
  registros,
  servicio,
  km,
  editable,
  faltaTabla,
}: {
  idMovil: string;
  registros: Mantenimiento[];
  servicio: EstadoService;
  km: KmVehiculo | null;
  editable: boolean;
  faltaTabla: boolean;
}) {
  const ultimo = ultimoDe(registros, "service");
  const pendientes = registros.filter((r) => !r.fecha);
  const historial = ordenarMantenimientos(registros.filter((r) => r.fecha));
  const nuevo = (tipo: TipoMantenimiento, extra = "") => `/ubicaciones/${idMovil}/mantenimiento/nuevo?tipo=${tipo}${extra}`;

  return (
    <Tarjeta id="mantenimiento" className="mt-4 scroll-mt-24 p-4 lg:mt-5 lg:p-6">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold tracking-tight">Mantenimiento</h2>
          <p className="text-sm text-zinc-500">Services, cubiertas y reparaciones. Avisamos 4 semanas antes del próximo service.</p>
        </div>
        {editable && !faltaTabla && (
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <Link href={nuevo("service")} className="inline-flex items-center gap-1.5 text-sm font-semibold text-marca-600 hover:text-marca-700">
              <Plus className="size-4" aria-hidden />
              Registrar service
            </Link>
            <Link href={nuevo("reparacion")} className="inline-flex items-center gap-1.5 text-sm font-semibold text-marca-600 hover:text-marca-700">
              <Plus className="size-4" aria-hidden />
              Reparación
            </Link>
          </div>
        )}
      </div>

      {faltaTabla ? (
        <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800">Para cargar services y reparaciones falta correr la migración de mantenimiento en Supabase.</p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:gap-3">
            <Caja titulo="Próximo service" tono={servicio.nivel ?? "nada"}>
              {servicio.proximoKm == null && !servicio.proximaFecha ? (
                <p className="mt-0.5 text-sm text-zinc-400">
                  Sin cargar
                  {editable && (
                    <>
                      {" · "}
                      <Link href={`/ubicaciones/${idMovil}/editar#service`} className="font-semibold text-marca-600 hover:text-marca-700">
                        cargar
                      </Link>
                    </>
                  )}
                </p>
              ) : (
                <>
                  <p className="mt-0.5 font-bold tabular-nums">{textoProximo(servicio)}</p>
                  <p className="text-xs font-semibold">{detalleProximo(servicio)}</p>
                </>
              )}
            </Caja>
            <Caja titulo="Último service">
              {ultimo ? (
                <>
                  <p className="mt-0.5 font-bold text-zinc-900 tabular-nums">{textoFechaMantenimiento(ultimo)}</p>
                  <p className="text-xs">{[ultimo.km != null && `${miles(ultimo.km)} km`, ultimo.descripcion].filter(Boolean).join(" · ")}</p>
                </>
              ) : (
                <p className="mt-0.5 text-sm text-zinc-400">Sin registros</p>
              )}
            </Caja>
            <Caja titulo="Km actual" tono={km?.retrocede ? "pronto" : "nada"}>
              {km ? (
                <>
                  <p className="mt-0.5 font-bold text-zinc-900 tabular-nums">{miles(km.km)} km</p>
                  <p className="text-xs">
                    {km.origen === "manual" ? "Cargado a mano el " : "Última planilla: "}
                    {formatearFechaSola(km.fecha)}
                    {km.kmPorDia ? ` · ≈ ${miles(Math.round(km.kmPorDia))} km por día` : ""}
                  </p>
                  {km.retrocede && (
                    <p className="mt-1 text-xs font-semibold">
                      Ojo: la planilla del {formatearFechaSola(km.retrocede.fecha)} tenía {miles(km.retrocede.km)} km, más que la última. Revisá los km.
                    </p>
                  )}
                </>
              ) : (
                <p className="mt-0.5 text-sm text-zinc-400">
                  Sin planillas con km
                  {editable && (
                    <>
                      {" · "}
                      <Link href={`/ubicaciones/${idMovil}/editar#service`} className="font-semibold text-marca-600 hover:text-marca-700">
                        cargar a mano
                      </Link>
                    </>
                  )}
                </p>
              )}
            </Caja>
          </div>

          {pendientes.length > 0 && (
            <div className="mt-4">
              <h3 className="mb-1.5 text-sm font-semibold text-amber-800">Pendiente</h3>
              <ul className="space-y-1.5">
                {pendientes.map((r) => (
                  <li key={r.id} className="flex items-start gap-2 rounded-2xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
                    <Wrench className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <b className="font-semibold">{NOMBRE_MANTENIMIENTO[r.tipo]}:</b> {r.descripcion}
                    </span>
                    {editable && (
                      <Link href={`/ubicaciones/${idMovil}/mantenimiento/${r.id}?hecho=1`} className="shrink-0 font-semibold text-amber-900 underline-offset-2 hover:underline">
                        Marcar hecho
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-4">
            <h3 className="mb-1 text-sm font-semibold text-zinc-500">Historial</h3>
            {historial.length === 0 ? (
              <p className="py-4 text-sm text-zinc-400">Todavía no hay services ni reparaciones cargados.</p>
            ) : (
              <ListaHistorial idMovil={idMovil} registros={historial} editable={editable} />
            )}
            {editable && (
              <Link href={nuevo("neumaticos")} className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-500 hover:text-zinc-800">
                <Plus className="size-4" aria-hidden />
                Rotación, alineación o cubiertas
              </Link>
            )}
          </div>
        </>
      )}
    </Tarjeta>
  );
}

/** Historial de mantenimiento de un móvil (ya ordenado). */
export function ListaHistorial({ idMovil, registros: historial, editable }: { idMovil: string; registros: Mantenimiento[]; editable: boolean }) {
  return (
    <ul className="divide-y divide-zinc-900/10">
      {historial.map((r) => {
        const Icono = r.tipo === "service" ? Gauge : r.tipo === "neumaticos" ? CircleDot : Wrench;
        return (
          <li key={r.id} className="flex items-start gap-3 py-2.5">
            <Icono className="mt-0.5 size-4 shrink-0 text-zinc-400" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-semibold tabular-nums">{textoFechaMantenimiento(r)}</span>
                <Insignia tono={TONO_TIPO[r.tipo]}>{NOMBRE_MANTENIMIENTO[r.tipo]}</Insignia>
                {r.km != null && <span className="text-sm text-zinc-500 tabular-nums">{miles(r.km)} km</span>}
              </p>
              <p className="text-sm whitespace-pre-line text-zinc-600">{r.descripcion}</p>
            </div>
            {editable && (
              <Link
                href={`/ubicaciones/${idMovil}/mantenimiento/${r.id}`}
                className="grid size-8 shrink-0 place-items-center rounded-xl text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                aria-label="Editar"
              >
                <Pencil className="size-4" />
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
