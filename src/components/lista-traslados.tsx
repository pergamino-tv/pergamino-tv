import Link from "next/link";
import { ArrowRight } from "lucide-react";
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
    <ul className="divide-y divide-zinc-100">
      {traslados.map((t) => (
        <li key={t.id} className="py-3 first:pt-0 last:pb-0">
          <p className="truncate text-[15px] font-semibold">{titulo(t)}</p>
          <p className="flex flex-wrap items-center gap-x-1 text-sm text-zinc-500">
            <Ruta t={t} />
            <span>· {formatearCuando(t.fecha, ahora)}</span>
          </p>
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
          <tr className="border-b border-zinc-100 text-left text-xs text-zinc-500">
            <th className="py-3 pr-4 font-medium">Fecha</th>
            <th className="py-3 pr-4 font-medium">Equipo</th>
            <th className="py-3 pr-4 font-medium">SKU</th>
            <th className="py-3 pr-4 font-medium">Traslado</th>
            <th className="py-3 font-medium">Por</th>
          </tr>
        </thead>
        <tbody>
          {traslados.map((t) => (
            <tr key={t.id} className="border-b border-zinc-100 align-top last:border-0">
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

      <ul className="divide-y divide-zinc-100 md:hidden">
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
