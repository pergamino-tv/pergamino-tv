import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Furgon } from "@/components/furgon";
import { formatearCuando, resumirSkus } from "@/lib/formato";
import type { Traslado } from "@/lib/tipos";

function titulo(t: Traslado) {
  return t.equipos.length === 1 ? t.equipos[0].nombre : `${t.equipos.length} equipos`;
}

function Ruta({ t }: { t: Traslado }) {
  return (
    <span className="inline-flex items-center gap-1">
      {t.origen?.codigo ?? "?"}
      <ArrowRight className="size-3.5 shrink-0" aria-hidden />
      {t.destino?.codigo ?? "?"}
    </span>
  );
}

function EnlaceEquipo({ t }: { t: Traslado }) {
  const primero = t.equipos[0];
  if (!primero) return null;
  return t.equipos.length === 1 ? (
    <Link href={`/productos/${primero.id}`} className="font-mono hover:underline">
      {primero.sku}
    </Link>
  ) : (
    <span className="font-mono">{resumirSkus(t.equipos.map((e) => e.sku))}</span>
  );
}

/** Lista corta, como la columna "Traslados recientes" del panel. */
export function ListaTrasladosCompacta({ traslados, ahora }: { traslados: Traslado[]; ahora: number }) {
  return (
    <ul className="divide-y divide-zinc-900/10">
      {traslados.map((t) => (
        <li key={t.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3.5">
          <span className="min-w-0">
            <span className="block truncate font-semibold">{titulo(t)}</span>
            <span className="block text-sm text-zinc-500">
              {formatearCuando(t.fecha, ahora)} · <EnlaceEquipo t={t} />
            </span>
          </span>
          <span className="flex items-center gap-2 text-[15px] font-semibold">
            {t.origen?.codigo ?? "?"}
            <ArrowRight className="size-4 shrink-0 text-marca-600" aria-label="hacia" />
            {t.destino?.codigo ?? "?"}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Un renglón por traslado, con la camioneta yendo de un lugar al otro. */
export function RutasTraslados({ traslados, ahora }: { traslados: Traslado[]; ahora: number }) {
  return (
    <ul className="space-y-3">
      {traslados.map((t, i) => (
        <li
          key={t.id}
          className="flex flex-wrap items-center gap-x-10 gap-y-4 rounded-3xl vidrio px-5 py-5 lg:px-7"
          style={{ "--orden": Math.min(i, 8) } as React.CSSProperties}
        >
          <div className="min-w-0 flex-[1_1_260px]">
            <p className="text-[17px] font-semibold">{titulo(t)}</p>
            <p className="mt-0.5 text-[15px] text-zinc-500">
              <EnlaceEquipo t={t} />
              {t.nota && ` · ${t.nota}`}
            </p>
            <p className="mt-0.5 text-sm text-zinc-500">
              {formatearCuando(t.fecha, ahora)}
              {t.usuario && ` · ${t.usuario}`}
            </p>
          </div>
          <div className="ancha flex min-w-0 flex-[2_1_280px] items-center gap-3 text-lg font-semibold lg:text-2xl">
            <span className="whitespace-nowrap">{t.origen?.codigo ?? "?"}</span>
            <span className="relative h-9 min-w-14 flex-1">
              <span className="absolute inset-x-0 top-[30px] border-t-2 border-dashed border-champan" aria-hidden />
              <span className="anda absolute top-0.5" style={{ left: "calc(100% - 50px)" }}>
                <Furgon className="w-12 text-zinc-900" ventana="var(--color-white)" />
              </span>
              <span className="sr-only">hacia</span>
            </span>
            <span className="whitespace-nowrap">{t.destino?.codigo ?? "?"}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Tabla en la compu, lista en el celular. */
export function TablaTraslados({ traslados, ahora }: { traslados: Traslado[]; ahora: number }) {
  return (
    <>
      <table className="hidden w-full text-sm md:table">
        <thead>
          <tr className="border-b border-zinc-900/10 text-left text-xs text-zinc-500">
            <th className="py-3 pr-4 font-medium">Fecha</th>
            <th className="py-3 pr-4 font-medium">Equipo</th>
            <th className="py-3 pr-4 font-medium">SKU</th>
            <th className="py-3 pr-4 font-medium">Traslado</th>
            <th className="py-3 font-medium">Por</th>
          </tr>
        </thead>
        <tbody>
          {traslados.map((t) => (
            <tr key={t.id} className="border-b border-zinc-900/10 align-top last:border-0">
              <td className="py-3.5 pr-4 whitespace-nowrap text-zinc-600">{formatearCuando(t.fecha, ahora)}</td>
              <td className="py-3.5 pr-4">
                <p className="font-medium">{titulo(t)}</p>
                {t.nota && <p className="text-xs text-zinc-500">{t.nota}</p>}
              </td>
              <td className="py-3.5 pr-4 text-zinc-700">
                <EnlaceEquipo t={t} />
              </td>
              <td className="py-3.5 pr-4 whitespace-nowrap">
                <Ruta t={t} />
              </td>
              <td className="py-3.5 text-zinc-600">{t.usuario ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <ul className="divide-y divide-zinc-900/10 md:hidden">
        {traslados.map((t) => (
          <li key={t.id} className="py-3 first:pt-0 last:pb-0">
            <div className="flex items-baseline justify-between gap-3">
              <p className="min-w-0 truncate font-semibold">{titulo(t)}</p>
              <p className="shrink-0 text-xs text-zinc-500">{formatearCuando(t.fecha, ahora)}</p>
            </div>
            <p className="text-sm text-zinc-600">
              <Ruta t={t} />
            </p>
            <p className="text-xs text-zinc-500">
              <EnlaceEquipo t={t} />
              {t.usuario && ` · ${t.usuario}`}
            </p>
            {t.nota && <p className="mt-0.5 text-xs text-zinc-500">{t.nota}</p>}
          </li>
        ))}
      </ul>
    </>
  );
}
