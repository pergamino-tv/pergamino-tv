import Link from "next/link";
import { ChevronRight, Image as ImagenIcono } from "lucide-react";
import { formatearFechaSola } from "@/lib/formato";
import { NOMBRE_BLOQUE } from "@/lib/planillas";
import type { Planilla } from "@/lib/tipos";

const miles = (n: number) => n.toLocaleString("es-AR");
const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const diaSemana = (fecha: string) => DIAS[new Date(`${fecha}T12:00:00Z`).getUTCDay()];

function camarografos(p: Planilla) {
  return [...new Set(p.bloques.map((b) => b.camarografo).filter(Boolean))].join(", ");
}

/** Lista de planillas: en la compu una tabla, en el celular renglones. */
export function TablaPlanillas({ planillas }: { planillas: Planilla[] }) {
  return (
    <>
      <ul className="divide-y divide-zinc-100 md:hidden">
        {planillas.map((p) => (
          <li key={p.id}>
            <Link href={`/planillas/${p.id}`} className="flex items-center gap-3 py-3">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">
                  {p.ubicacion.codigo}
                  <span className="ml-2 text-sm font-medium text-zinc-500">
                    {diaSemana(p.fecha)} {formatearFechaSola(p.fecha).slice(0, 5)}
                    {p.movil_planilla && ` · mochila ${p.movil_planilla}`}
                  </span>
                </span>
                <span className="block truncate text-sm text-zinc-500">
                  {[p.cliente, camarografos(p)].filter(Boolean).join(" · ") || p.bloques.map((b) => NOMBRE_BLOQUE[b.tipo]).join(", ")}
                </span>
              </span>
              <span className="text-right">
                <span className="block font-semibold tabular-nums">{miles(p.km_total)} km</span>
                {p.km_exceso > 0 && <span className="block text-xs font-semibold text-marca-700 tabular-nums">+{miles(p.km_exceso)} exc.</span>}
              </span>
              <ChevronRight className="size-4 text-zinc-300" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>

      <table className="hidden w-full text-left text-[15px] md:table">
        <thead className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">
          <tr className="border-b border-zinc-100">
            <th className="py-2 pr-3 font-semibold">Fecha</th>
            <th className="py-2 pr-3 font-semibold">Móvil</th>
            <th className="py-2 pr-3 text-center font-semibold">Mochila</th>
            <th className="py-2 pr-3 font-semibold">Servicio para</th>
            <th className="py-2 pr-3 font-semibold">Turnos y camarógrafos</th>
            <th className="py-2 pr-3 text-right font-semibold">Km</th>
            <th className="py-2 pr-3 text-right font-semibold">Excedidos</th>
            <th className="w-6" />
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100">
          {planillas.map((p) => (
            <tr key={p.id} className="group relative hover:bg-zinc-50">
              <td className="py-3 pr-3 whitespace-nowrap">
                <Link href={`/planillas/${p.id}`} className="font-semibold after:absolute after:inset-0">
                  {formatearFechaSola(p.fecha)}
                </Link>
                <span className="ml-1.5 text-sm text-zinc-400">{diaSemana(p.fecha)}</span>
              </td>
              <td className="py-3 pr-3 whitespace-nowrap">
                {p.ubicacion.codigo}
                {p.ubicacion.patente && <span className="ml-1.5 text-sm text-zinc-400">{p.ubicacion.patente}</span>}
              </td>
              <td className="py-3 pr-3 text-center font-semibold tabular-nums">{p.movil_planilla ?? <span className="font-normal text-zinc-300">—</span>}</td>
              <td className="max-w-48 truncate py-3 pr-3 text-zinc-600">{p.cliente ?? "—"}</td>
              <td className="py-3 pr-3 text-sm text-zinc-600">
                {p.bloques.map((b) => (
                  <span key={b.tipo} className="mr-3 inline-block whitespace-nowrap">
                    <span className="font-semibold text-zinc-800">{NOMBRE_BLOQUE[b.tipo]}</span>
                    {b.camarografo && ` ${b.camarografo}`}
                  </span>
                ))}
              </td>
              <td className="py-3 pr-3 text-right font-semibold tabular-nums">{miles(p.km_total)}</td>
              <td className={`py-3 pr-3 text-right tabular-nums ${p.km_exceso > 0 ? "font-semibold text-marca-700" : "text-zinc-400"}`}>
                {p.km_exceso > 0 ? miles(p.km_exceso) : "0"}
              </td>
              <td className="py-3 text-zinc-300">
                {p.fotos.length > 0 ? <ImagenIcono className="size-4" aria-label="Con foto" /> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
